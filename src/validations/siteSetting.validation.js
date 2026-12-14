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
});
