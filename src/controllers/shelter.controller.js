import { ShelterService } from '../services/shelter.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';

export class ShelterController {
  /**
   * GET /api/v1/shelters
   */
  static async getAll(req, res, next) {
    try {
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
      const search = req.query.search;

      let isActive;
      if (req.query.is_active === 'true') isActive = true;
      else if (req.query.is_active === 'false') isActive = false;

      const result = await ShelterService.getShelters({ page, limit, isActive, search });
      return ApiResponse.success(
        res,
        'Shelters retrieved successfully',
        result.shelters,
        HttpStatus.OK,
        result.pagination
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/shelters/:id
   */
  static async getById(req, res, next) {
    try {
      const { id } = req.params;
      const shelter = await ShelterService.getShelterById(id);
      return ApiResponse.success(res, 'Shelter retrieved successfully', shelter, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/shelters (Admin only)
   */
  static async create(req, res, next) {
    try {
      const buffers = req.imageBuffers?.length ? req.imageBuffers : req.file?.buffer;
      const newShelter = await ShelterService.createShelter(req.body, buffers);
      return ApiResponse.success(
        res,
        'Shelter created successfully',
        newShelter,
        HttpStatus.CREATED
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/v1/shelters/:id (Admin only)
   */
  static async update(req, res, next) {
    try {
      const { id } = req.params;
      const buffers = req.imageBuffers?.length ? req.imageBuffers : req.file?.buffer;
      const updatedShelter = await ShelterService.updateShelter(id, req.body, buffers);
      return ApiResponse.success(
        res,
        'Shelter updated successfully',
        updatedShelter,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/v1/shelters/:id/photo (Admin only)
   */
  static async updatePhoto(req, res, next) {
    try {
      const { id } = req.params;
      const buffers = req.imageBuffers?.length
        ? req.imageBuffers
        : req.file?.buffer
          ? [req.file.buffer]
          : [];
      if (buffers.length === 0) {
        throw new AppError(
          'Shelter photo image file is required (field name: photo or photos)',
          HttpStatus.BAD_REQUEST
        );
      }

      const updatedShelter = await ShelterService.updateShelterPhoto(id, buffers);
      return ApiResponse.success(
        res,
        'Shelter photo updated successfully',
        updatedShelter,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/v1/shelters/:id (Admin only)
   */
  static async delete(req, res, next) {
    try {
      const { id } = req.params;
      await ShelterService.deleteShelter(id);
      return ApiResponse.success(res, 'Shelter deleted successfully', null, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }
}
