import { Router } from 'express';
import { FaqController } from '../controllers/faq.controller.js';
import { authenticate, authorize, optionalAuthenticate } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import {
  createFaqSchema,
  updateFaqSchema,
  faqIdParamSchema,
} from '../validations/faq.validation.js';

const router = Router();

// Public routes (inactive FAQs are visible to Admin only)
router.get('/', optionalAuthenticate, FaqController.getAll);
router.get(
  '/:id',
  optionalAuthenticate,
  validate(faqIdParamSchema, 'params'),
  FaqController.getById
);

// Admin-only routes
router.post(
  '/',
  authenticate,
  authorize('admin'),
  validate(createFaqSchema, 'body'),
  FaqController.create
);

router.put(
  '/:id',
  authenticate,
  authorize('admin'),
  validate(faqIdParamSchema, 'params'),
  validate(updateFaqSchema, 'body'),
  FaqController.update
);

router.delete(
  '/:id',
  authenticate,
  authorize('admin'),
  validate(faqIdParamSchema, 'params'),
  FaqController.delete
);

export default router;
