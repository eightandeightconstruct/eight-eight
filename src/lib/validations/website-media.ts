import { z } from 'zod';
import {
  WEBSITE_MEDIA_MAX_BYTES,
  WEBSITE_MEDIA_PLACEMENTS,
} from '@/types/website-media';

export const ALLOWED_IMAGE_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
] as const;

export const ALLOWED_VIDEO_MIMES = ['video/mp4', 'video/webm'] as const;

export const ALL_ALLOWED_MEDIA_MIMES: readonly string[] = [
  ...ALLOWED_IMAGE_MIMES,
  ...ALLOWED_VIDEO_MIMES,
];

const optionalUuidSchema = z.union([z.string().uuid(), z.literal('')]).optional();

export const createWebsiteMediaSchema = z.object({
  title: z.string().trim().min(2, 'Enter a short title.').max(120),
  caption: z.string().trim().max(300).optional(),
  altText: z.string().trim().max(180).optional(),
  placement: z.enum(WEBSITE_MEDIA_PLACEMENTS),
  mediaType: z.enum(['image', 'video']),
  storagePath: z.string().trim().min(4).max(300),
  fileName: z.string().trim().min(1).max(200),
  mimeType: z
    .string()
    .trim()
    .refine((v) => ALL_ALLOWED_MEDIA_MIMES.includes(v), {
      message: 'Unsupported file type. Use JPG, PNG, WebP, AVIF, MP4, or WebM.',
    }),
  sizeBytes: z.number().int().positive().max(WEBSITE_MEDIA_MAX_BYTES),
  sortOrder: z.number().int().min(-999).max(9999).default(0),
  isPublished: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  projectSlug: z.string().trim().max(120).optional(),
  assignedStaffId: optionalUuidSchema,
});

export const updateWebsiteMediaSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(2, 'Enter a short title.').max(120),
  caption: z.string().trim().max(300).optional(),
  altText: z.string().trim().max(180).optional(),
  placement: z.enum(WEBSITE_MEDIA_PLACEMENTS),
  sortOrder: z.number().int().min(-999).max(9999),
  isPublished: z.boolean(),
  isFeatured: z.boolean(),
  projectSlug: z.string().trim().max(120).optional(),
  assignedStaffId: optionalUuidSchema,
});

export const toggleWebsiteMediaSchema = z.object({
  id: z.string().uuid(),
  field: z.enum(['is_published', 'is_featured']),
  value: z.boolean(),
});

export const deleteWebsiteMediaSchema = z.object({
  id: z.string().uuid(),
});

export const toggleWebsiteMediaAccessSchema = z.object({
  targetUserId: z.string().uuid(),
  granted: z.boolean(),
  reason: z.string().trim().max(200).optional(),
});