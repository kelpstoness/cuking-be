import { z } from 'zod';

const booleanField = z.preprocess((val) => {
  if (typeof val === 'string') {
    const normalized = val.trim().toLowerCase();
    if (normalized === 'true') return true;
    if (normalized === 'false') return false;
  }
  return val;
}, z.boolean());

const focusKeywordField = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
  z.string().trim().max(100, 'Focus keyword must be at most 100 characters').nullable()
);

const tagsArrayField = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === null) return [];
    let items = val;
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (!trimmed) return [];
      if (trimmed.startsWith('[')) {
        try {
          items = JSON.parse(trimmed);
        } catch {
          items = trimmed.split(',');
        }
      } else {
        items = trimmed.split(',');
      }
    }
    if (!Array.isArray(items)) return items;
    return items
      .map((item) => (typeof item === 'string' ? item.trim() : item))
      .filter((item) => (typeof item === 'string' ? item.length > 0 : true));
  },
  z
    .array(
      z
        .string()
        .trim()
        .min(1, 'Tag cannot be empty')
        .max(50, 'Each tag must be at most 50 characters')
    )
    .max(10, 'At most 10 tags are allowed')
    .transform((tags) => {
      const seen = new Set();
      return tags.filter((tag) => {
        const key = tag.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    })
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
  focus_keyword: focusKeywordField.optional().default(null),
  tags: tagsArrayField.optional().default([]),
  is_noindex: booleanField.optional().default(false),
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
  focus_keyword: focusKeywordField.optional(),
  tags: tagsArrayField.optional(),
  is_noindex: booleanField.optional(),
});

export const articleIdParamSchema = z.object({
  id: z.string().uuid('Article ID must be a valid UUID'),
});

export const articleIdOrSlugParamSchema = z.object({
  idOrSlug: z.string().trim().min(1, 'Article ID or slug is required'),
});
