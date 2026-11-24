import { Router } from 'express';
import { ArticleController } from '../controllers/article.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { uploadImageList } from '../middlewares/upload.middleware.js';
import {
  createArticleSchema,
  updateArticleSchema,
  articleIdParamSchema,
  articleIdOrSlugParamSchema,
} from '../validations/article.validation.js';

const router = Router();

// Public routes
router.get('/', ArticleController.getAll);
router.get('/:idOrSlug', validate(articleIdOrSlugParamSchema, 'params'), ArticleController.getByIdOrSlug);

// Admin-only routes
router.post(
  '/',
  authenticate,
  authorize('admin'),
  uploadImageList(['images', 'image'], { maxCount: 5, maxSizeMB: 3 }),
  validate(createArticleSchema, 'body'),
  ArticleController.create
);

router.put(
  '/:id',
  authenticate,
  authorize('admin'),
  validate(articleIdParamSchema, 'params'),
  uploadImageList(['images', 'image'], { maxCount: 5, maxSizeMB: 3 }),
  validate(updateArticleSchema, 'body'),
  ArticleController.update
);

router.put(
  '/:id/images',
  authenticate,
  authorize('admin'),
  validate(articleIdParamSchema, 'params'),
  uploadImageList(['images', 'image'], { maxCount: 5, maxSizeMB: 3 }),
  ArticleController.updateImages
);

router.delete(
  '/:id',
  authenticate,
  authorize('admin'),
  validate(articleIdParamSchema, 'params'),
  ArticleController.delete
);

export default router;
