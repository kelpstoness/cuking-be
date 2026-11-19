import { AuthService } from '../services/auth.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpStatus } from '../constants/httpStatus.js';
import {
  REFRESH_COOKIE_NAME,
  setRefreshTokenCookie,
  clearRefreshTokenCookie,
} from '../utils/cookie.js';

export class AuthController {
  /**
   * POST /api/v1/auth/register
   */
  static async register(req, res, next) {
    try {
      const { user, token, refreshToken } = await AuthService.register(req.body);
      setRefreshTokenCookie(res, refreshToken);

      return ApiResponse.success(
        res,
        'User registered successfully',
        { user, token },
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
      const { user, token, refreshToken } = await AuthService.login(email, password);
      setRefreshTokenCookie(res, refreshToken);

      return ApiResponse.success(res, 'Login successful', { user, token }, HttpStatus.OK);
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
      const { user, token, refreshToken, is_new_user } = await AuthService.loginWithGoogle(id_token);
      setRefreshTokenCookie(res, refreshToken);

      return ApiResponse.success(
        res,
        is_new_user ? 'Google registration successful' : 'Google login successful',
        { user, token, is_new_user },
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/auth/refresh
   * Rotates HttpOnly refresh_token cookie and returns a new short-lived access token
   */
  static async refresh(req, res, next) {
    try {
      const incomingRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
      const { user, token, refreshToken } = await AuthService.refreshAccessToken(
        incomingRefreshToken
      );
      setRefreshTokenCookie(res, refreshToken);

      return ApiResponse.success(
        res,
        'Token refreshed successfully',
        { user, token },
        HttpStatus.OK
      );
    } catch (error) {
      clearRefreshTokenCookie(res);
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
   * PUT /api/v1/auth/change-password
   */
  static async changePassword(req, res, next) {
    try {
      const { old_password, new_password } = req.body;
      await AuthService.changePassword(req.user.id, old_password, new_password);
      clearRefreshTokenCookie(res);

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
      const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
      await AuthService.logout(req.token, refreshToken);
      clearRefreshTokenCookie(res);

      return ApiResponse.success(res, 'Logged out successfully', null, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }
}
