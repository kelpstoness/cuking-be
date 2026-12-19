import { ShelterService } from '../services/shelter.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';
import { generateSpreadsheetTemplate } from '../utils/spreadsheet.js';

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
   * GET /api/v1/shelters/import/template?format=xlsx|csv (Admin only)
   */
  static async downloadTemplate(req, res, next) {
    try {
      const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
      const { buffer, contentType, fileName } = generateSpreadsheetTemplate({
        sheetName: 'Shelters',
        fileNameBase: 'template_import_shelters_bilik_kucing',
        format,
        sampleRows: [
          {
            name: 'Rumah Empon Rescue',
            story:
              'Mitra shelter penyelamat kucing jalanan di Jakarta Selatan yang fokus pada perawatan medis, vaksinasi, dan sterilisasi sebelum siap diadopsi.',
            contact_info: '0812-3456-7890 / @rumahempon',
            address: 'Jl. Kemang Selatan No. 12, Jakarta Selatan',
            google_maps_url: 'https://maps.google.com/?q=Jakarta+Selatan',
            is_active: true,
            photo_urls: 'https://images.unsplash.com/photo-1548802673-380ab8ebc7b7',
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
   * POST /api/v1/shelters/import (Admin only - Excel/CSV)
   */
  static async importSpreadsheet(req, res, next) {
    try {
      if (!req.file?.buffer) {
        throw new AppError(
          'Spreadsheet file is required (field name: file; formats: .xlsx, .xls, .csv)',
          HttpStatus.BAD_REQUEST
        );
      }

      const result = await ShelterService.importSheltersFromSpreadsheet(req.file.buffer);
      return ApiResponse.success(
        res,
        `${result.imported_count} shelter(s) imported successfully`,
        result,
        HttpStatus.CREATED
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
