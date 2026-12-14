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
      const { user, requires_verification } = await AuthService.register(req.body);

      const message = requires_verification
        ? 'Registration successful. Please verify your email using the OTP sent to your inbox before logging in.'
        : 'User registered successfully. You may now log in.';

      return ApiResponse.success(
        res,
        message,
        { user, requires_verification },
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
   * POST /api/v1/auth/verify-email
   */
  static async verifyEmail(req, res, next) {
    try {
      const { email, otp } = req.body;
      const user = await AuthService.verifyEmail(email, otp);
      return ApiResponse.success(res, 'Email verified successfully', user, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/auth/resend-verification
   */
  static async resendVerification(req, res, next) {
    try {
      const { email } = req.body;
      await AuthService.resendVerificationOtp(email);
      return ApiResponse.success(
        res,
        'Verification OTP has been sent to your email',
        null,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/auth/forgot-password
   */
  static async forgotPassword(req, res, next) {
    try {
      const { email } = req.body;
      await AuthService.forgotPassword(email);
      return ApiResponse.success(
        res,
        'If the email is registered, a password reset OTP has been sent',
        null,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/auth/reset-password
   */
  static async resetPassword(req, res, next) {
    try {
      const { email, otp, new_password } = req.body;
      await AuthService.resetPassword(email, otp, new_password);
      clearRefreshTokenCookie(res);

      return ApiResponse.success(
        res,
        'Password has been reset successfully. Please login with your new password.',
        null,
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
   * POST /api/v1/auth/set-password
   */
  static async setPassword(req, res, next) {
    try {
      const { new_password } = req.body;
      await AuthService.setPassword(req.user.id, new_password);

      return ApiResponse.success(res, 'Password set successfully', null, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/auth/google/link
   */
  static async linkGoogle(req, res, next) {
    try {
      const { id_token } = req.body;
      const user = await AuthService.linkGoogleAccount(req.user.id, id_token);

      return ApiResponse.success(res, 'Google account linked successfully', user, HttpStatus.OK);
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
