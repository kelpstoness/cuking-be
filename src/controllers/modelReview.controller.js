import { ModelReviewService } from '../services/modelReview.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpStatus } from '../constants/httpStatus.js';

export class ModelReviewController {
  /**
   * POST /api/v1/adoptions/reviews (Authenticated User)
   */
  static async create(req, res, next) {
    try {
      const created = await ModelReviewService.createReview(req.body, req.user);
      return ApiResponse.success(
        res,
        'Recommendation model review submitted successfully',
        created,
        HttpStatus.CREATED
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/adoptions/reviews/me (Authenticated User)
   */
  static async getMyReviews(req, res, next) {
    try {
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
      const preferenceId = req.query.preference_id;

      const result = await ModelReviewService.getMyReviews(req.user.id, {
        page,
        limit,
        preferenceId,
      });

      return ApiResponse.success(
        res,
        'My model reviews retrieved successfully',
        result.reviews,
        HttpStatus.OK,
        result.pagination
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/adoptions/reviews/summary (Admin Only)
   */
  static async getSummary(req, res, next) {
    try {
      const summary = await ModelReviewService.getSummary();
      return ApiResponse.success(
        res,
        'Model review summary retrieved successfully',
        summary,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/adoptions/reviews (Admin Only)
   */
  static async getAll(req, res, next) {
    try {
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
      const rating = req.query.rating ? parseInt(req.query.rating, 10) : undefined;
      const sentimentLabel = req.query.sentiment_label;
      const needsReview =
        req.query.needs_review === 'true'
          ? true
          : req.query.needs_review === 'false'
            ? false
            : undefined;
      const search = req.query.search;

      const result = await ModelReviewService.getReviews({
        page,
        limit,
        rating,
        sentimentLabel,
        needsReview,
        search,
      });

      return ApiResponse.success(
        res,
        'Model reviews retrieved successfully',
        result.reviews,
        HttpStatus.OK,
        result.pagination
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/adoptions/reviews/:id/analyze (Admin Only)
   */
  static async reanalyzeSentiment(req, res, next) {
    try {
      const updated = await ModelReviewService.reanalyzeReviewSentiment(req.params.id);
      return ApiResponse.success(
        res,
        'Model review sentiment re-analyzed successfully',
        updated,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/v1/adoptions/reviews/:id (Admin Only)
   */
  static async delete(req, res, next) {
    try {
      await ModelReviewService.deleteReview(req.params.id);
      return ApiResponse.success(res, 'Model review deleted successfully', null, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }
}
