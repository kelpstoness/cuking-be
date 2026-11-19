import { AuthService } from '../services/auth.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpStatus } from '../constants/httpStatus.js';

export class AuthController {
  /**
   * POST /api/v1/auth/register
   */
  static async register(req, res, next) {
    try {
      const result = await AuthService.register(req.body);
      return ApiResponse.success(
        res,
        'User registered successfully',
        result,
        HttpStatus.CREATED
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/auth/login
   */
  static async login(req, res, next) {
    try {
      const { email, password } = req.body;
      const result = await AuthService.login(email, password);
      return ApiResponse.success(res, 'Login successful', result, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/auth/google
   */
  static async googleLogin(req, res, next) {
    try {
      const { id_token } = req.body;
      const result = await AuthService.loginWithGoogle(id_token);
      return ApiResponse.success(
        res,
        result.is_new_user ? 'Google registration successful' : 'Google login successful',
        result,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/auth/me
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
   * PUT /api/v1/auth/profile
   */
  static async updateProfile(req, res, next) {
    try {
      const updatedUser = await AuthService.updateProfile(req.user.id, req.body);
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
   * PUT /api/v1/auth/change-password
   */
  static async changePassword(req, res, next) {
    try {
      const { old_password, new_password } = req.body;
      await AuthService.changePassword(req.user.id, old_password, new_password);
      return ApiResponse.success(res, 'Password changed successfully', null, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/auth/logout
   */
  static async logout(req, res, next) {
    try {
      await AuthService.logout(req.token);
      return ApiResponse.success(res, 'Logged out successfully', null, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }
}
