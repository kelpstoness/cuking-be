import { z } from 'zod';

export const FAQ_CATEGORIES = ['Umum', 'Adopsi', 'Kafe & Reservasi', 'Catroom'];

const booleanField = z.preprocess((val) => {
  if (typeof val === 'string') {
    const normalized = val.trim().toLowerCase();
    if (normalized === 'true') return true;
    if (normalized === 'false') return false;
  }
  return val;
}, z.boolean());

const displayOrderField = z.preprocess((val) => {
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return val;
}, z.number().int('Display order must be an integer').min(0, 'Display order must be 0 or greater'));

export const createFaqSchema = z.object({
  question: z
    .string({ required_error: 'FAQ question is required' })
    .trim()
    .min(5, 'Question must be at least 5 characters')
    .max(300, 'Question must be at most 300 characters'),
  answer: z
    .string({ required_error: 'FAQ answer is required' })
    .trim()
    .min(5, 'Answer must be at least 5 characters')
    .max(5000, 'Answer must be at most 5000 characters'),
  category: z.enum(FAQ_CATEGORIES).optional().default('Umum'),
  display_order: displayOrderField.optional().default(0),
  is_active: booleanField.optional().default(true),
});

export const updateFaqSchema = z.object({
  question: z
    .string()
    .trim()
    .min(5, 'Question must be at least 5 characters')
    .max(300, 'Question must be at most 300 characters')
    .optional(),
  answer: z
    .string()
    .trim()
    .min(5, 'Answer must be at least 5 characters')
    .max(5000, 'Answer must be at most 5000 characters')
    .optional(),
  category: z.enum(FAQ_CATEGORIES).optional(),
  display_order: displayOrderField.optional(),
  is_active: booleanField.optional(),
});

export const faqIdParamSchema = z.object({
  id: z.string().uuid('FAQ ID must be a valid UUID'),
});
