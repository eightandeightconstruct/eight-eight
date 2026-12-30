import { z } from 'zod';

const optionalDateSchema = z
  .string()
  .trim()
  .refine((val) => val === '' || /^\d{4}-\d{2}-\d{2}$/.test(val), {
    error: 'Use YYYY-MM-DD date format.',
  })
  .optional();

const optionalUuidSchema = z
  .string()
  .trim()
  .refine(
    (val) =>
      val === '' ||
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val),
    { error: 'Invalid department selection.' }
  )
  .optional();

export const employmentTypeEnum = z.enum([
  'full_time',
  'part_time',
  'contract',
  'casual',
]);

export const createStaffSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, { error: 'Full name must be at least 2 characters.' })
    .max(120, { error: 'Full name must be 120 characters or fewer.' }),
  email: z.email({ error: 'Enter a valid email address.' }).trim().toLowerCase(),
  temporaryPassword: z
    .string()
    .min(10, { error: 'Temporary password must be at least 10 characters.' })
    .max(128, { error: 'Password must be 128 characters or fewer.' }),
  roleCode: z.enum(['ADMIN', 'SITE_SUPERVISOR'], {
    error: 'Choose Admin or Site Supervisor.',
  }),
  jobTitle: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(40).optional(),
  departmentId: optionalUuidSchema,
  employeeCode: z.string().trim().max(40).optional(),
  employmentType: z.union([employmentTypeEnum, z.literal('')]).optional(),
  hireDate: optionalDateSchema,
});

export const updateStaffProfileSchema = z.object({
  staffId: z.uuid({ error: 'Invalid staff identifier.' }),
  fullName: z
    .string()
    .trim()
    .min(2, { error: 'Full name must be at least 2 characters.' })
    .max(120, { error: 'Full name must be 120 characters or fewer.' }),
  phone: z.string().trim().max(40).optional(),
  jobTitle: z.string().trim().max(120).optional(),
  departmentId: optionalUuidSchema,
  employeeCode: z.string().trim().max(40).optional(),
  employmentType: z.union([employmentTypeEnum, z.literal('')]).optional(),
  hireDate: optionalDateSchema,
  emergencyContactName: z.string().trim().max(120).optional(),
  emergencyContactPhone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(300).optional(),
  staffNotes: z.string().trim().max(2000).optional(),
});

export const changeStaffStatusSchema = z.object({
  staffId: z.uuid({ error: 'Invalid staff identifier.' }),
  status: z.enum(['active', 'suspended']),
});

export const changeStaffRoleSchema = z.object({
  staffId: z.uuid({ error: 'Invalid staff identifier.' }),
  roleCode: z.enum(['ADMIN', 'SITE_SUPERVISOR']),
});

export const resetStaffPasswordSchema = z.object({
  staffId: z.uuid({ error: 'Invalid staff identifier.' }),
  newPassword: z
    .string()
    .min(10, { error: 'New password must be at least 10 characters.' })
    .max(128, { error: 'Password must be 128 characters or fewer.' }),
});

export const createDepartmentSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, { error: 'Department name must be at least 2 characters.' })
    .max(80, { error: 'Department name must be 80 characters or fewer.' }),
  description: z.string().trim().max(300).optional(),
});

export const updateDepartmentSchema = z.object({
  departmentId: z.uuid({ error: 'Invalid department identifier.' }),
  name: z
    .string()
    .trim()
    .min(2, { error: 'Department name must be at least 2 characters.' })
    .max(80, { error: 'Department name must be 80 characters or fewer.' }),
  description: z.string().trim().max(300).optional(),
  isActive: z.boolean(),
});

export const addStaffHistoryNoteSchema = z.object({
  staffId: z.uuid({ error: 'Invalid staff identifier.' }),
  effectiveDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Enter a valid date (YYYY-MM-DD).' }),
  summary: z
    .string()
    .trim()
    .min(3, { error: 'Enter a brief HR note (at least 3 characters).' })
    .max(1000, { error: 'HR note must be 1,000 characters or fewer.' }),
});