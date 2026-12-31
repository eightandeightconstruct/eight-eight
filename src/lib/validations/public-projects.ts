import { z } from 'zod';

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const optionalDateSchema = z
  .string()
  .trim()
  .optional()
  .default('')
  .refine((val) => val === '' || isoDateRegex.test(val), {
    message: 'Use YYYY-MM-DD format for dates.',
  });

const optionalCoverUrlSchema = z
  .string()
  .trim()
  .max(1000)
  .optional()
  .default('')
  .refine(
    (val) =>
      val === '' ||
      val.startsWith('https://') ||
      (val.startsWith('/') && !val.startsWith('//')),
    {
      message: 'Cover image URL must start with https:// or /.',
    }
  );

export const publicProjectStatusSchema = z.enum([
  'Planning',
  'Ongoing',
  'Completed',
  'Suspended',
]);

const baseFields = {
  title: z.string().trim().min(3, 'Project title is required.').max(160),
  location: z.string().trim().min(2, 'Location is required.').max(160),
  category: z.string().trim().min(2, 'Category is required.').max(80),
  clientLabel: z.string().trim().max(120).optional().default(''),
  description: z
    .string()
    .trim()
    .min(10, 'Description should be at least 10 characters.')
    .max(4000, 'Keep description under 4,000 characters.'),
  coverImageUrl: optionalCoverUrlSchema,
  status: publicProjectStatusSchema.default('Ongoing'),
  startDate: optionalDateSchema,
  completionDate: optionalDateSchema,
  featured: z.boolean().default(false),
  isPublished: z.boolean().default(true),
  sortOrder: z.number().int().min(-1000).max(10000).default(0),
};

function validDateOrder(data: { startDate?: string; completionDate?: string }): boolean {
  if (!data.startDate || !data.completionDate) return true;
  return data.completionDate >= data.startDate;
}

export const createPublicProjectSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(2, 'Slug is required.')
      .max(120)
      .regex(slugRegex, 'Slug can only contain lowercase letters, numbers, and hyphens.'),
    ...baseFields,
  })
  .refine(validDateOrder, {
    message: 'Completion date cannot be earlier than start date.',
    path: ['completionDate'],
  });

export const updatePublicProjectSchema = z
  .object({
    id: z.string().uuid('Invalid project ID.'),
    ...baseFields,
  })
  .refine(validDateOrder, {
    message: 'Completion date cannot be earlier than start date.',
    path: ['completionDate'],
  });

export const togglePublicProjectSchema = z.object({
  id: z.string().uuid('Invalid project ID.'),
  field: z.enum(['is_published', 'featured']),
  value: z.boolean(),
});

export const deletePublicProjectSchema = z.object({
  id: z.string().uuid('Invalid project ID.'),
});