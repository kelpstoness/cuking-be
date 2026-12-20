import { z } from 'zod';

export const CAT_AGE_CATEGORIES = ['Kitten', 'Remaja', 'Dewasa'];
export const CAT_GENDERS = ['Jantan', 'Betina'];
export const CAT_STATUSES = ['Tersedia', 'Dalam proses', 'Diadopsi', 'Tidak Tersedia'];
export const CAT_YES_NO = ['Ya', 'Tidak'];
export const CAT_REQ_EXPERIENCE = ['Pemula', 'Berpengalaman'];
export const CAT_ENERGY_LEVELS = ['Rendah', 'Tinggi'];
export const CAT_HOUSING_OPTIONS = ['Rumah tapak', 'Apartemen'];
export const CAT_CARE_AREA_OPTIONS = ['Indoor', 'Semi-Outdoor', 'Outdoor'];

const currentYear = new Date().getFullYear();

const nullableStringField = (schema) =>
  z.preprocess((val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    if (typeof val === 'string' && val.trim() === '') return null;
    return typeof val === 'string' ? val.trim() : val;
  }, schema.nullable().optional());

const booleanField = z.preprocess((val) => {
  if (typeof val === 'string') {
    if (val.toLowerCase() === 'true') return true;
    if (val.toLowerCase() === 'false') return false;
  }
  return val;
}, z.boolean());

const intField = (min, max, label) =>
  z.preprocess(
    (val) => {
      if (typeof val === 'string' && val.trim() !== '') {
        return Number(val.trim());
      }
      return val;
    },
    z
      .number({ invalid_type_error: `${label} must be an integer` })
      .int(`${label} must be an integer`)
      .min(min, `${label} must be at least ${min}`)
      .max(max, `${label} must be at most ${max}`)
  );

const numberField = (min, max, label) =>
  z.preprocess(
    (val) => {
      if (typeof val === 'string' && val.trim() !== '') {
        return Number(val.trim().replace(',', '.'));
      }
      return val;
    },
    z
      .number({ invalid_type_error: `${label} must be a number` })
      .gt(min, `${label} must be greater than ${min}`)
      .max(max, `${label} must be at most ${max}`)
  );

const nullableNumberField = (min, max, label) =>
  z.preprocess(
    (val) => {
      if (val === undefined) return undefined;
      if (val === null || val === '') return null;
      if (typeof val === 'string') {
        const trimmed = val.trim();
        if (!trimmed) return null;
        return Number(trimmed.replace(',', '.'));
      }
      return val;
    },
    z
      .number({ invalid_type_error: `${label} must be a number` })
      .gt(min, `${label} must be greater than ${min}`)
      .max(max, `${label} must be at most ${max}`)
      .nullable()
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
}, z.array(z.string().url('Each photo URL must be a valid URL')));

const multiLabelField = (allowedOptions, label) =>
  z.preprocess(
    (val) => {
      if (val === undefined || val === null || val === '') return val;
      if (Array.isArray(val)) {
        return val.map((item) => String(item).trim()).filter(Boolean);
      }
      if (typeof val === 'string') {
        const trimmed = val.trim();
        if (trimmed.startsWith('[')) {
          try {
            const parsed = JSON.parse(trimmed);
            if (Array.isArray(parsed)) {
              return parsed.map((item) => String(item).trim()).filter(Boolean);
            }
          } catch {
            // fall through to delimiter split
          }
        }
        return trimmed
          .split(/[;,]/)
          .map((item) => item.trim())
          .filter(Boolean);
      }
      return val;
    },
    z
      .array(z.enum(allowedOptions), {
        invalid_type_error: `${label} must be a list of: ${allowedOptions.join(', ')}`,
      })
      .min(1, `${label} must contain at least 1 valid value (${allowedOptions.join(', ')})`)
      .transform((arr) => [...new Set(arr)].join('; '))
  );

const dateField = z.preprocess(
  (val) => {
    if (val === '' || val === undefined || val === null) return null;
    return typeof val === 'string' ? val.trim() : val;
  },
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'deceased_date must use YYYY-MM-DD format')
    .refine((str) => {
      const parsed = new Date(`${str}T00:00:00Z`);
      return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(str);
    }, 'deceased_date is not a valid calendar date')
    .nullable()
);

const catCodeField = z.preprocess(
  (val) => {
    if (val === '' || val === undefined || val === null) return undefined;
    return typeof val === 'string' ? val.trim().toUpperCase() : val;
  },
  z.string().regex(/^BK\d{3,8}$/i, 'cat_code must follow format BK001 (BK + 3-8 digits)').optional()
);

const validateDeceasedYear = (data, ctx) => {
  if (data.deceased_date && data.birth_year !== undefined) {
    const deceasedYear = Number(data.deceased_date.slice(0, 4));
    if (deceasedYear < Number(data.birth_year)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['deceased_date'],
        message: 'YEAR(deceased_date) cannot be earlier than birth_year',
      });
    }
  }
};

