import { z } from 'zod';

const booleanField = z.preprocess((val) => {
  if (typeof val === 'string') {
    if (val.toLowerCase() === 'true') return true;
    if (val.toLowerCase() === 'false') return false;
  }
  return val;
}, z.boolean());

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

const donationAccountSchema = z.object({
  bank_name: z
    .string({ required_error: 'Bank or e-wallet name is required' })
    .trim()
    .min(2, 'Bank or e-wallet name must be at least 2 characters')
    .max(50, 'Bank or e-wallet name must be at most 50 characters'),
  account_number: z
    .string({ required_error: 'Account number is required' })
    .trim()
    .min(4, 'Account number must be at least 4 characters')
    .max(50, 'Account number must be at most 50 characters'),
  account_name: z
    .string({ required_error: 'Account holder name is required' })
    .trim()
    .min(2, 'Account holder name must be at least 2 characters')
    .max(100, 'Account holder name must be at most 100 characters'),
});

const donationAccountsField = z.preprocess((val) => {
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
}, z.array(donationAccountSchema).max(10, 'Maximum 10 donation accounts allowed').optional());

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
  photo_urls: urlArrayField.optional(),
  contact_info: z
    .string()
    .trim()
    .max(150, 'Contact info must be at most 150 characters')
    .optional()
    .nullable(),
  address: z
    .string()
    .trim()
    .max(500, 'Address must be at most 500 characters')
    .optional()
    .nullable()
    .or(z.literal('')),
  google_maps_url: z
    .string()
    .trim()
    .url('Google Maps URL must be a valid URL')
    .max(500, 'Google Maps URL must be at most 500 characters')
    .optional()
    .nullable()
    .or(z.literal('')),
  donation_accounts: donationAccountsField,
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
  photo_urls: urlArrayField.optional(),
  contact_info: z
    .string()
    .trim()
    .max(150, 'Contact info must be at most 150 characters')
    .optional()
    .nullable(),
  address: z
    .string()
    .trim()
    .max(500, 'Address must be at most 500 characters')
    .optional()
    .nullable()
    .or(z.literal('')),
  google_maps_url: z
    .string()
    .trim()
    .url('Google Maps URL must be a valid URL')
    .max(500, 'Google Maps URL must be at most 500 characters')
    .optional()
    .nullable()
    .or(z.literal('')),
  donation_accounts: donationAccountsField,
  is_active: booleanField.optional(),
});

export const shelterIdParamSchema = z.object({
  id: z.string().uuid('Shelter ID must be a valid UUID'),
});
