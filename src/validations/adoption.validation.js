import { z } from 'zod';

export const HOUSING_TYPES = ['Rumah tapak', 'Apartemen', 'Kontrakan', 'Kost'];
export const CARE_LOCATIONS = ['Indoor', 'Semi-Outdoor', 'Outdoor'];
export const EXISTING_CAT_COUNTS = ['0', '1-2', '3-5', '>5'];
export const DAILY_ALONE_HOURS = ['0-4', '5-8', '>8'];
export const PREF_GENDERS = ['Jantan', 'Betina', 'Tidak Ada'];
export const PREF_AGES = ['Kitten', 'Remaja', 'Dewasa', 'Tidak Ada'];

export const FINANCIAL_OPTIONS = ['Ya', 'Tidak'];
export const STERILIZED_OPTIONS = ['Sudah', 'Belum', 'Tidak punya'];

export const SAFE_OCCUPATIONS = [
  'Karyawan Swasta',
  'Pegawai Negeri Sipil (PNS / ASN)',
  'TNI / Polri',
  'Karyawan BUMN / BUMD',
  'Wiraswasta / Pengusaha / Pemilik Usaha',
  'Profesional (Dokter, Pengacara, Akuntan, Konsultan, dll.)',
  'Pensiunan',
];

export const YELLOW_OCCUPATIONS = [
  'Pelajar / Mahasiswa',
  'Pekerja Lepas (Freelancer)',
  'Ibu Rumah Tangga (IRT)',
];

export const RED_OCCUPATION = 'Belum / Tidak Bekerja';

export const STANDARD_ADOPTION_REASONS = ['Teman keluarga', 'Suka kucing', 'Menambah koleksi'];
export const READINESS_LEVELS = ['Sangat siap', 'Jangka dekat', 'Masih jauh', 'Tidak Siap'];

export const TICKET_STATUSES = [
  'Menunggu Konfirmasi WA',
  'Jadwal Wawancara Disepakati',
  'Wawancara Selesai',
  'Disetujui (Diadopsi)',
  'Ditolak',
  'Dibatalkan',
  'Dikembalikan',
];

export const RISK_LEVELS = ['Aman', 'Perlu Konfirmasi', 'Red Flag'];

const binaryFlagField = (label) =>
  z.preprocess((val) => {
    if (val === true || val === 'true' || val === '1' || val === 'Ya') return 1;
    if (val === false || val === 'false' || val === '0' || val === 'Tidak') return 0;
    return val;
  }, z.number({ invalid_type_error: `${label} must be 0 or 1` }).int().min(0).max(1));

const prefEnergyField = z.preprocess((val) => {
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed === '1' || trimmed.toLowerCase() === 'rendah' || trimmed.toLowerCase() === 'tenang') {
      return 1;
    }
    if (trimmed === '2' || trimmed.toLowerCase() === 'tinggi' || trimmed.toLowerCase() === 'aktif') {
      return 2;
    }
  }
  return val;
}, z.number({ invalid_type_error: 'pref_energy must be 1 (Tenang) or 2 (Aktif)' }).int().min(1).max(2));

const prefFriendlyField = z.preprocess((val) => {
  if (typeof val === 'string' && val.trim() !== '') return Number(val.trim());
  return val;
}, z.number({ invalid_type_error: 'pref_friendly must be an integer 1 - 5' }).int().min(1).max(5));

const careLocationField = z.preprocess(
  (val) => {
    if (Array.isArray(val)) {
      return val.map((v) => String(v).trim()).filter(Boolean);
    }
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed.startsWith('[')) {
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) return parsed.map((v) => String(v).trim()).filter(Boolean);
        } catch {
          // fall back to delimiter split
        }
      }
      return trimmed
        .split(/[;,]/)
        .map((v) => v.trim())
        .filter(Boolean);
    }
    return val;
  },
  z
    .array(z.enum(CARE_LOCATIONS), {
      required_error: 'care_location is required',
      invalid_type_error: `care_location must contain values from: ${CARE_LOCATIONS.join(', ')}`,
    })
    .min(1, 'Select at least 1 care_location (Indoor, Semi-Outdoor, Outdoor)')
    .transform((arr) => [...new Set(arr)].join('; '))
);

const optionalTrimmedString = (max, label) =>
  z.preprocess(
    (val) => {
      if (val === undefined || val === null) return undefined;
      if (typeof val === 'string') {
        const trimmed = val.trim();
        return trimmed === '' ? undefined : trimmed;
      }
      return val;
    },
    z.string().max(max, `${label} must be at most ${max} characters`).optional()
  );

const nullableDateNotPastField = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === '' || val === null) return null;
    return typeof val === 'string' ? val.trim() : val;
  },
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'proposed_interview_date must use YYYY-MM-DD format')
    .refine((str) => {
      const parsed = new Date(`${str}T00:00:00Z`);
      return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(str);
    }, 'proposed_interview_date is not a valid calendar date')
    .refine((str) => {
      const todayStr = new Date().toISOString().slice(0, 10);
      return str >= todayStr;
    }, 'proposed_interview_date cannot be in the past')
    .nullable()
    .optional()
);

