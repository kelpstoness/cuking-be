import { z } from 'zod';

const booleanField = z.preprocess((val) => {
  if (typeof val === 'string') {
    if (val.toLowerCase() === 'true') return true;
    if (val.toLowerCase() === 'false') return false;
  }
  return val;
}, z.boolean());

const intField = z.preprocess((val) => {
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return val;
}, z.number({ required_error: 'Price is required' }).int('Price must be an integer').min(0, 'Price must be non-negative'));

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

export const createMenuSchema = z.object({
  name: z
    .string({ required_error: 'Menu name is required' })
    .trim()
    .min(2, 'Menu name must be at least 2 characters')
    .max(150, 'Menu name must be at most 150 characters'),
  category: z
    .string({ required_error: 'Menu category is required' })
    .trim()
    .min(2, 'Menu category must be at least 2 characters')
    .max(50, 'Menu category must be at most 50 characters'),
  description: z.string().trim().optional().nullable(),
  image_urls: urlArrayField.optional().default([]),
  price: intField,
  is_available: booleanField.optional().default(true),
  is_best_seller: booleanField.optional().default(false),
});

export const updateMenuSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Menu name must be at least 2 characters')
    .max(150, 'Menu name must be at most 150 characters')
    .optional(),
  category: z
    .string()
    .trim()
    .min(2, 'Menu category must be at least 2 characters')
    .max(50, 'Menu category must be at most 50 characters')
    .optional(),
  description: z.string().trim().optional().nullable(),
  image_urls: urlArrayField.optional(),
  price: intField.optional(),
  is_available: booleanField.optional(),
  is_best_seller: booleanField.optional(),
});

export const toggleBestSellerSchema = z.object({
  is_best_seller: booleanField.optional(),
});

export const menuIdParamSchema = z.object({
  id: z.string().uuid('Menu ID must be a valid UUID'),
});
