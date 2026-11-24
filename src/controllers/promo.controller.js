import { PromoService } from '../services/promo.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';
import { generateSpreadsheetTemplate } from '../utils/spreadsheet.js';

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
   * GET /api/v1/promos/import/template?format=xlsx|csv (Admin only)
   */
  static async downloadTemplate(req, res, next) {
    try {
      const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
      const { buffer, contentType, fileName } = generateSpreadsheetTemplate({
        sheetName: 'Promos',
        fileNameBase: 'template_import_promos_bilik_kucing',
        format,
        sampleRows: [
          {
            title: 'Diskon 20% Weekday Catroom Pass',
            description:
              'Potongan 20% tiket masuk Catroom setiap Selasa - Kamis pukul 10.00 - 15.00 WIB.',
            start_date: '2026-01-01',
            end_date: '2026-12-31',
            is_active: true,
            image_urls: 'https://images.unsplash.com/photo-1573865526739-10659fec78a5',
          },
        ],
      });

      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      return res.status(HttpStatus.OK).send(buffer);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/promos/import (Admin only - Excel/CSV)
   */
  static async importSpreadsheet(req, res, next) {
    try {
      if (!req.file?.buffer) {
        throw new AppError(
          'Spreadsheet file is required (field name: file; formats: .xlsx, .xls, .csv)',
          HttpStatus.BAD_REQUEST
        );
      }

      const result = await PromoService.importPromosFromSpreadsheet(req.file.buffer);
      return ApiResponse.success(
        res,
        `${result.imported_count} promo(s) imported successfully`,
        result,
        HttpStatus.CREATED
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