const nullableDateField = z.preprocess(
  (val) => {
    if (val === '' || val === undefined || val === null) return null;
    return typeof val === 'string' ? val.trim() : val;
  },
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format')
    .refine((str) => {
      const parsed = new Date(`${str}T00:00:00Z`);
      return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(str);
    }, 'Invalid calendar date')
    .nullable()
);

export const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const TIME_HHMMSS_REGEX = /^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/;

const normalizeTimeInput = (val) => {
  if (typeof val !== 'string') return val;
  const trimmed = val.trim();
  if (TIME_HHMMSS_REGEX.test(trimmed)) return trimmed.slice(0, 5);
  return trimmed;
};

export const requiredTimeField = (label) =>
  z.preprocess(
    normalizeTimeInput,
    z
      .string({
        required_error: `${label} is required (HH:mm format, e.g. 13:00)`,
        invalid_type_error: `${label} must be a time string in HH:mm format`,
      })
      .regex(TIME_HHMM_REGEX, `${label} must use 24-hour HH:mm format (e.g. 13:00)`)
  );

const nullableTimeField = (label) =>
  z.preprocess(
    (val) => {
      if (val === undefined) return undefined;
      if (val === '' || val === null) return null;
      return normalizeTimeInput(val);
    },
    z
      .string({ invalid_type_error: `${label} must be a time string in HH:mm format` })
      .regex(TIME_HHMM_REGEX, `${label} must use 24-hour HH:mm format (e.g. 14:00)`)
      .nullable()
      .optional()
  );

export const createPreferenceSchema = z.object({
  housing_type: z.enum(HOUSING_TYPES, { required_error: 'housing_type is required' }),
  care_location: careLocationField,
  existing_cat_count: z.enum(EXISTING_CAT_COUNTS, {
    required_error: 'existing_cat_count is required',
  }),
  has_children: binaryFlagField('has_children'),
  cat_experience: binaryFlagField('cat_experience'),
  daily_alone_hours: z.enum(DAILY_ALONE_HOURS, {
    required_error: 'daily_alone_hours is required',
  }),
  pref_friendly: prefFriendlyField,
  pref_energy: prefEnergyField,
  pref_gender: z.enum(PREF_GENDERS).optional().default('Tidak Ada'),
  pref_age: z.enum(PREF_AGES).optional().default('Tidak Ada'),
});

const optionalUuidField = (label) =>
  z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : typeof v === 'string' ? v.trim() : v),
    z.string().uuid(`${label} must be a valid UUID`).optional()
  );

export const createTicketSchema = z
  .object({
    cat_id: optionalUuidField('cat_id'),
    recommendation_id: optionalUuidField('recommendation_id'),
    applicant_name: optionalTrimmedString(100, 'applicant_name'),
    whatsapp_number: optionalTrimmedString(30, 'whatsapp_number'),
    city_or_address: optionalTrimmedString(500, 'city_or_address'),
    financial_readiness: z.enum(FINANCIAL_OPTIONS, {
      required_error: 'financial_readiness is required (Ya | Tidak)',
    }),
    existing_cats_sterilized: z.enum(STERILIZED_OPTIONS, {
      required_error: 'existing_cats_sterilized is required (Sudah | Belum | Tidak punya)',
    }),
    occupation: z
      .string({ required_error: 'occupation is required' })
      .trim()
      .min(2, 'occupation must be at least 2 characters')
      .max(100, 'occupation must be at most 100 characters'),
    adoption_reason: z
      .string({ required_error: 'adoption_reason is required' })
      .trim()
      .min(3, 'adoption_reason must be at least 3 characters')
      .max(500, 'adoption_reason must be at most 500 characters'),
    readiness_level: z.enum(READINESS_LEVELS, {
      required_error: 'readiness_level is required',
    }),
    is_commitment_agreed: z.literal(true, {
      errorMap: () => ({ message: 'Commitment agreement must be accepted (true)' }),
    }),
    proposed_interview_date: nullableDateNotPastField,
    proposed_interview_time: nullableTimeField('proposed_interview_time'),
  })
  .refine((data) => Boolean(data.cat_id || data.recommendation_id), {
    message: 'Either cat_id or recommendation_id is required',
    path: ['cat_id'],
  });

export const adminUpdateTicketSchema = z.object({
  status: z.enum(TICKET_STATUSES).optional(),
  scheduled_interview_date: nullableDateField.optional(),
  scheduled_interview_time: nullableTimeField('scheduled_interview_time'),
  admin_notes: z
    .preprocess((v) => (v === '' ? null : typeof v === 'string' ? v.trim() : v), z.string().max(2000).nullable())
    .optional(),
  return_reason: z
    .preprocess((v) => (v === '' ? null : typeof v === 'string' ? v.trim() : v), z.string().max(1000).nullable())
    .optional(),
});

export const ticketIdParamSchema = z.object({
  id: z.string().uuid('Ticket ID must be a valid UUID'),
});
