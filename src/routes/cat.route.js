import { Router } from 'express';
import { CatController } from '../controllers/cat.controller.js';
import {
  authenticate,
  authorize,
  optionalAuthenticate,
  verifyAiModelSecret,
} from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { uploadImageList } from '../middlewares/upload.middleware.js';
import {
  createCatSchema,
  updateCatSchema,
  updateCatStatusSchema,
  catIdParamSchema,
  catIdOrCodeParamSchema,
} from '../validations/cat.validation.js';

const router = Router();

// AI Recommendation Model service pull feed (must be registered before /:idOrCode)
router.get('/ai-feed', verifyAiModelSecret, CatController.getAiFeed);
router.get(
  '/ai-feed/:idOrCode',
  verifyAiModelSecret,
  validate(catIdOrCodeParamSchema, 'params'),
  CatController.getAiFeedById
);

// Public catalog routes
router.get('/', CatController.getAll);
router.get(
  '/:idOrCode',
  optionalAuthenticate,
  validate(catIdOrCodeParamSchema, 'params'),
  CatController.getById
);

// Admin-only routes
router.post(
  '/',
  authenticate,
  authorize('admin'),
  uploadImageList(['photos', 'photo'], { maxCount: 5, maxSizeMB: 5 }),
  validate(createCatSchema, 'body'),
  CatController.create
);

router.put(
  '/:id',
  authenticate,
  authorize('admin'),
  validate(catIdParamSchema, 'params'),
  uploadImageList(['photos', 'photo'], { maxCount: 5, maxSizeMB: 5 }),
  validate(updateCatSchema, 'body'),
  CatController.update
);

router.patch(
  '/:id/status',
  authenticate,
  authorize('admin'),
  validate(catIdParamSchema, 'params'),
  validate(updateCatStatusSchema, 'body'),
  CatController.updateStatus
);

router.put(
  '/:id/photos',
  authenticate,
  authorize('admin'),
  validate(catIdParamSchema, 'params'),
  uploadImageList(['photos', 'photo'], { maxCount: 5, maxSizeMB: 5 }),
  CatController.updatePhotos
);

router.delete(
  '/:id',
  authenticate,
  authorize('admin'),
  validate(catIdParamSchema, 'params'),
  CatController.delete
);

export default router;
