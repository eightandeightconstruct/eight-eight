import { z } from 'zod';

export const ASSIGNMENT_EVIDENCE_BUCKET = 'assignment-evidence';

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
] as const;

export const ALLOWED_VIDEO_MIME_TYPES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
] as const;

export const ALLOWED_EVIDENCE_MIME_TYPES = [
  ...ALLOWED_IMAGE_MIME_TYPES,
  ...ALLOWED_VIDEO_MIME_TYPES,
] as const;

export type AllowedEvidenceMimeType = (typeof ALLOWED_EVIDENCE_MIME_TYPES)[number];

export const EVIDENCE_LIMITS = {
  maxImageBytes: 10 * 1024 * 1024, // 10 MB
  maxVideoBytes: 50 * 1024 * 1024, // 50 MB
  maxFilesPerAssignment: 20,
} as const;

const MIME_TO_EXT: Record<AllowedEvidenceMimeType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};

const EXT_TO_MIME: Record<string, AllowedEvidenceMimeType> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
};

export function resolveEvidenceMimeType(
  fileName: string,
  rawMime?: string
): AllowedEvidenceMimeType | null {
  const normalized = (rawMime ?? '').trim().toLowerCase();
  if ((ALLOWED_EVIDENCE_MIME_TYPES as readonly string[]).includes(normalized)) {
    return normalized as AllowedEvidenceMimeType;
  }
  const dot = fileName.lastIndexOf('.');
  if (dot >= 0) {
    const ext = fileName.slice(dot + 1).toLowerCase();
    return EXT_TO_MIME[ext] ?? null;
  }
  return null;
}

export function resolveEvidenceMediaType(
  mimeType: AllowedEvidenceMimeType
): 'image' | 'video' {
  return mimeType.startsWith('video/') ? 'video' : 'image';
}

export function resolveEvidenceExtension(
  mimeType: AllowedEvidenceMimeType
): string {
  return MIME_TO_EXT[mimeType];
}

const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Enter a valid date (YYYY-MM-DD).' });

const optionalTimeSchema = z
  .string()
  .trim()
  .refine((v) => v === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(v), {
    error: 'Use 24-hour time format (HH:MM).',
  })
  .optional();

const optionalUuidSchema = z
  .string()
  .trim()
  .refine(
    (v) =>
      v === '' ||
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v),
    { error: 'Invalid identifier selected.' }
  )
  .optional();

export const assignmentTargetInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, { error: 'Checklist target must be at least 2 characters.' })
    .max(180, { error: 'Checklist target must be 180 characters or fewer.' }),
  unit: z.string().trim().max(40).optional(),
  targetValue: z
    .number()
    .finite()
    .min(0, { error: 'Target value cannot be negative.' })
    .max(10000000)
    .nullable()
    .optional(),
});

export const createAssignmentSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, { error: 'Assignment title must be at least 3 characters.' })
    .max(160, { error: 'Title must be 160 characters or fewer.' }),
  description: z.string().trim().max(3000).optional(),
  siteLocation: z
    .string()
    .trim()
    .min(2, { error: 'Enter the site name or location.' })
    .max(160, { error: 'Site location must be 160 characters or fewer.' }),
  projectId: optionalUuidSchema,
  departmentId: optionalUuidSchema,
  assignedTo: z.uuid({ error: 'Select an active Site Supervisor.' }),
  targetDate: isoDateSchema,
  dueTime: optionalTimeSchema,
  priority: z.enum(['low', 'normal', 'high', 'urgent']),
  dailyTargetSummary: z.string().trim().max(600).optional(),
  targetMetricLabel: z.string().trim().max(80).optional(),
  targetQuantity: z
    .number()
    .finite()
    .min(0, { error: 'Target quantity cannot be negative.' })
    .max(10000000)
    .nullable()
    .optional(),
  requireEvidence: z.boolean().optional(),
  targets: z.array(assignmentTargetInputSchema).max(20).optional(),
});

export const updateAssignmentProgressSchema = z.object({
  assignmentId: z.uuid({ error: 'Invalid assignment identifier.' }),
  status: z.enum(['assigned', 'in_progress', 'submitted_for_review']),
  completedQuantity: z
    .number()
    .finite()
    .min(0, { error: 'Completed quantity cannot be negative.' })
    .max(10000000),
  supervisorNote: z.string().trim().max(2000).optional(),
});

export const reviewAssignmentSchema = z.object({
  assignmentId: z.uuid({ error: 'Invalid assignment identifier.' }),
  decision: z.enum(['admin_verified', 'completed', 'returned', 'cancelled', 'in_progress']),
  reviewNote: z.string().trim().max(2000).optional(),
});

export const toggleRequireEvidenceSchema = z.object({
  assignmentId: z.uuid({ error: 'Invalid assignment identifier.' }),
  requireEvidence: z.boolean(),
});

export const deleteAssignmentSchema = z.object({
  assignmentId: z.uuid({ error: 'Invalid assignment identifier.' }),
});

export const addTargetItemSchema = z.object({
  assignmentId: z.uuid({ error: 'Invalid assignment identifier.' }),
  title: assignmentTargetInputSchema.shape.title,
  unit: assignmentTargetInputSchema.shape.unit,
  targetValue: assignmentTargetInputSchema.shape.targetValue,
});

export const updateTargetItemSchema = z.object({
  targetId: z.uuid({ error: 'Invalid target identifier.' }),
  assignmentId: z.uuid({ error: 'Invalid assignment identifier.' }),
  isCompleted: z.boolean(),
  actualValue: z
    .number()
    .finite()
    .min(0, { error: 'Actual value cannot be negative.' })
    .max(10000000),
});

export const deleteTargetItemSchema = z.object({
  targetId: z.uuid({ error: 'Invalid target identifier.' }),
  assignmentId: z.uuid({ error: 'Invalid assignment identifier.' }),
});

export const prepareEvidenceUploadSchema = z.object({
  assignmentId: z.uuid({ error: 'Invalid assignment identifier.' }),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.enum(ALLOWED_EVIDENCE_MIME_TYPES, {
    error: 'Only JPG, PNG, WEBP, HEIC photos and MP4, WEBM, MOV videos are allowed.',
  }),
  fileSizeBytes: z
    .number()
    .int()
    .positive({ error: 'File appears to be empty.' })
    .max(EVIDENCE_LIMITS.maxVideoBytes, { error: 'File exceeds the 50 MB limit.' }),
});

export const registerEvidenceSchema = z.object({
  assignmentId: z.uuid({ error: 'Invalid assignment identifier.' }),
  storagePath: z.string().trim().min(10).max(500),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.enum(ALLOWED_EVIDENCE_MIME_TYPES),
  fileSizeBytes: z.number().int().positive().max(EVIDENCE_LIMITS.maxVideoBytes),
  caption: z.string().trim().max(300).optional(),
});

export const deleteEvidenceSchema = z.object({
  evidenceId: z.uuid({ error: 'Invalid evidence identifier.' }),
  assignmentId: z.uuid({ error: 'Invalid assignment identifier.' }),
});