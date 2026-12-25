import { MenuService } from '../services/menu.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';
import { generateSpreadsheetTemplate } from '../utils/spreadsheet.js';

export class MenuController {
  /**
   * GET /api/v1/menus
   */
  static async getAll(req, res, next) {
    try {
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
      const category = req.query.category;
      const search = req.query.search;

      let isAvailable;
      if (req.query.is_available === 'true') isAvailable = true;
      else if (req.query.is_available === 'false') isAvailable = false;

      let isBestSeller;
      if (req.query.is_best_seller === 'true') isBestSeller = true;
      else if (req.query.is_best_seller === 'false') isBestSeller = false;

      const result = await MenuService.getMenus({
        page,
        limit,
        category,
        isAvailable,
        isBestSeller,
        search,
      });

      return ApiResponse.success(
        res,
        'Menus retrieved successfully',
        result.menus,
        HttpStatus.OK,
        result.pagination
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/menus/:id
   */
  static async getById(req, res, next) {
    try {
      const menu = await MenuService.getMenuById(req.params.id);
      return ApiResponse.success(res, 'Menu retrieved successfully', menu, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/menus (Admin only)
   */
  static async create(req, res, next) {
    try {
      const buffers = req.imageBuffers?.length ? req.imageBuffers : req.file?.buffer;
      const newMenu = await MenuService.createMenu(req.body, buffers);
      return ApiResponse.success(res, 'Menu created successfully', newMenu, HttpStatus.CREATED);
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/v1/menus/:id (Admin only)
   */
  static async update(req, res, next) {
    try {
      const buffers = req.imageBuffers?.length ? req.imageBuffers : req.file?.buffer;
      const updatedMenu = await MenuService.updateMenu(req.params.id, req.body, buffers);
      return ApiResponse.success(res, 'Menu updated successfully', updatedMenu, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/v1/menus/:id/images (Admin only)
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
          'Menu image file is required (field name: images or image)',
          HttpStatus.BAD_REQUEST
        );
      }

      const updatedMenu = await MenuService.updateMenuImages(req.params.id, buffers);
      return ApiResponse.success(
        res,
        'Menu images updated successfully',
        updatedMenu,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/menus/import/template?format=xlsx|csv (Admin only)
   */
  static async downloadTemplate(req, res, next) {
    try {
      const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
      const { buffer, contentType, fileName } = generateSpreadsheetTemplate({
        sheetName: 'Menus',
        fileNameBase: 'template_import_menus_bilik_kucing',
        format,
        sampleRows: [
          {
            name: 'Catpuccino Latte',
            category: 'Minuman',
            description: 'Espresso lembut dengan latte art wajah kucing',
            price: 28000,
            variants: 'R:28000; L:32000',
            is_available: true,
            is_best_seller: true,
            image_urls: 'https://images.unsplash.com/photo-1534778101976-62847782c213',
          },
          {
            name: 'Croissant Tuna Melt',
            category: 'Makanan',
            description: 'Croissant butter hangat isi tuna mayo dan mozzarella',
            price: 35000,
            variants: '',
            is_available: true,
            is_best_seller: false,
            image_urls:
              'https://images.unsplash.com/photo-1555507036-ab1f4038808a;https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba',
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
   * POST /api/v1/menus/import (Admin only - Excel/CSV)
   */
  static async importSpreadsheet(req, res, next) {
    try {
      if (!req.file?.buffer) {
        throw new AppError(
          'Spreadsheet file is required (field name: file; formats: .xlsx, .xls, .csv)',
          HttpStatus.BAD_REQUEST
        );
      }

      const result = await MenuService.importMenusFromSpreadsheet(req.file.buffer);
      return ApiResponse.success(
        res,
        `${result.imported_count} menu(s) imported successfully`,
        result,
        HttpStatus.CREATED
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/v1/menus/:id/best-seller (Admin only)
   */
  static async toggleBestSeller(req, res, next) {
    try {
      const updatedMenu = await MenuService.toggleBestSeller(
        req.params.id,
        req.body?.is_best_seller
      );
      return ApiResponse.success(
        res,
        'Menu best seller status updated successfully',
        updatedMenu,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/v1/menus/:id (Admin only)
   */
  static async delete(req, res, next) {
    try {
      await MenuService.deleteMenu(req.params.id);
      return ApiResponse.success(res, 'Menu deleted successfully', null, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }
}
