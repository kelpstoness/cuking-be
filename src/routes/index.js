import { Router } from 'express';
import healthRoute from './health.route.js';
import userRoute from './user.route.js';

const router = Router();

// Mount routes
router.use('/health', healthRoute);
router.use('/users', userRoute);

export default router;

