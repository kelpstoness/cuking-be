import { Router } from 'express';
import { ReservationController } from '../controllers/reservation.controller.js';
import { authenticate, authorize, optionalAuthenticate } from '../middlewares/auth.middleware.js';
import { reservationLookupLimiter } from '../middlewares/rateLimiter.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import {
  createReservationSchema,
  updateReservationSchema,
  reservationIdParamSchema,
  reservationCodeParamSchema,
} from '../validations/reservation.validation.js';

const router = Router();

// Public / Guest or Logged-in User can book a table
router.post(
  '/',
  optionalAuthenticate,
  validate(createReservationSchema, 'body'),
  ReservationController.create
);

// Public check booking status by reservation code (rate limited & PII-redacted)
router.get(
  '/code/:code',
  reservationLookupLimiter,
  validate(reservationCodeParamSchema, 'params'),
  ReservationController.getByCode
);

// Logged-in user can view and cancel their own table reservations
router.get('/me', authenticate, ReservationController.getMyReservations);
router.patch(
  '/:id/cancel',
  authenticate,
  validate(reservationIdParamSchema, 'params'),
  ReservationController.cancelMyReservation
);

// Admin-only management routes
router.get('/', authenticate, authorize('admin'), ReservationController.getAll);
router.get(
  '/:id',
  authenticate,
  authorize('admin'),
  validate(reservationIdParamSchema, 'params'),
  ReservationController.getById
);
router.put(
  '/:id',
  authenticate,
  authorize('admin'),
  validate(reservationIdParamSchema, 'params'),
  validate(updateReservationSchema, 'body'),
  ReservationController.update
);
router.delete(
  '/:id',
  authenticate,
  authorize('admin'),
  validate(reservationIdParamSchema, 'params'),
  ReservationController.delete
);

export default router;
