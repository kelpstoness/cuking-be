import { Router } from 'express';
import { AdoptionController } from '../controllers/adoption.controller.js';
import { ModelReviewController } from '../controllers/modelReview.controller.js';
import {
  authenticate,
  authorize,
  verifyAiModelSecret,
} from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import {
  createPreferenceSchema,
  createTicketSchema,
  adminUpdateTicketSchema,
  ticketIdParamSchema,
} from '../validations/adoption.validation.js';
import {
  createModelReviewSchema,
  modelReviewIdParamSchema,
} from '../validations/modelReview.validation.js';

const router = Router();

/**
 * Allow either AI Recommendation Model secret (`x-ai-webhook-secret`) OR Admin JWT Bearer token
 */
const authenticateAiOrAdmin = (req, res, next) => {
  if (req.headers['x-ai-webhook-secret']) {
    return verifyAiModelSecret(req, res, next);
  }
  return authenticate(req, res, (err) => {
    if (err) return next(err);
    return authorize('admin')(req, res, next);
  });
};

// Public adoption form choice lists (occupations, adoption reasons, etc.)
router.get('/form-options', AdoptionController.getFormOptions);

// Step 1 — Lifestyle Preferences & AI Recommendations (Authenticated User)
router.post(
  '/preferences',
  authenticate,
  validate(createPreferenceSchema, 'body'),
  AdoptionController.submitPreferences
);
router.get('/preferences/me', authenticate, AdoptionController.getMyPreferences);
router.get('/recommendations/me', authenticate, AdoptionController.getMyRecommendations);

// Step 2 — Serious Adoption Tickets (User; /tickets/me must precede /tickets/:id)
router.post(
  '/tickets',
  authenticate,
  validate(createTicketSchema, 'body'),
  AdoptionController.createTicket
);
router.get('/tickets/me', authenticate, AdoptionController.getMyTickets);
router.patch(
  '/tickets/:id/cancel',
  authenticate,
  validate(ticketIdParamSchema, 'params'),
  AdoptionController.cancelMyTicket
);

// Step 3 — Admin Dashboard & Ticket Review
router.get('/tickets', authenticate, authorize('admin'), AdoptionController.getAllTickets);
router.get(
  '/tickets/:id',
  authenticate,
  validate(ticketIdParamSchema, 'params'),
  AdoptionController.getTicketById
);
router.patch(
  '/tickets/:id',
  authenticate,
  authorize('admin'),
  validate(ticketIdParamSchema, 'params'),
  validate(adminUpdateTicketSchema, 'body'),
  AdoptionController.updateTicketByAdmin
);

// AI Training Pairs Export (Admin or AI Service)
router.get('/training-pairs', authenticateAiOrAdmin, AdoptionController.getTrainingPairs);

// Recommendation Model Reviews & Sentiment Analysis (/reviews/me & /reviews/summary must precede /reviews/:id)
router.post(
  '/reviews',
  authenticate,
  validate(createModelReviewSchema, 'body'),
  ModelReviewController.create
);
router.get('/reviews/me', authenticate, ModelReviewController.getMyReviews);
router.get('/reviews/summary', authenticate, authorize('admin'), ModelReviewController.getSummary);
router.get('/reviews', authenticate, authorize('admin'), ModelReviewController.getAll);
router.post(
  '/reviews/:id/analyze',
  authenticate,
  authorize('admin'),
  validate(modelReviewIdParamSchema, 'params'),
  ModelReviewController.reanalyzeSentiment
);
router.delete(
  '/reviews/:id',
  authenticate,
  authorize('admin'),
  validate(modelReviewIdParamSchema, 'params'),
  ModelReviewController.delete
);

export default router;