export const createCatSchema = z
  .object({
    cat_code: catCodeField,
    shelter_id: nullableStringField(z.string().uuid('shelter_id must be a valid UUID')),
    name: z
      .string({ required_error: 'Cat name is required' })
      .trim()
      .min(1, 'Cat name is required')
      .max(50, 'Cat name must be at most 50 characters'),
    photo_url: nullableStringField(z.string().url('photo_url must be a valid URL')),
    photo_urls: urlArrayField.optional(),
    birth_year: intField(2000, currentYear + 1, 'birth_year'),
    age_category: z.enum(CAT_AGE_CATEGORIES).optional(),
    gender: z.enum(CAT_GENDERS, { required_error: 'gender must be Jantan or Betina' }),
    weight_kg: nullableNumberField(0, 30, 'weight_kg').default(null),
    scratching_score: intField(0, 5, 'scratching_score').optional().default(0),
    story: z
      .string({ required_error: 'story is required' })
      .trim()
      .min(10, 'story must be at least 10 characters'),
    care_needs: z
      .string({ required_error: 'care_needs is required' })
      .trim()
      .min(3, 'care_needs must be at least 3 characters'),
    status: z.enum(CAT_STATUSES).optional().default('Tersedia'),
    req_housing: multiLabelField(CAT_HOUSING_OPTIONS, 'req_housing')
      .optional()
      .default('Rumah tapak; Apartemen'),
    req_care_area: multiLabelField(CAT_CARE_AREA_OPTIONS, 'req_care_area')
      .optional()
      .default('Indoor'),
    compatible_with_cats: z.enum(CAT_YES_NO).optional().default('Ya'),
    requires_cat_companion: z.enum(CAT_YES_NO).optional().default('Tidak'),
    compatible_with_kids: z.enum(CAT_YES_NO).optional().default('Ya'),
    biting_score: intField(0, 5, 'biting_score').optional().default(0),
    req_experience: z.enum(CAT_REQ_EXPERIENCE).optional().default('Pemula'),
    friendliness_score: intField(1, 5, 'friendliness_score').optional().default(3),
    energy_level: z.enum(CAT_ENERGY_LEVELS).optional().default('Tinggi'),
    needs_regular_play: z.enum(CAT_YES_NO).optional().default('Ya'),
    deceased_date: dateField.optional(),
    is_in_cafe: z.enum(CAT_YES_NO).optional().default('Ya'),
    is_simulated: booleanField.optional().default(false),
  })
  .superRefine(validateDeceasedYear);

export const updateCatSchema = z
  .object({
    cat_code: catCodeField,
    shelter_id: nullableStringField(z.string().uuid('shelter_id must be a valid UUID')),
    name: z
      .string()
      .trim()
      .min(1, 'Cat name cannot be empty')
      .max(50, 'Cat name must be at most 50 characters')
      .optional(),
    photo_url: nullableStringField(z.string().url('photo_url must be a valid URL')),
    photo_urls: urlArrayField.optional(),
    birth_year: intField(2000, currentYear + 1, 'birth_year').optional(),
    age_category: z.enum(CAT_AGE_CATEGORIES).optional(),
    gender: z.enum(CAT_GENDERS).optional(),
    weight_kg: nullableNumberField(0, 30, 'weight_kg'),
    scratching_score: intField(0, 5, 'scratching_score').optional(),
    story: z.string().trim().min(10, 'story must be at least 10 characters').optional(),
    care_needs: z.string().trim().min(3, 'care_needs must be at least 3 characters').optional(),
    status: z.enum(CAT_STATUSES).optional(),
    req_housing: multiLabelField(CAT_HOUSING_OPTIONS, 'req_housing').optional(),
    req_care_area: multiLabelField(CAT_CARE_AREA_OPTIONS, 'req_care_area').optional(),
    compatible_with_cats: z.enum(CAT_YES_NO).optional(),
    requires_cat_companion: z.enum(CAT_YES_NO).optional(),
    compatible_with_kids: z.enum(CAT_YES_NO).optional(),
    biting_score: intField(0, 5, 'biting_score').optional(),
    req_experience: z.enum(CAT_REQ_EXPERIENCE).optional(),
    friendliness_score: intField(1, 5, 'friendliness_score').optional(),
    energy_level: z.enum(CAT_ENERGY_LEVELS).optional(),
    needs_regular_play: z.enum(CAT_YES_NO).optional(),
    deceased_date: dateField.optional(),
    is_in_cafe: z.enum(CAT_YES_NO).optional(),
    is_simulated: booleanField.optional(),
  })
  .superRefine(validateDeceasedYear);

export const updateCatStatusSchema = z.object({
  status: z.enum(CAT_STATUSES, { required_error: 'status is required' }),
  is_in_cafe: z.enum(CAT_YES_NO).optional(),
  deceased_date: dateField.optional(),
});

export const catIdParamSchema = z.object({
  id: z.string().uuid('Cat ID must be a valid UUID'),
});

export const catIdOrCodeParamSchema = z.object({
  idOrCode: z
    .string()
    .trim()
    .min(1, 'Cat ID or cat_code is required')
    .max(64, 'Cat ID or cat_code is too long'),
});
