import { Router } from 'express';
import { UserController } from '../controllers/user.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import {
  createUserSchema,
  updateUserSchema,
  userIdParamSchema,
} from '../validations/user.validation.js';

const router = Router();

// All user management routes require authentication
router.use(authenticate);

// List users (Admin only)
router.get('/', authorize('admin'), UserController.getAll);

// Get user by ID (Authenticated user or Admin)
router.get('/:id', validate(userIdParamSchema, 'params'), UserController.getById);

// Create user (Admin only - normal users register via /auth/register)
router.post(
  '/',
  authorize('admin'),
  validate(createUserSchema, 'body'),
  UserController.create
);

// Update user
router.put(
  '/:id',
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
