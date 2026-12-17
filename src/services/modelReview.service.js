import { AdoptionRepository } from '../repositories/adoption.repository.js';
import { ModelReviewRepository } from '../repositories/modelReview.repository.js';
import { FeedbackService } from './feedback.service.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';
import { ErrorCode } from '../constants/errorCodes.js';

const round4 = (val) => {
  if (val === null || val === undefined) return null;
  const num = Number(val);
  return Number.isNaN(num) ? null : Math.round(num * 10000) / 10000;
};

const buildSentimentAnalysisPayload = (aiResult) => {
  if (!aiResult) {
    return { source: 'rating_fallback' };
  }
  return {
    source: 'ai_service',
    sentiment_score: aiResult.sentiment_score,
    sentiment_score_0_100: aiResult.sentiment_score_0_100,
    needs_review: aiResult.needs_review,
    truncated: aiResult.truncated,
    model_version: aiResult.model_version,
  };
};

export class ModelReviewService {
  /**
   * Submit review for AI cat recommendation result (Authenticated user after Step 1).
   */
  static async createReview(reviewData, currentUser) {
    let preference;
    if (reviewData.preference_id) {
      preference = await AdoptionRepository.findPreferenceById(reviewData.preference_id);
      if (!preference) {
        throw new AppError('Adoption preference session not found', HttpStatus.NOT_FOUND);
      }
      if (preference.user_id !== currentUser.id) {
        throw new AppError(
          'Forbidden: Preference session does not belong to the current user',
          HttpStatus.FORBIDDEN
        );
      }
    } else {
      preference = await AdoptionRepository.findActivePreferenceByUserId(currentUser.id);
      if (!preference) {
        throw new AppError(
          'No active adoption recommendations found. Please complete Step 1 first before submitting a model review.',
          HttpStatus.BAD_REQUEST
        );
      }
    }

    const existingReview = await ModelReviewRepository.findByUserAndPreference(
      currentUser.id,
      preference.id
    );
    if (existingReview) {
      throw new AppError(
        'You have already submitted a review for this recommendation session',
        HttpStatus.CONFLICT,
        null,
        ErrorCode.DUPLICATE_MODEL_REVIEW
      );
    }

    let fallbackSentiment = 'Netral';
    if (reviewData.rating >= 4) fallbackSentiment = 'Positif';
    else if (reviewData.rating <= 2) fallbackSentiment = 'Negatif';

    const aiResult = await FeedbackService.analyzeCommentSentiment(
      reviewData.comment,
      env.MODEL_REVIEW_SENTIMENT
    );

    const created = await ModelReviewRepository.create({
      user_id: currentUser.id,
      preference_id: preference.id,
      reviewer_name: currentUser.full_name || currentUser.email,
      rating: reviewData.rating,
      comment: reviewData.comment,
      sentiment_label: aiResult ? aiResult.sentiment_label : fallbackSentiment,
      sentiment_confidence: aiResult ? aiResult.sentiment_confidence : null,
      sentiment_score: aiResult ? round4(aiResult.sentiment_score) : null,
      sentiment_score_0_100: aiResult ? round4(aiResult.sentiment_score_0_100) : null,
      needs_review: aiResult ? Boolean(aiResult.needs_review) : false,
      model_version: aiResult?.model_version || null,
      analysis_source: aiResult ? 'ai_service' : 'rating_fallback',
    });

    return {
      ...created,
      sentiment_analysis: buildSentimentAnalysisPayload(aiResult),
    };
  }

  static async getMyReviews(userId, { page = 1, limit = 10, preferenceId } = {}) {
    const offset = (page - 1) * limit;
    const { reviews, total } = await ModelReviewRepository.findAll({
      limit,
      offset,
      userId,
      preferenceId,
    });

    return {
      reviews,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  static async getReviews({
    page = 1,
    limit = 10,
    rating,
    sentimentLabel,
    needsReview,
    search,
  } = {}) {
    const offset = (page - 1) * limit;
    const { reviews, total } = await ModelReviewRepository.findAll({
      limit,
      offset,
      rating,
      sentimentLabel,
      needsReview,
      search,
    });

    return {
      reviews,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  static async getSummary() {
    return ModelReviewRepository.getSummary();
  }

  static async reanalyzeReviewSentiment(id) {
    const existing = await ModelReviewRepository.findById(id);
    if (!existing) {
      throw new AppError('Model review not found', HttpStatus.NOT_FOUND);
    }

    if (!env.MODEL_REVIEW_SENTIMENT?.BASE_URL) {
      throw new AppError(
        'MODEL_REVIEW_SENTIMENT_BASE_URL is not configured on the server',
        HttpStatus.SERVICE_UNAVAILABLE
      );
    }

    const aiResult = await FeedbackService.analyzeCommentSentiment(
      existing.comment,
      env.MODEL_REVIEW_SENTIMENT
    );
    if (!aiResult) {
      throw new AppError(
        'Sentiment AI service is temporarily unavailable',
        HttpStatus.BAD_GATEWAY
      );
    }

    const updated = await ModelReviewRepository.update(id, {
      sentiment_label: aiResult.sentiment_label,
      sentiment_confidence: aiResult.sentiment_confidence,
      sentiment_score: round4(aiResult.sentiment_score),
      sentiment_score_0_100: round4(aiResult.sentiment_score_0_100),
      needs_review: Boolean(aiResult.needs_review),
      model_version: aiResult.model_version || null,
      analysis_source: 'ai_service',
    });

    return {
      ...updated,
      sentiment_analysis: buildSentimentAnalysisPayload(aiResult),
    };
  }

  static async deleteReview(id) {
    const existing = await ModelReviewRepository.findById(id);
    if (!existing) {
      throw new AppError('Model review not found', HttpStatus.NOT_FOUND);
    }

    await ModelReviewRepository.delete(id);
    return true;
  }
}
