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
}, z.array(z.string().url('Each hero image URL must be a valid URL')));

const nullableIntField = (min, max, label) =>
  z.preprocess(
    (val) => {
      if (val === undefined) return undefined;
      if (val === null || val === '') return null;
      if (typeof val === 'string') {
        const trimmed = val.trim();
        if (!trimmed) return null;
        return Number(trimmed);
      }
      return val;
    },
    z
      .number({ invalid_type_error: `${label} must be an integer` })
      .int(`${label} must be an integer`)
      .min(min, `${label} must be at least ${min}`)
      .max(max, `${label} must be at most ${max}`)
      .nullable()
      .optional()
  );

export const updateSiteSettingsSchema = z.object({
  cafe_name: z
    .string()
    .trim()
    .min(2, 'Cafe name must be at least 2 characters')
    .max(100, 'Cafe name must be at most 100 characters')
    .optional(),
  tagline: z.string().trim().optional().nullable(),
  logo_url: z
    .string()
    .trim()
    .url('Logo URL must be a valid URL')
    .optional()
    .nullable()
    .or(z.literal('')),
  hero_image_urls: urlArrayField.optional(),
  address: z.string().trim().min(5, 'Address must be at least 5 characters').optional(),
  google_maps_url: z
    .string()
    .trim()
    .url('Google Maps URL must be a valid URL')
    .optional()
    .nullable()
    .or(z.literal('')),
  opening_hours: z
    .string()
    .trim()
    .min(3, 'Opening hours must be at least 3 characters')
    .max(150, 'Opening hours must be at most 150 characters')
    .optional(),
  whatsapp_number: z
    .string()
    .trim()
    .min(8, 'WhatsApp number must be at least 8 characters')
    .max(30, 'WhatsApp number must be at most 30 characters')
    .optional(),
  adoption_whatsapp_number: z
    .string()
    .trim()
    .min(8, 'Adoption WhatsApp number must be at least 8 characters')
    .max(30, 'Adoption WhatsApp number must be at most 30 characters')
    .optional()
    .nullable()
    .or(z.literal('')),
  email_contact: z
    .string()
    .trim()
    .email('Contact email must be a valid email address')
    .max(150)
    .optional()
    .nullable()
    .or(z.literal('')),
  instagram_handle: z
    .string()
    .trim()
    .max(100, 'Instagram handle must be at most 100 characters')
    .optional()
    .nullable(),
  chatbot_knowledge_base: z.string().trim().optional().nullable(),
  default_meta_title: z
    .string()
    .trim()
    .max(150, 'Default meta title must be at most 150 characters')
    .optional()
    .nullable(),
  default_meta_description: z
    .string()
    .trim()
    .max(300, 'Default meta description must be at most 300 characters')
    .optional()
    .nullable(),
  cat_area_htm: nullableIntField(0, 10000000, 'cat_area_htm'),
  cat_area_htm_promo: nullableIntField(0, 10000000, 'cat_area_htm_promo'),
  cat_area_htm_note: z
    .string()
    .trim()
    .max(1000, 'Cat area HTM note must be at most 1000 characters')
    .optional()
    .nullable()
    .or(z.literal('')),
  cat_area_max_guests: nullableIntField(1, 30, 'cat_area_max_guests'),
}).superRefine((data, ctx) => {
  if (
    data.cat_area_htm !== null &&
    data.cat_area_htm !== undefined &&
    data.cat_area_htm_promo !== null &&
    data.cat_area_htm_promo !== undefined &&
    data.cat_area_htm_promo > data.cat_area_htm
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['cat_area_htm_promo'],
      message: 'cat_area_htm_promo cannot be greater than cat_area_htm',
    });
  }
});
