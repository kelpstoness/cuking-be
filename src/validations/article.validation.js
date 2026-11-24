import { z } from 'zod';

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

export const createArticleSchema = z.object({
  title: z
    .string({ required_error: 'Article title is required' })
    .trim()
    .min(3, 'Article title must be at least 3 characters')
    .max(200, 'Article title must be at most 200 characters'),
  slug: z
    .string()
    .trim()
    .min(3, 'Slug must be at least 3 characters')
    .max(220, 'Slug must be at most 220 characters')
    .optional(),
  category: z
    .string()
    .trim()
    .min(2, 'Category must be at least 2 characters')
    .max(50, 'Category must be at most 50 characters')
    .optional()
    .default('Edukasi'),
  image_urls: urlArrayField.optional().default([]),
  excerpt: z
    .string()
    .trim()
    .max(300, 'Excerpt must be at most 300 characters')
    .optional()
    .nullable(),
  content: z
    .string({ required_error: 'Article content is required' })
    .trim()
    .min(10, 'Article content must be at least 10 characters'),
  status: z.enum(['Draft', 'Published']).optional().default('Draft'),
  meta_title: z
    .string()
    .trim()
    .max(200, 'Meta title must be at most 200 characters')
    .optional()
    .nullable(),
  meta_description: z
    .string()
    .trim()
    .max(300, 'Meta description must be at most 300 characters')
    .optional()
    .nullable(),
});

export const updateArticleSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Article title must be at least 3 characters')
    .max(200, 'Article title must be at most 200 characters')
    .optional(),
  slug: z
    .string()
    .trim()
    .min(3, 'Slug must be at least 3 characters')
    .max(220, 'Slug must be at most 220 characters')
    .optional(),
  category: z
    .string()
    .trim()
    .min(2, 'Category must be at least 2 characters')
    .max(50, 'Category must be at most 50 characters')
    .optional(),
  image_urls: urlArrayField.optional(),
  excerpt: z
    .string()
    .trim()
    .max(300, 'Excerpt must be at most 300 characters')
    .optional()
    .nullable(),
  content: z
    .string()
    .trim()
    .min(10, 'Article content must be at least 10 characters')
    .optional(),
  status: z.enum(['Draft', 'Published']).optional(),
  meta_title: z
    .string()
    .trim()
    .max(200, 'Meta title must be at most 200 characters')
    .optional()
    .nullable(),
  meta_description: z
    .string()
    .trim()
    .max(300, 'Meta description must be at most 300 characters')
    .optional()
    .nullable(),
});

export const articleIdParamSchema = z.object({
  id: z.string().uuid('Article ID must be a valid UUID'),
});

export const articleIdOrSlugParamSchema = z.object({
  idOrSlug: z.string().trim().min(1, 'Article ID or slug is required'),
});
