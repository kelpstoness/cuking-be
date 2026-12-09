import { Router } from 'express';
import { SecurityController } from '../controllers/security.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';

const router = Router();

// Admin-only security logs & attacker IP tracking summary
router.get('/logs', authenticate, authorize('admin'), SecurityController.getLogs);
router.get('/summary', authenticate, authorize('admin'), SecurityController.getSummary);

export default router;
