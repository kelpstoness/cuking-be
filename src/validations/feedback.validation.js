import { z } from 'zod';

const ratingField = z.preprocess((val) => {
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return val;
}, z.number({ required_error: 'Rating is required' }).int('Rating must be an integer').min(1, 'Rating must be between 1 and 5').max(5, 'Rating must be between 1 and 5'));

export const createFeedbackSchema = z.object({
  customer_name: z
    .string({ required_error: 'Customer name is required' })
    .trim()
    .min(2, 'Customer name must be at least 2 characters')
    .max(100, 'Customer name must be at most 100 characters'),
  rating: ratingField,
  comment: z
    .string({ required_error: 'Comment is required' })
    .trim()
    .min(3, 'Comment must be at least 3 characters')
    .max(2000, 'Comment must be at most 2000 characters'),
});

export const updateFeedbackSentimentSchema = z.object({
  sentiment_label: z.enum(['Positif', 'Netral', 'Negatif']),
  sentiment_confidence: z.number().min(0).max(1).optional().nullable(),
  is_wa_notified: z.boolean().optional(),
});

export const feedbackIdParamSchema = z.object({
  id: z.string().uuid('Feedback ID must be a valid UUID'),
});
