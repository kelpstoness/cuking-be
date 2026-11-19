import { Router } from 'express';
import { AuthController } from '../controllers/auth.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { authLimiter } from '../middlewares/rateLimiter.middleware.js';
import {
  registerSchema,
  loginSchema,
  googleAuthSchema,
  updateProfileSchema,
  changePasswordSchema,
} from '../validations/auth.validation.js';

const router = Router();

// Public routes (Rate limited to 10 requests / 15 minutes)
router.post('/register', authLimiter, validate(registerSchema, 'body'), AuthController.register);
router.post('/login', authLimiter, validate(loginSchema, 'body'), AuthController.login);
router.post('/google', authLimiter, validate(googleAuthSchema, 'body'), AuthController.googleLogin);

// Protected routes (Requires valid JWT Bearer token)
router.get('/me', authenticate, AuthController.getMe);
router.put('/profile', authenticate, validate(updateProfileSchema, 'body'), AuthController.updateProfile);
router.put(
  '/change-password',
  authenticate,
  validate(changePasswordSchema, 'body'),
  AuthController.changePassword
);
router.post('/logout', authenticate, AuthController.logout);

export default router;
