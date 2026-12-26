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

const nullableVariantLabelField = z.preprocess(
  (val) => {
    if (val === undefined || val === null) return null;
    if (typeof val === 'string') {
      const trimmed = val.trim();
      return trimmed ? trimmed : null;
    }
    return val;
  },
  z.string().max(30, 'Variant label must be at most 30 characters').nullable()
);

const catAreaHtmPromoMenuItemSchema = z.object({
  menu_id: z
    .string({ required_error: 'Menu ID is required' })
    .uuid('Menu ID must be a valid UUID'),
  variant_label: nullableVariantLabelField,
  quantity: z.preprocess(
    (val) => {
      if (typeof val === 'string') {
        const trimmed = val.trim();
        if (!trimmed) return Number.NaN;
        return Number(trimmed);
      }
      return val;
    },
    z
      .number({ invalid_type_error: 'Menu item quantity must be an integer' })
      .int('Menu item quantity must be an integer')
      .min(1, 'Menu item quantity must be at least 1')
      .max(50, 'Menu item quantity must be at most 50')
  ),
});

const catAreaHtmPromoChoiceOptionSchema = z.object({
  menu_id: z
    .string({ required_error: 'Menu ID is required' })
    .uuid('Menu ID must be a valid UUID'),
  variant_label: nullableVariantLabelField,
});

const catAreaHtmPromoChoiceGroupSchema = z
  .object({
    label: z
      .string({ required_error: 'Choice group label is required' })
      .trim()
      .min(2, 'Choice group label must be at least 2 characters')
      .max(80, 'Choice group label must be at most 80 characters'),
    pick_count: z.preprocess(
      (val) => {
        if (val === undefined || val === null || val === '') return 1;
        if (typeof val === 'string') {
          const trimmed = val.trim();
          return trimmed ? Number(trimmed) : 1;
        }
        return val;
      },
      z
        .number({ invalid_type_error: 'pick_count must be an integer' })
        .int('pick_count must be an integer')
        .min(1, 'pick_count must be at least 1')
        .max(20, 'pick_count must be at most 20')
    ),
    options: z
      .array(catAreaHtmPromoChoiceOptionSchema)
      .min(1, 'Each choice group must have at least 1 menu option')
      .max(30, 'Maximum 30 menu options per choice group'),
  })
  .superRefine((group, ctx) => {
    const seen = new Set();
    for (const opt of group.options) {
      const compositeKey = `${opt.menu_id}:${(opt.variant_label || '').toLowerCase()}`;
      if (seen.has(compositeKey)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['options'],
          message: 'Duplicate menu_id and variant_label in the same choice group',
        });
        return;
      }
      seen.add(compositeKey);
    }
  });

const catAreaHtmPromoItemSchema = z
  .object({
    title: z
      .string({ required_error: 'Promo title is required' })
      .trim()
      .min(2, 'Promo title must be at least 2 characters')
      .max(100, 'Promo title must be at most 100 characters'),
    htm_quantity: z.preprocess(
      (val) => {
        if (val === undefined || val === null || val === '') return 1;
        if (typeof val === 'string') {
          const trimmed = val.trim();
          return trimmed ? Number(trimmed) : 1;
        }
        return val;
      },
      z
        .number({ invalid_type_error: 'HTM quantity must be an integer' })
        .int('HTM quantity must be an integer')
        .min(1, 'HTM quantity must be at least 1')
        .max(30, 'HTM quantity must be at most 30')
    ),
    price: z.preprocess(
      (val) => {
        if (val === undefined || val === null || val === '') return null;
        if (typeof val === 'string') {
          const trimmed = val.trim();
          return trimmed ? Number(trimmed) : null;
        }
        return val;
      },
      z
        .number({ invalid_type_error: 'Promo price must be an integer' })
        .int('Promo price must be an integer')
        .min(0, 'Promo price must be at least 0')
        .max(10000000, 'Promo price must be at most 10000000')
        .nullable()
    ),
    note: z.preprocess(
      (val) => {
        if (val === undefined || val === null) return null;
        if (typeof val === 'string') {
          const trimmed = val.trim();
          return trimmed ? trimmed : null;
        }
        return val;
      },
      z.string().max(300, 'Promo note must be at most 300 characters').nullable()
    ),
    items: z.preprocess(
      (val) => (val === undefined || val === null ? [] : val),
      z.array(catAreaHtmPromoMenuItemSchema).max(20, 'Maximum 20 menu items per promo package')
    ),
    choice_groups: z.preprocess(
      (val) => (val === undefined || val === null ? [] : val),
      z.array(catAreaHtmPromoChoiceGroupSchema).max(10, 'Maximum 10 choice groups per promo package')
    ),
  })
  .superRefine((promo, ctx) => {
    const seen = new Set();
    for (const item of promo.items) {
      const compositeKey = `${item.menu_id}:${(item.variant_label || '').toLowerCase()}`;
      if (seen.has(compositeKey)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['items'],
          message: 'Duplicate menu_id and variant_label in the same promo package',
        });
        return;
      }
      seen.add(compositeKey);
    }
  });

const catAreaHtmPromosField = z.preprocess((val) => {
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
}, z.array(catAreaHtmPromoItemSchema).max(20, 'Maximum 20 HTM promo packages allowed').optional());

const catAreaRuleItemSchema = z.object({
  title: z
    .string({ required_error: 'Rule title is required' })
    .trim()
    .min(2, 'Rule title must be at least 2 characters')
    .max(120, 'Rule title must be at most 120 characters'),
  description: z.preprocess(
    (val) => {
      if (val === undefined || val === null) return null;
      if (typeof val === 'string') {
        const trimmed = val.trim();
        return trimmed ? trimmed : null;
      }
      return val;
    },
    z.string().max(500, 'Rule description must be at most 500 characters').nullable()
  ),
});

const catAreaRulesField = z.preprocess((val) => {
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
}, z.array(catAreaRuleItemSchema).max(30, 'Maximum 30 Cat Area rules allowed').optional());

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
  cat_area_htm_promos: catAreaHtmPromosField,
  cat_area_htm_note: z
    .string()
    .trim()
    .max(1000, 'Cat area HTM note must be at most 1000 characters')
    .optional()
    .nullable()
    .or(z.literal('')),
  cat_area_max_guests: nullableIntField(1, 30, 'cat_area_max_guests'),
  cat_area_rules: catAreaRulesField,
});
