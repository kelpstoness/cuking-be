import { SiteSettingService } from '../services/siteSetting.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';

export class SiteSettingController {
  /**
   * GET /api/v1/site-settings
   */
  static async get(req, res, next) {
    try {
      const settings = await SiteSettingService.getSettings();
      return ApiResponse.success(
        res,
        'Site settings retrieved successfully',
        settings,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/v1/site-settings (Admin only)
   */
  static async update(req, res, next) {
    try {
      const buffers = req.imageBuffers?.length ? req.imageBuffers : req.file?.buffer;
      const logoBuffer = req.singleImageBuffers?.logo || null;
      const updated = await SiteSettingService.updateSettings(
        req.body,
        buffers,
        req.user?.id,
        logoBuffer
      );
      return ApiResponse.success(
        res,
        'Site settings updated successfully',
        updated,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/v1/site-settings/hero-images (Admin only)
   */
  static async updateHeroImages(req, res, next) {
    try {
      const buffers = req.imageBuffers?.length
        ? req.imageBuffers
        : req.file?.buffer
          ? [req.file.buffer]
          : [];

      if (buffers.length === 0) {
        throw new AppError(
          'Hero image file is required (field name: images or image)',
          HttpStatus.BAD_REQUEST
        );
      }

      const updated = await SiteSettingService.updateHeroImages(buffers, req.user?.id);
      return ApiResponse.success(
        res,
        'Hero images updated successfully',
        updated,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/v1/site-settings/logo (Admin only)
   */
  static async updateLogo(req, res, next) {
    try {
      if (!req.file?.buffer) {
        throw new AppError('Logo image file is required (field name: logo)', HttpStatus.BAD_REQUEST);
      }

      const updated = await SiteSettingService.updateLogo(req.file.buffer, req.user?.id);
      return ApiResponse.success(res, 'Logo updated successfully', updated, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }
}
