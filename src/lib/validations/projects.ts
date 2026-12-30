import { z } from 'zod';

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.');
const optionalUuid = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v && v.length > 0 ? v : undefined));

export const projectStatusSchema = z.enum([
  'planning',
  'active',
  'on_hold',
  'completed',
]);

export const createProjectSchema = z.object({
  name: z.string().trim().min(3, 'Project name must be at least 3 characters.').max(160),
  clientName: z.string().trim().max(160).optional(),
  siteLocation: z.string().trim().min(2, 'Enter the site location.').max(160),
  description: z.string().trim().max(4000).optional(),
  status: projectStatusSchema.default('planning'),
  departmentId: optionalUuid,
  managerId: optionalUuid,
  startDate: isoDateSchema,
  targetEndDate: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  budgetNgn: z.coerce.number().min(0, 'Budget cannot be negative.').default(0),
});

export const updateProjectSchema = createProjectSchema.extend({
  projectId: z.string().uuid('Invalid project ID.'),
});

export const deleteProjectSchema = z.object({
  projectId: z.string().uuid('Invalid project ID.'),
});

export const addProjectMemberSchema = z.object({
  projectId: z.string().uuid('Invalid project ID.'),
  profileId: z.string().uuid('Select a staff member.'),
  memberRole: z.string().trim().min(2).max(80).default('Site Supervisor'),
});

export const removeProjectMemberSchema = z.object({
  projectId: z.string().uuid('Invalid project ID.'),
  profileId: z.string().uuid('Invalid staff member.'),
});