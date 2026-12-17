import { z } from 'zod';

const ratingField = z.preprocess((val) => {
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return val;
}, z.number({ required_error: 'Rating is required' }).int('Rating must be an integer').min(1, 'Rating must be between 1 and 5').max(5, 'Rating must be between 1 and 5'));

export const createModelReviewSchema = z.object({
  preference_id: z.string().uuid('Preference ID must be a valid UUID').optional(),
  rating: ratingField,
  comment: z
    .string({ required_error: 'Comment is required' })
    .trim()
    .min(3, 'Comment must be at least 3 characters')
    .max(2000, 'Comment must be at most 2000 characters'),
});

export const modelReviewIdParamSchema = z.object({
  id: z.string().uuid('Review ID must be a valid UUID'),
});
