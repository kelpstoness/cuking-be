import { z } from 'zod';

const booleanField = z.preprocess((val) => {
  if (typeof val === 'string') {
    if (val.toLowerCase() === 'true') return true;
    if (val.toLowerCase() === 'false') return false;
  }
  return val;
}, z.boolean());

const tagsArrayField = z.preprocess((val) => {
  if (val === undefined || val === null || val === '') return [];
  if (Array.isArray(val)) return val.map((v) => String(v).trim()).filter(Boolean);
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map((v) => String(v).trim()).filter(Boolean);
        }
      } catch {
        // Fallback to comma split
      }
    }
    return trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return val;
}, z.array(z.string()));

export const createKnowledgeSchema = z.object({
  title: z
    .string({ required_error: 'Knowledge title is required' })
    .trim()
    .min(2, 'Knowledge title must be at least 2 characters')
    .max(200, 'Knowledge title must be at most 200 characters'),
  category: z
    .string()
    .trim()
    .min(2, 'Category must be at least 2 characters')
    .max(50, 'Category must be at most 50 characters')
    .optional()
    .default('Umum'),
  content: z
    .string()
    .trim()
    .min(5, 'Knowledge content must be at least 5 characters')
    .optional(),
  tags: tagsArrayField.optional().default([]),
  is_active: booleanField.optional().default(true),
});

export const updateKnowledgeSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Knowledge title must be at least 2 characters')
    .max(200, 'Knowledge title must be at most 200 characters')
    .optional(),
  category: z
    .string()
    .trim()
    .min(2, 'Category must be at least 2 characters')
    .max(50, 'Category must be at most 50 characters')
    .optional(),
  content: z
    .string()
    .trim()
    .min(5, 'Knowledge content must be at least 5 characters')
    .optional(),
  tags: tagsArrayField.optional(),
  is_active: booleanField.optional(),
});

export const knowledgeIdParamSchema = z.object({
  id: z.string().uuid('Knowledge ID must be a valid UUID'),
});
