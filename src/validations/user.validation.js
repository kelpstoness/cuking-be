import { z } from 'zod';

export const createUserSchema = z.object({
  full_name: z
    .string({ required_error: 'Full name is required' })
    .min(2, 'Full name must be at least 2 characters')
    .max(150),
  email: z
    .string({ required_error: 'Email is required' })
    .trim()
    .toLowerCase()
    .email('Invalid email address')
    .max(150),
  password: z
    .string({ required_error: 'Password is required' })
    .min(6, 'Password must be at least 6 characters'),
  role: z.enum(['user', 'admin']).optional().default('user'),
  whatsapp_number: z.string().max(30).optional(),
  city_or_address: z.string().optional(),
  avatar_url: z.string().url().optional().or(z.literal('')),
});

export const updateUserSchema = z.object({
  full_name: z.string().min(2).max(150).optional(),
  email: z.string().trim().toLowerCase().email('Invalid email address').max(150).optional(),
  role: z.enum(['user', 'admin']).optional(),
  whatsapp_number: z.string().max(30).optional(),
  city_or_address: z.string().optional(),
  avatar_url: z.string().url().optional().or(z.literal('')),
});

export const updateProfileSchema = z.object({
  full_name: z.string().min(2).max(150).optional(),
  whatsapp_number: z.string().max(30).optional(),
  city_or_address: z.string().optional(),
  avatar_url: z.string().url('Avatar URL must be a valid URL').optional().or(z.literal('')),
});

export const userIdParamSchema = z.object({
  id: z.string().uuid('User ID must be a valid UUID'),
});
