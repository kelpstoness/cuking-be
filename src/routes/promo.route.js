import { Router } from 'express';
import { PromoController } from '../controllers/promo.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { uploadImageList } from '../middlewares/upload.middleware.js';
import {
  createPromoSchema,
  updatePromoSchema,
  promoIdParamSchema,
} from '../validations/promo.validation.js';

const router = Router();

// Public routes
router.get('/', PromoController.getAll);
router.get('/:id', validate(promoIdParamSchema, 'params'), PromoController.getById);

// Admin-only routes
router.post(
  '/',
  authenticate,
  authorize('admin'),
  uploadImageList(['images', 'image'], { maxCount: 5, maxSizeMB: 3 }),
  validate(createPromoSchema, 'body'),
  PromoController.create
);

router.put(
  '/:id',
  authenticate,
  authorize('admin'),
  validate(promoIdParamSchema, 'params'),
  uploadImageList(['images', 'image'], { maxCount: 5, maxSizeMB: 3 }),
  validate(updatePromoSchema, 'body'),
  PromoController.update
);

router.put(
  '/:id/images',
  authenticate,
  authorize('admin'),
  validate(promoIdParamSchema, 'params'),
  uploadImageList(['images', 'image'], { maxCount: 5, maxSizeMB: 3 }),
  PromoController.updateImages
);

router.delete(
  '/:id',
  authenticate,
  authorize('admin'),
  validate(promoIdParamSchema, 'params'),
  PromoController.delete
);

export default router;
