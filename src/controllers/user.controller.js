import { UserService } from '../services/user.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';

export class UserController {
  /**
   * GET /api/v1/users/me
   */
  static async getMe(req, res, next) {
    try {
      return ApiResponse.success(
        res,
        'User profile retrieved successfully',
        req.user,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/v1/users/me
   */
  static async updateProfile(req, res, next) {
    try {
      const updatedUser = await UserService.updateProfile(req.user.id, req.body);
      return ApiResponse.success(
        res,
        'Profile updated successfully',
        updatedUser,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/v1/users/me/avatar
   */
  static async updateAvatar(req, res, next) {
    try {
      if (!req.file) {
        throw new AppError(
          'Avatar image file is required (field name: avatar)',
          HttpStatus.BAD_REQUEST
        );
      }

      const updatedUser = await UserService.updateAvatar(req.user.id, req.file.buffer);
      return ApiResponse.success(
        res,
        'Avatar updated successfully',
        updatedUser,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/users
   */
  static async getAll(req, res, next) {
    try {
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));

      const result = await UserService.getUsers(page, limit);
      return ApiResponse.success(res, 'Users retrieved successfully', result.users, HttpStatus.OK, result.pagination);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/users/:id
   */
  static async getById(req, res, next) {
    try {
      const { id } = req.params;
      const user = await UserService.getUserById(id);
      return ApiResponse.success(res, 'User retrieved successfully', user, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/users
   */
  static async create(req, res, next) {
    try {
      const newUser = await UserService.createUser(req.body);
      return ApiResponse.success(res, 'User created successfully', newUser, HttpStatus.CREATED);
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/v1/users/:id
   */
  static async update(req, res, next) {
    try {
      const { id } = req.params;
      const updatedUser = await UserService.updateUser(id, req.body);
      return ApiResponse.success(res, 'User updated successfully', updatedUser, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/v1/users/:id
   */
  static async delete(req, res, next) {
    try {
      const { id } = req.params;
      await UserService.deleteUser(id);
      return ApiResponse.success(res, 'User deleted successfully', null, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }
}

