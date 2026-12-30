import { z } from 'zod';

export const FINANCE_RECEIPTS_BUCKET = 'finance-receipts';

export const FINANCE_RECEIPT_MAX_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_FINANCE_RECEIPT_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'application/pdf',
] as const;

export const EXPENSE_CATEGORIES = [
  'Materials & Supplies',
  'Labour & Subcontractors',
  'Equipment & Fuel',
  'Logistics & Transport',
  'Petty Cash / Site Imprest',
  'Safety & PPE',
  'Office & Admin',
  'Permits & Compliance',
  'Utilities & Communications',
  'Other',
] as const;

export const INCOME_CATEGORIES = [
  'Client Mobilization',
  'Milestone Payment',
  'Final Settlement',
  'Consultation / Survey Fee',
  'Equipment Hire Income',
  'Refund / Reversal',
  'Other Income',
] as const;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const optionalUuid = z
  .string()
  .trim()
  .optional()
  .refine((v) => !v || UUID_REGEX.test(v), { error: 'Invalid identifier selected.' });

const optionalDate = z
  .string()
  .trim()
  .optional()
  .refine((v) => !v || DATE_REGEX.test(v), { error: 'Use a valid YYYY-MM-DD date.' });

export const paymentMethodSchema = z.enum([
  'bank_transfer',
  'cash',
  'pos',
  'cheque',
  'card',
  'other',
]);

export const createTransactionSchema = z.object({
  direction: z.enum(['income', 'expense']),
  mode: z.enum(['draft', 'pending_approval', 'record_settled']),
  title: z
    .string()
    .trim()
    .min(3, { error: 'Title must be at least 3 characters.' })
    .max(160),
  category: z
    .string()
    .trim()
    .min(2, { error: 'Select or enter a category.' })
    .max(80),
  description: z.string().trim().max(2500).optional(),
  amountNgn: z
    .number()
    .finite()
    .positive({ error: 'Amount must be greater than zero.' })
    .max(999999999999, { error: 'Amount exceeds maximum limit.' }),
  transactionDate: z.string().trim().regex(DATE_REGEX, { error: 'Enter a valid date (YYYY-MM-DD).' }),
  counterparty: z.string().trim().max(160).optional(),
  projectId: optionalUuid,
  assignmentId: optionalUuid,
  equipmentId: optionalUuid,
  departmentId: optionalUuid,
  paymentMethod: paymentMethodSchema.optional(),
  paymentReference: z.string().trim().max(120).optional(),
  paymentNote: z.string().trim().max(1000).optional(),
});

export const transitionTransactionSchema = z.object({
  transactionId: z.uuid({ error: 'Invalid transaction ID.' }),
  action: z.enum(['submit', 'approve', 'authorise', 'release_payment', 'void']),
  note: z.string().trim().max(1000).optional(),
  paymentMethod: paymentMethodSchema.optional(),
  paymentReference: z.string().trim().max(120).optional(),
  paidDate: optionalDate,
});

export const deleteTransactionSchema = z.object({
  transactionId: z.uuid({ error: 'Invalid transaction ID.' }),
});

export const createExpenseRequestSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, { error: 'Title must be at least 3 characters.' })
    .max(160),
  category: z
    .string()
    .trim()
    .min(2, { error: 'Select a category.' })
    .max(80),
  description: z
    .string()
    .trim()
    .min(5, { error: 'Describe what the funds are needed for.' })
    .max(3000),
  amountNgn: z
    .number()
    .finite()
    .positive({ error: 'Requested amount must be greater than zero.' })
    .max(999999999999, { error: 'Amount exceeds maximum limit.' }),
  neededByDate: z.string().trim().regex(DATE_REGEX, { error: 'Enter a valid date (YYYY-MM-DD).' }),
  projectId: optionalUuid,
  assignmentId: optionalUuid,
  departmentId: optionalUuid,
  payeeName: z.string().trim().max(160).optional(),
  paymentDetails: z.string().trim().max(400).optional(),
  saveAsDraft: z.boolean().optional(),
});

export const updateExpenseRequestSchema = z.object({
  requestId: z.uuid({ error: 'Invalid request ID.' }),
  title: createExpenseRequestSchema.shape.title,
  category: createExpenseRequestSchema.shape.category,
  description: createExpenseRequestSchema.shape.description,
  amountNgn: createExpenseRequestSchema.shape.amountNgn,
  neededByDate: createExpenseRequestSchema.shape.neededByDate,
  projectId: optionalUuid,
  assignmentId: optionalUuid,
  departmentId: optionalUuid,
  payeeName: createExpenseRequestSchema.shape.payeeName,
  paymentDetails: createExpenseRequestSchema.shape.paymentDetails,
  submitNow: z.boolean().optional(),
});

export const reviewExpenseRequestSchema = z.object({
  requestId: z.uuid({ error: 'Invalid request ID.' }),
  decision: z.enum(['approve', 'return', 'reject']),
  approvedAmountNgn: z
    .number()
    .finite()
    .positive({ error: 'Approved amount must be greater than zero.' })
    .max(999999999999)
    .optional(),
  reviewNote: z.string().trim().max(1500).optional(),
});

export const disburseExpenseRequestSchema = z.object({
  requestId: z.uuid({ error: 'Invalid request ID.' }),
  paymentMethod: paymentMethodSchema,
  paymentReference: z.string().trim().max(120).optional(),
  paidDate: optionalDate,
  paymentNote: z.string().trim().max(1000).optional(),
});

export const cancelExpenseRequestSchema = z.object({
  requestId: z.uuid({ error: 'Invalid request ID.' }),
});

export const registerFinanceReceiptSchema = z.object({
  entityType: z.enum(['transaction', 'expense_request']),
  entityId: z.uuid({ error: 'Invalid record ID.' }),
  storagePath: z.string().trim().min(10).max(500),
  fileName: z.string().trim().min(1).max(255),
});