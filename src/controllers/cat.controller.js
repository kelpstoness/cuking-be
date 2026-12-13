import { CatService } from '../services/cat.service.js';
import { AdoptionRepository } from '../repositories/adoption.repository.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';

export class CatController {
  /**
   * GET /api/v1/cats
   */
  static async getAll(req, res, next) {
    try {
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 12));
      const {
        status,
        age_category: ageCategory,
        gender,
        is_in_cafe: isInCafe,
        energy_level: energyLevel,
        shelter_id: shelterId,
        include_deceased: includeDeceasedRaw,
        search,
        sort_by: sortByQuery,
        sort,
        sort_order: sortOrderQuery,
        order,
      } = req.query;

      const includeDeceased = includeDeceasedRaw === 'true';

      const result = await CatService.getCats({
        page,
        limit,
        status,
        ageCategory,
        gender,
        isInCafe,
        energyLevel,
        shelterId,
        includeDeceased,
        search,
        sortBy: sortByQuery || sort,
        sortOrder: sortOrderQuery || order,
      });

      return ApiResponse.success(
        res,
        'Cats retrieved successfully',
        result.cats,
        HttpStatus.OK,
        result.pagination
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/cats/:idOrCode
   */
  static async getById(req, res, next) {
    try {
      const { idOrCode } = req.params;
      const cat = await CatService.getCatByIdOrCode(idOrCode);

      let myRecommendation = null;
      if (req.user?.id && cat?.id) {
        myRecommendation = await AdoptionRepository.findActiveRecommendationForUserCat(
          req.user.id,
          cat.id
        );
      }

      return ApiResponse.success(
        res,
        'Cat retrieved successfully',
        { ...cat, my_recommendation: myRecommendation },
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/cats (Admin only)
   */
  static async create(req, res, next) {
    try {
      const buffers = req.imageBuffers?.length ? req.imageBuffers : req.file?.buffer;
      const created = await CatService.createCat(req.body, buffers);
      return ApiResponse.success(res, 'Cat created successfully', created, HttpStatus.CREATED);
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/v1/cats/:id (Admin only)
   */
  static async update(req, res, next) {
    try {
      const { id } = req.params;
      const buffers = req.imageBuffers?.length ? req.imageBuffers : req.file?.buffer;
      const updated = await CatService.updateCat(id, req.body, buffers);
      return ApiResponse.success(res, 'Cat updated successfully', updated, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/v1/cats/:id/status (Admin only)
   */
  static async updateStatus(req, res, next) {
    try {
      const { id } = req.params;
      const updated = await CatService.updateCatStatus(id, req.body);
      return ApiResponse.success(res, 'Cat status updated successfully', updated, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/v1/cats/:id/photos (Admin only)
   */
  static async updatePhotos(req, res, next) {
    try {
      const { id } = req.params;
      const buffers = req.imageBuffers?.length
        ? req.imageBuffers
        : req.file?.buffer
          ? [req.file.buffer]
          : [];

      if (buffers.length === 0) {
        throw new AppError(
          'Cat photo image file is required (field name: photo or photos)',
          HttpStatus.BAD_REQUEST
        );
      }

      const updated = await CatService.updateCatPhotos(id, buffers);
      return ApiResponse.success(res, 'Cat photos updated successfully', updated, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/v1/cats/:id (Admin only)
   */
  static async delete(req, res, next) {
    try {
      const { id } = req.params;
      await CatService.deleteCat(id);
      return ApiResponse.success(res, 'Cat deleted successfully', null, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/cats/ai-feed (AI Recommendation Model service secret protected)
   */
  static async getAiFeed(req, res, next) {
    try {
      const {
        status,
        updated_after: updatedAfter,
        include_deceased: includeDeceasedRaw,
      } = req.query;

      const feed = await CatService.getAiFeed({
        status,
        updatedAfter,
        includeDeceased: includeDeceasedRaw === 'true',
      });

      return ApiResponse.success(res, 'Cats AI feed retrieved successfully', feed, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/cats/ai-feed/:idOrCode (AI Recommendation Model service secret protected)
   */
  static async getAiFeedById(req, res, next) {
    try {
      const { idOrCode } = req.params;
      const cat = await CatService.getAiFeedById(idOrCode);
      return ApiResponse.success(res, 'Cat AI feed item retrieved successfully', cat, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }
}
