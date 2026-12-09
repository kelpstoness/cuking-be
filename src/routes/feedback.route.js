import { Router } from 'express';
import { FeedbackController } from '../controllers/feedback.controller.js';
import { authenticate, authorize, optionalAuthenticate } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import {
  createFeedbackSchema,
  updateFeedbackSentimentSchema,
  feedbackIdParamSchema,
} from '../validations/feedback.validation.js';

const router = Router();

// Public routes
router.get('/', FeedbackController.getAll);
router.get('/summary', FeedbackController.getSummary);
router.get('/:id', validate(feedbackIdParamSchema, 'params'), FeedbackController.getById);

// Public / Guest or Logged-in User can submit feedback
router.post(
  '/',
  optionalAuthenticate,
  validate(createFeedbackSchema, 'body'),
  FeedbackController.create
);

// Admin-only routes (Sentiment update, AI re-analysis & moderation)
router.patch(
  '/:id/sentiment',
  authenticate,
  authorize('admin'),
  validate(feedbackIdParamSchema, 'params'),
  validate(updateFeedbackSentimentSchema, 'body'),
  FeedbackController.updateSentiment
);

router.post(
  '/:id/analyze',
  authenticate,
  authorize('admin'),
  validate(feedbackIdParamSchema, 'params'),
  FeedbackController.reanalyzeSentiment
);

router.delete(
  '/:id',
  authenticate,
  authorize('admin'),
  validate(feedbackIdParamSchema, 'params'),
  FeedbackController.delete
);

export default router;
