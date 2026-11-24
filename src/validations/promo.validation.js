import { z } from 'zod';

const booleanField = z.preprocess((val) => {
  if (typeof val === 'string') {
    if (val.toLowerCase() === 'true') return true;
    if (val.toLowerCase() === 'false') return false;
  }
  return val;
}, z.boolean());

const dateStringSchema = z
  .string({ required_error: 'Date is required' })
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format');

const urlArrayField = z.preprocess((val) => {
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        return JSON.parse(trimmed);
      } catch {
        return [trimmed];
      }
    }
    return [trimmed];
  }
  return val;
}, z.array(z.string().url('Each image URL must be a valid URL')));

export const createPromoSchema = z
  .object({
    title: z
      .string({ required_error: 'Promo title is required' })
      .trim()
      .min(2, 'Promo title must be at least 2 characters')
      .max(150, 'Promo title must be at most 150 characters'),
    description: z.string().trim().optional().nullable(),
    image_urls: urlArrayField.optional().default([]),
    start_date: dateStringSchema,
    end_date: dateStringSchema,
    is_active: booleanField.optional().default(true),
  })
  .refine((data) => data.end_date >= data.start_date, {
    message: 'End date must be on or after start date',
    path: ['end_date'],
  });

export const updatePromoSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'Promo title must be at least 2 characters')
      .max(150, 'Promo title must be at most 150 characters')
      .optional(),
    description: z.string().trim().optional().nullable(),
    image_urls: urlArrayField.optional(),
    start_date: dateStringSchema.optional(),
    end_date: dateStringSchema.optional(),
    is_active: booleanField.optional(),
  })
  .refine(
    (data) => {
      if (data.start_date && data.end_date) {
        return data.end_date >= data.start_date;
      }
      return true;
    },
    {
      message: 'End date must be on or after start date',
      path: ['end_date'],
    }
  );

export const promoIdParamSchema = z.object({
  id: z.string().uuid('Promo ID must be a valid UUID'),
});
