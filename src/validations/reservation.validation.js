import { z } from 'zod';

export const RESERVATION_STATUSES = [
  'Menunggu Konfirmasi',
  'Dikonfirmasi',
  'Selesai',
  'Dibatalkan',
  'Tidak Hadir',
];

const intGuestCount = z.preprocess((val) => {
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return val;
}, z.number({ required_error: 'Guest count is required' }).int('Guest count must be an integer').min(1, 'Guest count must be at least 1').max(30, 'Guest count cannot exceed 30'));

export const createReservationSchema = z.object({
  customer_name: z
    .string({ required_error: 'Customer name is required' })
    .trim()
    .min(2, 'Customer name must be at least 2 characters')
    .max(100, 'Customer name must be at most 100 characters'),
  whatsapp_number: z
    .string({ required_error: 'WhatsApp number is required' })
    .trim()
    .min(8, 'WhatsApp number must be at least 8 characters')
    .max(30, 'WhatsApp number must be at most 30 characters'),
  customer_email: z
    .string()
    .trim()
    .email('Customer email must be a valid email address')
    .max(150)
    .optional()
    .nullable()
    .or(z.literal('')),
  reservation_date: z
    .string({ required_error: 'Reservation date is required' })
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Reservation date must be in YYYY-MM-DD format'),
  reservation_time: z
    .string({ required_error: 'Reservation time is required' })
    .trim()
    .min(3, 'Reservation time is required')
    .max(30, 'Reservation time must be at most 30 characters'),
  guest_count: intGuestCount.optional().default(2),
  table_area: z
    .string()
    .trim()
    .max(50, 'Table area must be at most 50 characters')
    .optional()
    .nullable(),
  special_requests: z.string().trim().max(500).optional().nullable(),
});

export const updateReservationSchema = z.object({
  status: z.enum(RESERVATION_STATUSES).optional(),
  table_number: z.string().trim().max(20).optional().nullable(),
  table_area: z.string().trim().max(50).optional().nullable(),
  reservation_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Reservation date must be in YYYY-MM-DD format')
    .optional(),
  reservation_time: z.string().trim().min(3).max(30).optional(),
  guest_count: intGuestCount.optional(),
  admin_notes: z.string().trim().max(1000).optional().nullable(),
});

export const reservationIdParamSchema = z.object({
  id: z.string().uuid('Reservation ID must be a valid UUID'),
});

export const reservationCodeParamSchema = z.object({
  code: z.string().trim().min(3, 'Reservation code is required').max(20),
});
