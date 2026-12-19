import { FeedbackRepository } from '../repositories/feedback.repository.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';
import { logger } from '../utils/logger.js';
import { enqueueWaAdminAlert } from '../queues/notification.queue.js';

const SENTIMENT_LABEL_MAP = {
  positive: 'Positif',
  positif: 'Positif',
  neutral: 'Netral',
  netral: 'Netral',
  negative: 'Negatif',
  negatif: 'Negatif',
};

const clamp01Round4 = (val) => {
  const num = Number(val);
  if (Number.isNaN(num)) return null;
  const clamped = Math.max(0, Math.min(1, num));
  return Math.round(clamped * 10000) / 10000;
};

export const mapSentimentLabel = (rawLabel) => {
  const normalized = String(rawLabel || '').trim().toLowerCase();
  return SENTIMENT_LABEL_MAP[normalized] || null;
};

const sanitizePublicFeedback = (feedback) => {
  if (!feedback) return feedback;
  const { user_id: _omittedUserId, ...publicFields } = feedback;
  return publicFields;
};

export class FeedbackService {
  /**
   * Call external Sentiment AI service (`POST /predict` with configurable API key header).
   * Supports both `{ sentiment_label, confidence }` (model review) and `{ label, score }` (cafe review).
   * Non-fatal: logs warning and returns null on missing config, non-2xx, or timeout.
   */
  static async analyzeCommentSentiment(text, sentimentConfig = env.SENTIMENT) {
    const baseUrl = sentimentConfig?.BASE_URL;
    if (!baseUrl) {
      return null;
    }

    const normalizedBase = String(baseUrl).replace(/\/predict\/?$/i, '').replace(/\/+$/, '');
    const timeoutMs = sentimentConfig?.TIMEOUT_MS || 10000;
    const headers = { 'Content-Type': 'application/json' };
    if (sentimentConfig?.API_KEY) {
      const apiKeyHeader = sentimentConfig?.API_KEY_HEADER || 'X-API-Key';
      headers[apiKeyHeader] = sentimentConfig.API_KEY;
    }

    try {
      const response = await fetch(`${normalizedBase}/predict`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ text }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!response.ok) {
        logger.warn(`[SENTIMENT AI] Service returned HTTP ${response.status}`);
        return null;
      }

      const data = await response.json();
      const rawLabel = data?.sentiment_label ?? data?.label;
      const rawConfidence = data?.confidence ?? data?.score;
      const mappedLabel = mapSentimentLabel(rawLabel);
      if (!mappedLabel) {
        logger.warn(`[SENTIMENT AI] Unexpected sentiment label: ${rawLabel}`);
        return null;
      }

      return {
        sentiment_label: mappedLabel,
        sentiment_confidence: clamp01Round4(rawConfidence),
        sentiment_score: data.sentiment_score ?? null,
        sentiment_score_0_100: data.sentiment_score_0_100 ?? null,
        needs_review: Boolean(data.needs_review),
        truncated: Boolean(data.truncated),
        model_version: data.model_version || null,
      };
    } catch (err) {
      logger.warn(`[SENTIMENT AI] Request failed (${err.message}), falling back to rating baseline`);
      return null;
    }
  }

  /**
   * Create customer feedback / review (supports Guest or Logged-in user).
   * Predicts sentiment via AI Sentiment Service with automatic rating-based fallback.
   */
  static async createFeedback(feedbackData, currentUser = null) {
    let fallbackSentiment = 'Netral';
    if (feedbackData.rating >= 4) fallbackSentiment = 'Positif';
    else if (feedbackData.rating <= 2) fallbackSentiment = 'Negatif';

    const cleanComment = typeof feedbackData.comment === 'string' ? feedbackData.comment.trim() : '';
    const aiResult = cleanComment ? await this.analyzeCommentSentiment(cleanComment) : null;

    const created = await FeedbackRepository.create({
      user_id: currentUser?.id || null,
      customer_name: feedbackData.customer_name || currentUser?.full_name,
      rating: feedbackData.rating,
      comment: cleanComment,
      sentiment_label: aiResult ? aiResult.sentiment_label : fallbackSentiment,
      sentiment_confidence: aiResult ? aiResult.sentiment_confidence : null,
      is_wa_notified: false,
      is_simulated: false,
    });

    let savedFeedback = created;
    if (created.sentiment_label === 'Negatif') {
      const alertResult = await enqueueWaAdminAlert({
        event: 'feedback.negative',
        feedbackId: created.id,
        data: {
          id: created.id,
          customer_name: created.customer_name,
          rating: created.rating,
          comment: created.comment,
          sentiment_label: created.sentiment_label,
          sentiment_confidence: created.sentiment_confidence,
          created_at: created.created_at,
        },
      });
      if (alertResult.dispatched) {
        savedFeedback = alertResult.updatedFeedback || {
          ...created,
          is_wa_notified: true,
        };
      }
    }

    const sentimentAnalysis = aiResult
      ? {
          source: 'ai_service',
          sentiment_score: aiResult.sentiment_score,
          sentiment_score_0_100: aiResult.sentiment_score_0_100,
          needs_review: aiResult.needs_review,
          truncated: aiResult.truncated,
          model_version: aiResult.model_version,
        }
      : { source: 'rating_fallback' };

    return {
      ...savedFeedback,
      sentiment_analysis: sentimentAnalysis,
    };
  }

  static async getFeedbacks({ page = 1, limit = 10, rating, sentimentLabel, search } = {}) {
    const offset = (page - 1) * limit;
    const { feedbacks, total } = await FeedbackRepository.findAll({
      limit,
      offset,
      rating,
      sentimentLabel,
      search,
    });

    return {
      feedbacks: feedbacks.map(sanitizePublicFeedback),
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  static async getSummary() {
    return FeedbackRepository.getSummary();
  }

  static async getFeedbackById(id) {
    const feedback = await FeedbackRepository.findById(id);
    if (!feedback) {
      throw new AppError('Feedback not found', HttpStatus.NOT_FOUND);
    }
    return sanitizePublicFeedback(feedback);
  }

  /**
   * Update sentiment analysis result & WA notification status (Admin manual override)
   */
  static async updateSentiment(id, sentimentData) {
    const existing = await FeedbackRepository.findById(id);
    if (!existing) {
      throw new AppError('Feedback not found', HttpStatus.NOT_FOUND);
    }

    return FeedbackRepository.update(id, sentimentData);
  }

  /**
   * Re-analyze an existing feedback comment via Sentiment AI Service (Admin)
   */
  static async reanalyzeFeedbackSentiment(id) {
    const existing = await FeedbackRepository.findById(id);
    if (!existing) {
      throw new AppError('Feedback not found', HttpStatus.NOT_FOUND);
    }

    if (!existing.comment || !existing.comment.trim()) {
      throw new AppError('Feedback has no comment text to analyze', HttpStatus.BAD_REQUEST);
    }

    if (!env.SENTIMENT?.BASE_URL) {
      throw new AppError(
        'SENTIMENT_BASE_URL is not configured on the server',
        HttpStatus.SERVICE_UNAVAILABLE
      );
    }

    const aiResult = await this.analyzeCommentSentiment(existing.comment);
    if (!aiResult) {
      throw new AppError(
        'Sentiment AI service is temporarily unavailable',
        HttpStatus.BAD_GATEWAY
      );
    }

    const updated = await FeedbackRepository.update(id, {
      sentiment_label: aiResult.sentiment_label,
      sentiment_confidence: aiResult.sentiment_confidence,
    });

    return {
      ...updated,
      sentiment_analysis: {
        source: 'ai_service',
        sentiment_score: aiResult.sentiment_score,
        sentiment_score_0_100: aiResult.sentiment_score_0_100,
        needs_review: aiResult.needs_review,
        truncated: aiResult.truncated,
        model_version: aiResult.model_version,
      },
    };
  }

  static async deleteFeedback(id) {
    const existing = await FeedbackRepository.findById(id);
    if (!existing) {
      throw new AppError('Feedback not found', HttpStatus.NOT_FOUND);
    }

    await FeedbackRepository.delete(id);
    return true;
  }
}
