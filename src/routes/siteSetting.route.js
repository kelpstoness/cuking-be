import { Router } from 'express';
import { SiteSettingController } from '../controllers/siteSetting.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { uploadImageList } from '../middlewares/upload.middleware.js';
import { updateSiteSettingsSchema } from '../validations/siteSetting.validation.js';

const router = Router();

// Public route
router.get('/', SiteSettingController.get);

// Admin-only routes
router.put(
  '/',
  authenticate,
  authorize('admin'),
  uploadImageList(['images', 'image'], { maxCount: 5, maxSizeMB: 5 }),
  validate(updateSiteSettingsSchema, 'body'),
  SiteSettingController.update
);

router.put(
  '/hero-images',
  authenticate,
  authorize('admin'),
  uploadImageList(['images', 'image'], { maxCount: 5, maxSizeMB: 5 }),
  SiteSettingController.updateHeroImages
);

export default router;
