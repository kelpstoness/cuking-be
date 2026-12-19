import { Router } from 'express';
import { WhatsAppController } from '../controllers/whatsapp.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { sendWaTestSchema } from '../validations/whatsapp.validation.js';

const router = Router();

router.get('/status', authenticate, authorize('admin'), WhatsAppController.getStatus);
router.post('/reset', authenticate, authorize('admin'), WhatsAppController.resetSession);
router.post(
  '/test',
  authenticate,
  authorize('admin'),
  validate(sendWaTestSchema, 'body'),
  WhatsAppController.sendTest
);

export default router;
