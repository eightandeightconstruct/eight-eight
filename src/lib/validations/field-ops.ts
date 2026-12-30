import { z } from 'zod';

export const ALLOWED_SITE_PHOTO_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const MAX_SITE_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB

const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Enter a valid date (YYYY-MM-DD).' });

export const checkInSchema = z.object({
  workDate: isoDateSchema,
  siteLocation: z
    .string()
    .trim()
    .min(2, { error: 'Enter the site name or location.' })
    .max(160, { error: 'Site location must be 160 characters or fewer.' }),
  notes: z
    .string()
    .trim()
    .max(500, { error: 'Notes must be 500 characters or fewer.' })
    .optional(),
});

export const checkOutSchema = z.object({
  checkInId: z.uuid({ error: 'Invalid check-in identifier.' }),
  notes: z
    .string()
    .trim()
    .max(500, { error: 'Notes must be 500 characters or fewer.' })
    .optional(),
});

export const saveFieldReportSchema = z.object({
  reportId: z.uuid({ error: 'Invalid report identifier.' }).optional(),
  reportDate: isoDateSchema,
  siteLocation: z
    .string()
    .trim()
    .min(2, { error: 'Enter the site name or location.' })
    .max(160, { error: 'Site location must be 160 characters or fewer.' }),
  workCompleted: z
    .string()
    .trim()
    .min(10, { error: 'Describe completed work (at least 10 characters).' })
    .max(4000, { error: 'Work summary must be 4,000 characters or fewer.' }),
  workforceCount: z
    .number()
    .int({ error: 'Workforce count must be a whole number.' })
    .min(0, { error: 'Workforce count cannot be negative.' })
    .max(5000, { error: 'Workforce count must be 5,000 or fewer.' }),
  weatherCondition: z
    .string()
    .trim()
    .max(60, { error: 'Weather condition is too long.' })
    .optional(),
  materialsUsed: z
    .string()
    .trim()
    .max(2000, { error: 'Materials note must be 2,000 characters or fewer.' })
    .optional(),
  issuesOrBlockers: z
    .string()
    .trim()
    .max(2000, { error: 'Issues note must be 2,000 characters or fewer.' })
    .optional(),
  safetyIncident: z.boolean(),
  safetyNotes: z
    .string()
    .trim()
    .max(1500, { error: 'Safety notes must be 1,500 characters or fewer.' })
    .optional(),
  intent: z.enum(['draft', 'submit']),
});

export const submitFieldReportSchema = z.object({
  reportId: z.uuid({ error: 'Invalid report identifier.' }),
});

export const deleteDraftReportSchema = z.object({
  reportId: z.uuid({ error: 'Invalid report identifier.' }),
});

export const createPhotoUploadSchema = z.object({
  reportId: z.uuid({ error: 'Invalid report identifier.' }),
  filename: z
    .string()
    .trim()
    .min(1, { error: 'Filename is required.' })
    .max(200, { error: 'Filename is too long.' }),
  mimeType: z.enum(ALLOWED_SITE_PHOTO_TYPES, {
    error: 'Only JPEG, PNG, and WebP images are supported.',
  }),
  sizeBytes: z
    .number()
    .int()
    .min(1, { error: 'File appears to be empty.' })
    .max(MAX_SITE_PHOTO_BYTES, { error: 'Each photo must be 5 MB or smaller.' }),
});

export const attachPhotoSchema = z.object({
  reportId: z.uuid({ error: 'Invalid report identifier.' }),
  storagePath: z.string().trim().min(5).max(400),
  originalFilename: z.string().trim().min(1).max(200),
  mimeType: z.enum(ALLOWED_SITE_PHOTO_TYPES),
  sizeBytes: z.number().int().min(1).max(MAX_SITE_PHOTO_BYTES),
  caption: z.string().trim().max(240).optional(),
});

export const deletePhotoSchema = z.object({
  photoId: z.uuid({ error: 'Invalid photo identifier.' }),
});