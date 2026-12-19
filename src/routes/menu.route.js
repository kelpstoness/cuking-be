import { Router } from 'express';
import { MenuController } from '../controllers/menu.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { uploadImageList, uploadSpreadsheetFile } from '../middlewares/upload.middleware.js';
import {
  createMenuSchema,
  updateMenuSchema,
  toggleBestSellerSchema,
  menuIdParamSchema,
} from '../validations/menu.validation.js';

const router = Router();

// Public routes
router.get('/', MenuController.getAll);
router.get('/import/template', authenticate, authorize('admin'), MenuController.downloadTemplate);
router.get('/:id', validate(menuIdParamSchema, 'params'), MenuController.getById);

// Admin-only routes
router.post(
  '/import',
  authenticate,
  authorize('admin'),
  uploadSpreadsheetFile('file', { maxSizeMB: 5 }),
  MenuController.importSpreadsheet
);

router.post(
  '/',
  authenticate,
  authorize('admin'),
  uploadImageList(['images', 'image'], { maxCount: 5, maxSizeMB: 3 }),
  validate(createMenuSchema, 'body'),
  MenuController.create
);

router.put(
  '/:id',
  authenticate,
  authorize('admin'),
  validate(menuIdParamSchema, 'params'),
  uploadImageList(['images', 'image'], { maxCount: 5, maxSizeMB: 3 }),
  validate(updateMenuSchema, 'body'),
  MenuController.update
);

router.put(
  '/:id/images',
  authenticate,
  authorize('admin'),
  validate(menuIdParamSchema, 'params'),
  uploadImageList(['images', 'image'], { maxCount: 5, maxSizeMB: 3 }),
  MenuController.updateImages
);

router.patch(
  '/:id/best-seller',
  authenticate,
  authorize('admin'),
  validate(menuIdParamSchema, 'params'),
  validate(toggleBestSellerSchema, 'body'),
  MenuController.toggleBestSeller
);

router.delete(
  '/:id',
  authenticate,
  authorize('admin'),
  validate(menuIdParamSchema, 'params'),
  MenuController.delete
);

export default router;
