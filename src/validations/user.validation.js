import { z } from 'zod';

export const createUserSchema = z.object({
  name: z.string({ required_error: 'Name is required' }).min(2, 'Name must be at least 2 characters'),
  email: z.string({ required_error: 'Email is required' }).email('Invalid email address'),
  bio: z.string().optional(),
});

export const updateUserSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').optional(),
  email: z.string().email('Invalid email address').optional(),
  bio: z.string().optional(),
});

export const userIdParamSchema = z.object({
  id: z.string().regex(/^\d+$/, 'ID must be an integer').transform(Number),
});

