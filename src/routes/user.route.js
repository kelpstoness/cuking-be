import { Router } from 'express';
import { UserController } from '../controllers/user.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { uploadSingleImage } from '../middlewares/upload.middleware.js';
import {
  createUserSchema,
  updateUserSchema,
  updateProfileSchema,
  userIdParamSchema,
} from '../validations/user.validation.js';

const router = Router();

// All user routes require authentication
router.use(authenticate);

// Authenticated user's own profile & avatar (MUST be declared before /:id)
router.get('/me', UserController.getMe);
router.put('/me', validate(updateProfileSchema, 'body'), UserController.updateProfile);
router.put('/me/avatar', uploadSingleImage('avatar', { maxSizeMB: 2 }), UserController.updateAvatar);

// List users (Admin only)
router.get('/', authorize('admin'), UserController.getAll);

// Get user by ID (Admin only — normal users use /users/me)
router.get('/:id', authorize('admin'), validate(userIdParamSchema, 'params'), UserController.getById);

// Create user (Admin only - normal users register via /auth/register)
router.post(
  '/',
  authorize('admin'),
  validate(createUserSchema, 'body'),
  UserController.create
);

// Update user by ID (Admin only — normal users use PUT /users/me)
router.put(
  '/:id',
  authorize('admin'),
  validate(userIdParamSchema, 'params'),
  validate(updateUserSchema, 'body'),
  UserController.update
);

// Delete user (Admin only)
router.delete(
  '/:id',
  authorize('admin'),
  validate(userIdParamSchema, 'params'),
  UserController.delete
);

export default router;
