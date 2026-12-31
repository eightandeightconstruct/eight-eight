import { z } from 'zod';

export const createTestimonialSchema = z.object({
  clientName: z.string().trim().min(2, 'Client name is required.').max(120),
  clientRole: z.string().trim().max(100).optional().default(''),
  companyName: z.string().trim().max(120).optional().default(''),
  location: z.string().trim().max(100).optional().default(''),
  quote: z
    .string()
    .trim()
    .min(10, 'Testimonial quote should be at least 10 characters.')
    .max(1200, 'Keep quote under 1,200 characters.'),
  rating: z.number().int().min(1).max(5).default(5),
  projectSlug: z.string().trim().max(120).optional().default(''),
  sortOrder: z.number().int().min(-1000).max(10000).default(0),
  isPublished: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
});

export const updateTestimonialSchema = createTestimonialSchema.extend({
  id: z.string().uuid('Invalid testimonial ID.'),
});

export const toggleTestimonialSchema = z.object({
  id: z.string().uuid('Invalid testimonial ID.'),
  field: z.enum(['is_published', 'is_featured']),
  value: z.boolean(),
});

export const deleteTestimonialSchema = z.object({
  id: z.string().uuid('Invalid testimonial ID.'),
});