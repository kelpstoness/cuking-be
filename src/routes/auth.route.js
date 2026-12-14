import { Router } from 'express';
import { AuthController } from '../controllers/auth.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { authLimiter, otpEmailLimiter } from '../middlewares/rateLimiter.middleware.js';
import {
  registerSchema,
  loginSchema,
  googleAuthSchema,
  changePasswordSchema,
  setPasswordSchema,
  verifyEmailSchema,
  emailOnlySchema,
  resetPasswordSchema,
} from '../validations/auth.validation.js';

const router = Router();

// Public routes (Rate limited to 10 requests / 15 minutes)
router.post('/register', authLimiter, validate(registerSchema, 'body'), AuthController.register);
router.post('/login', authLimiter, validate(loginSchema, 'body'), AuthController.login);
router.post('/google', authLimiter, validate(googleAuthSchema, 'body'), AuthController.googleLogin);
router.post('/refresh', AuthController.refresh);

// Email Verification & Password Reset via 6-digit OTP
router.post('/verify-email', authLimiter, validate(verifyEmailSchema, 'body'), AuthController.verifyEmail);
router.post(
  '/resend-verification',
  otpEmailLimiter,
  validate(emailOnlySchema, 'body'),
  AuthController.resendVerification
);
router.post(
  '/forgot-password',
  otpEmailLimiter,
  validate(emailOnlySchema, 'body'),
  AuthController.forgotPassword
);
router.post(
  '/reset-password',
  authLimiter,
  validate(resetPasswordSchema, 'body'),
  AuthController.resetPassword
);

// Protected auth routes (Requires valid JWT Bearer token)
router.get('/me', authenticate, AuthController.getMe);
router.put(
  '/change-password',
  authenticate,
  validate(changePasswordSchema, 'body'),
  AuthController.changePassword
);
router.post(
  '/set-password',
  authenticate,
  validate(setPasswordSchema, 'body'),
  AuthController.setPassword
);
router.post(
  '/google/link',
  authenticate,
  authLimiter,
  validate(googleAuthSchema, 'body'),
  AuthController.linkGoogle
);
router.post('/logout', authenticate, AuthController.logout);

export default router;
