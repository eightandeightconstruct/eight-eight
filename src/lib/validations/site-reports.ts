import { z } from 'zod';

export const SITE_REPORT_EVIDENCE_BUCKET = 'site-report-evidence';

export const REPORT_EVIDENCE_LIMITS = {
  maxImageBytes: 10 * 1024 * 1024,
  maxVideoBytes: 50 * 1024 * 1024,
  maxFilesPerReport: 20,
} as const;

const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

const VIDEO_EXTENSIONS: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};

const EXTENSION_TO_MIME: Record<string, string> = {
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

export const ALLOWED_REPORT_MIME_TYPES = [
  ...Object.keys(IMAGE_EXTENSIONS),
  ...Object.keys(VIDEO_EXTENSIONS),
] as const;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const optionalShortText = (max: number) => z.string().trim().max(max).optional();
const optionalUuid = z
  .string()
  .trim()
  .optional()
  .refine((v) => !v || UUID_REGEX.test(v), 'Invalid identifier.');

export function inferReportMimeType(fileName: string, reportedType: string): string {
  const normalized = reportedType.trim().toLowerCase();
  if ((ALLOWED_REPORT_MIME_TYPES as readonly string[]).includes(normalized)) {
    return normalized;
  }
  const dot = fileName.lastIndexOf('.');
  if (dot >= 0) {
    const ext = fileName.slice(dot + 1).toLowerCase();
    const mapped = EXTENSION_TO_MIME[ext];
    if (mapped) return mapped;
  }
  return normalized;
}

export function resolveReportMediaType(mimeType: string): 'image' | 'video' {
  return mimeType.startsWith('video/') ? 'video' : 'image';
}

export function resolveReportExtension(mimeType: string): string {
  return IMAGE_EXTENSIONS[mimeType] ?? VIDEO_EXTENSIONS[mimeType] ?? 'bin';
}

const reportContentFields = {
  title: z.string().trim().min(3, 'Enter a concise report title.').max(160),
  siteLocation: z.string().trim().min(2, 'Enter the site location.').max(160),
  reportDate: z.string().trim().regex(DATE_REGEX, 'Use a valid YYYY-MM-DD report date.'),
  shiftLabel: z.enum([
    'Day Shift',
    'Morning Shift',
    'Afternoon Shift',
    'Night Shift',
    'Full Day',
  ]),
  weatherCondition: optionalShortText(80),
  headcount: z
    .number()
    .int('Headcount must be a whole number.')
    .min(0, 'Headcount cannot be negative.')
    .max(5000, 'Headcount is too high.'),
  assignmentId: optionalUuid,
  projectId: optionalUuid,
  departmentId: optionalUuid,
  workCompletedSummary: z
    .string()
    .trim()
    .min(5, 'Summarize the work completed today.')
    .max(4000),
  materialsUsed: optionalShortText(2500),
  equipmentNotes: optionalShortText(2000),
  safetyIncidents: optionalShortText(2000),
  blockersOrRisks: optionalShortText(2000),
  nextDayPlan: optionalShortText(2000),
};

export const createSiteReportSchema = z.object(reportContentFields);

export const updateSiteReportSchema = z.object({
  reportId: z.string().regex(UUID_REGEX, 'Invalid report ID.'),
  ...reportContentFields,
});

export const submitSiteReportSchema = z.object({
  reportId: z.string().regex(UUID_REGEX, 'Invalid report ID.'),
});

export const verifySiteReportSchema = z.object({
  reportId: z.string().regex(UUID_REGEX, 'Invalid report ID.'),
  verifyNote: optionalShortText(2000),
});

export const returnSiteReportSchema = z.object({
  reportId: z.string().regex(UUID_REGEX, 'Invalid report ID.'),
  reviewNote: z
    .string()
    .trim()
    .min(3, 'Explain what needs to be corrected before returning.')
    .max(2000),
});

export const approveSiteReportSchema = z.object({
  reportId: z.string().regex(UUID_REGEX, 'Invalid report ID.'),
  approvalNote: optionalShortText(2000),
});

export const toggleReportRequireEvidenceSchema = z.object({
  reportId: z.string().regex(UUID_REGEX, 'Invalid report ID.'),
  requireEvidence: z.boolean(),
});

export const deleteSiteReportSchema = z.object({
  reportId: z.string().regex(UUID_REGEX, 'Invalid report ID.'),
});

export const prepareReportEvidenceUploadSchema = z.object({
  reportId: z.string().regex(UUID_REGEX, 'Invalid report ID.'),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z
    .string()
    .trim()
    .toLowerCase()
    .refine(
      (v) => (ALLOWED_REPORT_MIME_TYPES as readonly string[]).includes(v),
      'Unsupported file format. Upload JPG, PNG, WEBP, HEIC photos or MP4, WEBM, MOV videos.'
    ),
  fileSizeBytes: z
    .number()
    .int()
    .positive()
    .max(REPORT_EVIDENCE_LIMITS.maxVideoBytes, 'File exceeds 50 MB limit.'),
});

export const registerReportEvidenceSchema = z.object({
  reportId: z.string().regex(UUID_REGEX, 'Invalid report ID.'),
  storagePath: z.string().trim().min(5).max(500),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z
    .string()
    .trim()
    .toLowerCase()
    .refine(
      (v) => (ALLOWED_REPORT_MIME_TYPES as readonly string[]).includes(v),
      'Unsupported file format.'
    ),
  fileSizeBytes: z
    .number()
    .int()
    .positive()
    .max(REPORT_EVIDENCE_LIMITS.maxVideoBytes, 'File exceeds 50 MB limit.'),
  caption: optionalShortText(300),
});

export const deleteReportEvidenceSchema = z.object({
  reportId: z.string().regex(UUID_REGEX, 'Invalid report ID.'),
  evidenceId: z.string().regex(UUID_REGEX, 'Invalid proof ID.'),
});