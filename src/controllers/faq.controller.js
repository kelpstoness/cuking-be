import { FaqService } from '../services/faq.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpStatus } from '../constants/httpStatus.js';

export class FaqController {
  /**
   * GET /api/v1/faqs
   */
  static async getAll(req, res, next) {
    try {
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
      const category = req.query.category;
      const search = req.query.search;
      const isAdmin = req.user?.role === 'admin';

      let isActive = true;
      if (isAdmin) {
        if (req.query.is_active === 'true') isActive = true;
        else if (req.query.is_active === 'false') isActive = false;
        else isActive = undefined;
      }

      const result = await FaqService.getFaqs({
        page,
        limit,
        category,
        isActive,
        search,
      });

      return ApiResponse.success(
        res,
        'FAQs retrieved successfully',
        result.faqs,
        HttpStatus.OK,
        result.pagination
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/faqs/:id
   */
  static async getById(req, res, next) {
    try {
      const includeInactive = req.user?.role === 'admin';
      const faq = await FaqService.getFaqById(req.params.id, { includeInactive });
      return ApiResponse.success(res, 'FAQ retrieved successfully', faq, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/faqs (Admin only)
   */
  static async create(req, res, next) {
    try {
      const newFaq = await FaqService.createFaq(req.body);
      return ApiResponse.success(res, 'FAQ created successfully', newFaq, HttpStatus.CREATED);
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/v1/faqs/:id (Admin only)
   */
  static async update(req, res, next) {
    try {
      const updatedFaq = await FaqService.updateFaq(req.params.id, req.body);
      return ApiResponse.success(res, 'FAQ updated successfully', updatedFaq, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/v1/faqs/:id (Admin only)
   */
  static async delete(req, res, next) {
    try {
      await FaqService.deleteFaq(req.params.id);
      return ApiResponse.success(res, 'FAQ deleted successfully', null, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }
}
