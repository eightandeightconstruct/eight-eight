import { z } from 'zod';
import { PERMISSION_KEYS } from '@/lib/permissions/catalog';

export const loginSchema = z.object({
  email: z.email({ error: 'Enter a valid work email address.' }),
  password: z.string().min(6, { error: 'Enter your password.' }),
});

export type LoginValues = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({
  email: z.email({ error: 'Enter the email address for your account.' }),
});

export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, { error: 'Password must be at least 8 characters.' })
      .max(128),
    confirmPassword: z.string().min(8, { error: 'Confirm your new password.' }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    error: 'Passwords do not match.',
  });

export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;

export const togglePermissionSchema = z.object({
  targetUserId: z.uuid({ error: 'Invalid target user identifier.' }),
  permissionKey: z.enum(PERMISSION_KEYS),
  granted: z.boolean(),
  reason: z.string().trim().max(300).optional(),
});

export function sanitizePortalRedirect(raw: string | null | undefined): string {
  if (!raw) return '/portal/dashboard';
  if (!raw.startsWith('/portal/')) return '/portal/dashboard';
  if (raw.startsWith('//') || raw.includes('\\')) return '/portal/dashboard';
  if (raw.startsWith('/portal/login')) return '/portal/dashboard';
  return raw;
}