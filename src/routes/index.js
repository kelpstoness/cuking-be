import { Router } from 'express';
import healthRoute from './health.route.js';
import userRoute from './user.route.js';
import authRoute from './auth.route.js';
import shelterRoute from './shelter.route.js';

const router = Router();

// Mount routes
router.use('/health', healthRoute);
router.use('/auth', authRoute);
router.use('/users', userRoute);
router.use('/shelters', shelterRoute);

export default router;

