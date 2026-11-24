import { MenuService } from '../services/menu.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';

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

      const result = await MenuService.getMenus({
        page,
        limit,
        category,
        isAvailable,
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
