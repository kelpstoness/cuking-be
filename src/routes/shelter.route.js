import { Router } from 'express';
import { ShelterController } from '../controllers/shelter.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { uploadSingleImage } from '../middlewares/upload.middleware.js';
import {
  createShelterSchema,
  updateShelterSchema,
  shelterIdParamSchema,
} from '../validations/shelter.validation.js';

const router = Router();

// Public routes (Visitors & Adopters can view partner shelters)
router.get('/', ShelterController.getAll);
router.get('/:id', validate(shelterIdParamSchema, 'params'), ShelterController.getById);

// Admin-only routes (Supports both JSON body and multipart/form-data with optional 'photo' file)
router.post(
  '/',
  authenticate,
  authorize('admin'),
  uploadSingleImage('photo', { maxSizeMB: 3 }),
  validate(createShelterSchema, 'body'),
  ShelterController.create
);

router.put(
  '/:id',
  authenticate,
  authorize('admin'),
  validate(shelterIdParamSchema, 'params'),
  uploadSingleImage('photo', { maxSizeMB: 3 }),
  validate(updateShelterSchema, 'body'),
  ShelterController.update
);

router.put(
  '/:id/photo',
  authenticate,
  authorize('admin'),
  validate(shelterIdParamSchema, 'params'),
  uploadSingleImage('photo', { maxSizeMB: 3 }),
  ShelterController.updatePhoto
);

router.delete(
  '/:id',
  authenticate,
  authorize('admin'),
  validate(shelterIdParamSchema, 'params'),
  ShelterController.delete
);

export default router;
