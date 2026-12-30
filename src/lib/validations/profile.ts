import { z } from 'zod';

export const updateOwnProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, { error: 'Full name must be at least 2 characters.' })
    .max(120, { error: 'Full name must be 120 characters or fewer.' }),
  phone: z
    .string()
    .trim()
    .max(40, { error: 'Phone number must be 40 characters or fewer.' })
    .optional(),
});