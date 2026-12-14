import { Router } from 'express';
import { ArticleController } from '../controllers/article.controller.js';
import { authenticate, authorize, optionalAuthenticate } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { uploadImageList } from '../middlewares/upload.middleware.js';
import {
  createArticleSchema,
  updateArticleSchema,
  articleIdParamSchema,
  articleIdOrSlugParamSchema,
} from '../validations/article.validation.js';

const router = Router();

// Public routes (Draft articles are visible to Admin only)
router.get('/', optionalAuthenticate, ArticleController.getAll);
router.get(
  '/:idOrSlug',
  optionalAuthenticate,
  validate(articleIdOrSlugParamSchema, 'params'),
  ArticleController.getByIdOrSlug
);

// Admin-only routes
router.post(
  '/content-images',
  authenticate,
  authorize('admin'),
  uploadImageList(['image', 'images', 'file'], { maxCount: 5, maxSizeMB: 3 }),
  ArticleController.uploadContentImages
);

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
