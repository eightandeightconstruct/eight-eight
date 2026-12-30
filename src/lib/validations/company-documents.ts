import { z } from 'zod';
import {
  DOCUMENT_CATEGORY_VALUES,
  DOCUMENT_STATUS_VALUES,
  DOCUMENT_VISIBILITY_VALUES,
  MAX_DOCUMENT_BYTES,
} from '@/types/company-documents';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const optionalUuid = z
  .string()
  .trim()
  .optional()
  .default('')
  .refine((v) => v === '' || UUID_RE.test(v), 'Invalid linked record ID.');

const optionalDate = z
  .string()
  .trim()
  .optional()
  .default('')
  .refine((v) => v === '' || ISO_DATE_RE.test(v), 'Use YYYY-MM-DD date format.');

export const documentIdSchema = z.object({
  documentId: z.string().trim().regex(UUID_RE, 'Invalid document ID.'),
});

export const createCompanyDocumentSchema = z
  .object({
    title: z.string().trim().min(2, 'Title must be at least 2 characters.').max(200),
    category: z.enum(DOCUMENT_CATEGORY_VALUES),
    visibility: z.enum(DOCUMENT_VISIBILITY_VALUES).default('management_only'),
    description: z.string().trim().max(2000).optional().default(''),
    documentNumber: z.string().trim().max(120).optional().default(''),
    issuer: z.string().trim().max(160).optional().default(''),
    issueDate: optionalDate,
    expiryDate: optionalDate,
    tagsText: z.string().trim().max(500).optional().default(''),
    projectId: optionalUuid,
    equipmentId: optionalUuid,
    assignmentId: optionalUuid,
    departmentId: optionalUuid,
  })
  .superRefine((val, ctx) => {
    if (val.issueDate && val.expiryDate && val.expiryDate < val.issueDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['expiryDate'],
        message: 'Expiry date cannot be earlier than the issue date.',
      });
    }
  });

export const updateCompanyDocumentSchema = z
  .object({
    documentId: z.string().trim().regex(UUID_RE, 'Invalid document ID.'),
    title: z.string().trim().min(2, 'Title must be at least 2 characters.').max(200),
    category: z.enum(DOCUMENT_CATEGORY_VALUES),
    visibility: z.enum(DOCUMENT_VISIBILITY_VALUES),
    description: z.string().trim().max(2000).optional().default(''),
    documentNumber: z.string().trim().max(120).optional().default(''),
    issuer: z.string().trim().max(160).optional().default(''),
    issueDate: optionalDate,
    expiryDate: optionalDate,
    tagsText: z.string().trim().max(500).optional().default(''),
    projectId: optionalUuid,
    equipmentId: optionalUuid,
    assignmentId: optionalUuid,
    departmentId: optionalUuid,
  })
  .superRefine((val, ctx) => {
    if (val.issueDate && val.expiryDate && val.expiryDate < val.issueDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['expiryDate'],
        message: 'Expiry date cannot be earlier than the issue date.',
      });
    }
  });

export const registerDocumentVersionSchema = z.object({
  documentId: z.string().trim().regex(UUID_RE, 'Invalid document ID.'),
  storagePath: z.string().trim().min(8).max(512),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(1).max(160),
  fileSizeBytes: z.number().int().positive().max(MAX_DOCUMENT_BYTES),
  changeNote: z.string().trim().max(500).optional().default(''),
});

export const setDocumentStatusSchema = z.object({
  documentId: z.string().trim().regex(UUID_RE, 'Invalid document ID.'),
  status: z.enum(DOCUMENT_STATUS_VALUES),
});

export const signedUrlSchema = z.object({
  documentId: z.string().trim().regex(UUID_RE, 'Invalid document ID.'),
  versionId: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || UUID_RE.test(v), 'Invalid version ID.'),
  download: z.boolean().optional().default(false),
});

export type CreateCompanyDocumentInput = z.input<typeof createCompanyDocumentSchema>;
export type UpdateCompanyDocumentInput = z.input<typeof updateCompanyDocumentSchema>;
export type RegisterDocumentVersionInput = z.input<typeof registerDocumentVersionSchema>;

export function parseTagsInput(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(',')) {
    const clean = part.trim().toLowerCase().replace(/\s+/g, ' ');
    if (clean && clean.length <= 40 && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
    if (out.length >= 12) break;
  }
  return out;
}

export function sanitizeFileName(name: string): string {
  const base = name.split(/[/\\]/).pop() ?? 'document';
  const cleaned = base
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^\.+/, '');
  return cleaned.slice(0, 120) || 'document';
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function todayWatIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function formatWatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return iso;
  const dt = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0)
  );
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}

export function formatWatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(dt);
}

export interface ExpiryInfo {
  state: 'none' | 'valid' | 'expiring_soon' | 'expired';
  daysLeft: number | null;
  label: string;
}

export function getExpiryInfo(
  expiryDate: string | null | undefined,
  todayIso: string
): ExpiryInfo {
  if (!expiryDate) {
    return { state: 'none', daysLeft: null, label: 'No Expiry' };
  }
  const eMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(expiryDate);
  const tMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(todayIso);
  if (!eMatch || !tMatch) {
    return { state: 'none', daysLeft: null, label: expiryDate };
  }
  const expUtc = Date.UTC(Number(eMatch[1]), Number(eMatch[2]) - 1, Number(eMatch[3]));
  const todayUtc = Date.UTC(Number(tMatch[1]), Number(tMatch[2]) - 1, Number(tMatch[3]));
  const days = Math.round((expUtc - todayUtc) / 86400000);
  if (days < 0) {
    return {
      state: 'expired',
      daysLeft: days,
      label: `Expired ${Math.abs(days)}d ago`,
    };
  }
  if (days === 0) {
    return { state: 'expiring_soon', daysLeft: 0, label: 'Expires today' };
  }
  if (days <= 30) {
    return { state: 'expiring_soon', daysLeft: days, label: `${days}d left` };
  }
  return { state: 'valid', daysLeft: days, label: 'Valid' };
}