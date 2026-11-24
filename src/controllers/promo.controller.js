import { PromoService } from '../services/promo.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';

export class PromoController {
  /**
   * GET /api/v1/promos
   */
  static async getAll(req, res, next) {
    try {
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
      const search = req.query.search;

      let isActive;
      if (req.query.is_active === 'true') isActive = true;
      else if (req.query.is_active === 'false') isActive = false;

      const activeNow = req.query.active_now === 'true';

      const result = await PromoService.getPromos({
        page,
        limit,
        isActive,
        activeNow,
        search,
      });

      return ApiResponse.success(
        res,
        'Promos retrieved successfully',
        result.promos,
        HttpStatus.OK,
        result.pagination
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/promos/:id
   */
  static async getById(req, res, next) {
    try {
      const promo = await PromoService.getPromoById(req.params.id);
      return ApiResponse.success(res, 'Promo retrieved successfully', promo, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/promos (Admin only)
   */
  static async create(req, res, next) {
    try {
      const buffers = req.imageBuffers?.length ? req.imageBuffers : req.file?.buffer;
      const newPromo = await PromoService.createPromo(req.body, buffers);
      return ApiResponse.success(res, 'Promo created successfully', newPromo, HttpStatus.CREATED);
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/v1/promos/:id (Admin only)
   */
  static async update(req, res, next) {
    try {
      const buffers = req.imageBuffers?.length ? req.imageBuffers : req.file?.buffer;
      const updatedPromo = await PromoService.updatePromo(req.params.id, req.body, buffers);
      return ApiResponse.success(res, 'Promo updated successfully', updatedPromo, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/v1/promos/:id/images (Admin only)
   */
  static async updateImages(req, res, next) {
    try {
      const buffers = req.imageBuffers?.length
        ? req.imageBuffers
        : req.file?.buffer
          ? [req.file.buffer]
          : [];

      if (buffers.length === 0) {
        throw new AppError(
          'Promo image file is required (field name: images or image)',
          HttpStatus.BAD_REQUEST
        );
      }

      const updatedPromo = await PromoService.updatePromoImages(req.params.id, buffers);
      return ApiResponse.success(
        res,
        'Promo images updated successfully',
        updatedPromo,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/v1/promos/:id (Admin only)
   */
  static async delete(req, res, next) {
    try {
      await PromoService.deletePromo(req.params.id);
      return ApiResponse.success(res, 'Promo deleted successfully', null, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }
}
