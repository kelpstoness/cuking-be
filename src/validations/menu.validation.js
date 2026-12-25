import { z } from 'zod';

const booleanField = z.preprocess((val) => {
  if (typeof val === 'string') {
    if (val.toLowerCase() === 'true') return true;
    if (val.toLowerCase() === 'false') return false;
  }
  return val;
}, z.boolean());

const optionalIntField = z.preprocess((val) => {
  if (val === undefined || val === null || val === '') return undefined;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return undefined;
    const parsed = Number(trimmed);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return val;
}, z.number({ invalid_type_error: 'Price must be an integer' }).int('Price must be an integer').min(0, 'Price must be non-negative').max(10000000, 'Price must be at most 10000000').optional());

const menuVariantSchema = z.object({
  label: z
    .string({ required_error: 'Variant label is required' })
    .trim()
    .min(1, 'Variant label is required')
    .max(30, 'Variant label must be at most 30 characters'),
  price: z.preprocess(
    (val) => {
      if (typeof val === 'string') {
        const trimmed = val.trim();
        if (!trimmed) return Number.NaN;
        return Number(trimmed);
      }
      return val;
    },
    z
      .number({ invalid_type_error: 'Variant price must be an integer' })
      .int('Variant price must be an integer')
      .min(0, 'Variant price must be non-negative')
      .max(10000000, 'Variant price must be at most 10000000')
  ),
});

const variantsField = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return [];
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (!trimmed) return [];
      try {
        return JSON.parse(trimmed);
      } catch {
        return val;
      }
    }
    return val;
  },
  z
    .array(menuVariantSchema)
    .max(10, 'Maximum 10 variants allowed')
    .superRefine((variants, ctx) => {
      const seen = new Set();
      for (const variant of variants) {
        const key = variant.label.toLowerCase();
        if (seen.has(key)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [],
            message: 'Duplicate variant label',
          });
          return;
        }
        seen.add(key);
      }
    })
    .optional()
);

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

export const createMenuSchema = z
  .object({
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
    price: optionalIntField,
    variants: variantsField,
    is_available: booleanField.optional().default(true),
    is_best_seller: booleanField.optional().default(false),
  })
  .superRefine((data, ctx) => {
    const hasVariants = Array.isArray(data.variants) && data.variants.length > 0;
    if (data.price === undefined && !hasVariants) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['price'],
        message: 'Price is required when variants is empty',
      });
    }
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
  price: optionalIntField,
  variants: variantsField,
  is_available: booleanField.optional(),
  is_best_seller: booleanField.optional(),
});

export const toggleBestSellerSchema = z.object({
  is_best_seller: booleanField.optional(),
});

export const menuIdParamSchema = z.object({
  id: z.string().uuid('Menu ID must be a valid UUID'),
});
