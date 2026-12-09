import { FeedbackService } from '../services/feedback.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpStatus } from '../constants/httpStatus.js';

export class FeedbackController {
  /**
   * GET /api/v1/feedbacks (Public)
   */
  static async getAll(req, res, next) {
    try {
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
      const rating = req.query.rating ? parseInt(req.query.rating, 10) : undefined;
      const sentimentLabel = req.query.sentiment_label;
      const search = req.query.search;

      const result = await FeedbackService.getFeedbacks({
        page,
        limit,
        rating,
        sentimentLabel,
        search,
      });

      return ApiResponse.success(
        res,
        'Feedbacks retrieved successfully',
        result.feedbacks,
        HttpStatus.OK,
        result.pagination
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/feedbacks/summary (Public)
   */
  static async getSummary(req, res, next) {
    try {
      const summary = await FeedbackService.getSummary();
      return ApiResponse.success(
        res,
        'Feedback summary retrieved successfully',
        summary,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/feedbacks/:id (Public)
   */
  static async getById(req, res, next) {
    try {
      const feedback = await FeedbackService.getFeedbackById(req.params.id);
      return ApiResponse.success(res, 'Feedback retrieved successfully', feedback, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/feedbacks (Public / Optional Auth)
   */
  static async create(req, res, next) {
    try {
      const created = await FeedbackService.createFeedback(req.body, req.user || null);
      return ApiResponse.success(
        res,
        'Feedback submitted successfully',
        created,
        HttpStatus.CREATED
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/v1/feedbacks/:id/sentiment (Admin Only)
   */
  static async updateSentiment(req, res, next) {
    try {
      const updated = await FeedbackService.updateSentiment(req.params.id, req.body);
      return ApiResponse.success(
        res,
        'Feedback sentiment updated successfully',
        updated,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/feedbacks/:id/analyze (Admin Only - Re-analyze via AI Sentiment Service)
   */
  static async reanalyzeSentiment(req, res, next) {
    try {
      const updated = await FeedbackService.reanalyzeFeedbackSentiment(req.params.id);
      return ApiResponse.success(
        res,
        'Feedback sentiment re-analyzed successfully',
        updated,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/v1/feedbacks/:id (Admin Only)
   */
  static async delete(req, res, next) {
    try {
      await FeedbackService.deleteFeedback(req.params.id);
      return ApiResponse.success(res, 'Feedback deleted successfully', null, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }
}
