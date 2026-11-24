import { FeedbackRepository } from '../repositories/feedback.repository.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';

export class FeedbackService {
  /**
   * Create customer feedback / review (supports Guest or Logged-in user)
   */
  static async createFeedback(feedbackData, currentUser = null) {
    // Baseline fallback sentiment before AI sentiment service updates it asynchronously
    let initialSentiment = 'Netral';
    if (feedbackData.rating >= 4) initialSentiment = 'Positif';
    else if (feedbackData.rating <= 2) initialSentiment = 'Negatif';

    return FeedbackRepository.create({
      user_id: currentUser?.id || null,
      customer_name: feedbackData.customer_name || currentUser?.full_name,
      rating: feedbackData.rating,
      comment: feedbackData.comment,
      sentiment_label: initialSentiment,
      sentiment_confidence: null,
      is_wa_notified: false,
      is_simulated: false,
    });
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
      feedbacks,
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
    return feedback;
  }

  /**
   * Update sentiment analysis result & WA notification status (Admin / AI service)
   */
  static async updateSentiment(id, sentimentData) {
    const existing = await FeedbackRepository.findById(id);
    if (!existing) {
      throw new AppError('Feedback not found', HttpStatus.NOT_FOUND);
    }

    return FeedbackRepository.update(id, sentimentData);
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
