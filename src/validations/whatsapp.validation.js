import { z } from 'zod';

export const sendWaTestSchema = z.object({
  to: z.string().trim().max(30).optional().or(z.literal('')),
  message: z.string().trim().min(1, 'Message cannot be empty').max(1000).optional(),
});
