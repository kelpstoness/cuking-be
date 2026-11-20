import { z } from 'zod';

const booleanField = z.preprocess((val) => {
  if (typeof val === 'string') {
    if (val.toLowerCase() === 'true') return true;
    if (val.toLowerCase() === 'false') return false;
  }
  return val;
}, z.boolean());

export const createShelterSchema = z.object({
  name: z
    .string({ required_error: 'Shelter name is required' })
    .trim()
    .min(2, 'Shelter name must be at least 2 characters')
    .max(150, 'Shelter name must be at most 150 characters'),
  story: z
    .string({ required_error: 'Shelter story is required' })
    .trim()
    .min(10, 'Shelter story must be at least 10 characters'),
  photo_url: z.string().url('Photo URL must be a valid URL').optional().nullable().or(z.literal('')),
  contact_info: z
    .string()
    .trim()
    .max(150, 'Contact info must be at most 150 characters')
    .optional()
    .nullable(),
  is_active: booleanField.optional().default(true),
});

export const updateShelterSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Shelter name must be at least 2 characters')
    .max(150, 'Shelter name must be at most 150 characters')
    .optional(),
  story: z
    .string()
    .trim()
    .min(10, 'Shelter story must be at least 10 characters')
    .optional(),
  photo_url: z.string().url('Photo URL must be a valid URL').optional().nullable().or(z.literal('')),
  contact_info: z
    .string()
    .trim()
    .max(150, 'Contact info must be at most 150 characters')
    .optional()
    .nullable(),
  is_active: booleanField.optional(),
});

export const shelterIdParamSchema = z.object({
  id: z.string().uuid('Shelter ID must be a valid UUID'),
});
