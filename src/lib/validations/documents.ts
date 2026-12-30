import { z } from 'zod';
import { paymentMethodSchema } from '@/lib/validations/finance';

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

const optionalEmail = z
  .string()
  .trim()
  .optional()
  .refine((v) => !v || z.email().safeParse(v).success, { error: 'Enter a valid email address.' });

export const companyBillingSettingsSchema = z.object({
  companyName: z.string().trim().min(2, { error: 'Company name is required.' }).max(160),
  tagline: z.string().trim().max(200).optional(),
  rcNumber: z.string().trim().max(80).optional(),
  taxId: z.string().trim().max(80).optional(),
  address: z.string().trim().max(400).optional(),
  phone: z.string().trim().max(80).optional(),
  email: optionalEmail,
  website: z.string().trim().max(160).optional(),
  bankName: z.string().trim().max(120).optional(),
  accountName: z.string().trim().max(160).optional(),
  accountNumber: z.string().trim().max(40).optional(),
  sortCode: z.string().trim().max(40).optional(),
  defaultCurrency: z.string().trim().min(3).max(8),
  defaultVatRate: z.number().finite().min(0).max(50),
  defaultPaymentTerms: z.string().trim().max(1200).optional(),
  defaultFooterNote: z.string().trim().max(600).optional(),
  defaultSignatoryName: z.string().trim().max(120).optional(),
  defaultSignatoryTitle: z.string().trim().max(120).optional(),
});

export const documentLineItemSchema = z.object({
  description: z.string().trim().min(2, { error: 'Item description is required.' }).max(300),
  unit: z.string().trim().min(1, { error: 'Unit is required.' }).max(40),
  quantity: z.number().finite().positive({ error: 'Quantity must be greater than zero.' }).max(99999999),
  unitPriceNgn: z.number().finite().min(0, { error: 'Unit price cannot be negative.' }).max(999999999999),
});

export const sellerSnapshotSchema = z.object({
  sellerName: z.string().trim().min(2, { error: 'Company header name is required.' }).max(160),
  sellerTagline: z.string().trim().max(200).optional(),
  sellerRcNumber: z.string().trim().max(80).optional(),
  sellerTaxId: z.string().trim().max(80).optional(),
  sellerAddress: z.string().trim().max(400).optional(),
  sellerPhone: z.string().trim().max(80).optional(),
  sellerEmail: optionalEmail,
  sellerWebsite: z.string().trim().max(160).optional(),
  bankName: z.string().trim().max(120).optional(),
  bankAccountName: z.string().trim().max(160).optional(),
  bankAccountNumber: z.string().trim().max(40).optional(),
  bankSortCode: z.string().trim().max(40).optional(),
  signatoryName: z.string().trim().max(120).optional(),
  signatoryTitle: z.string().trim().max(120).optional(),
});

export const saveQuotationDraftSchema = sellerSnapshotSchema.extend({
  quotationId: optionalUuid,
  title: z.string().trim().min(3, { error: 'Title must be at least 3 characters.' }).max(160),
  clientName: z.string().trim().min(2, { error: 'Client name is required.' }).max(160),
  clientCompany: z.string().trim().max(160).optional(),
  clientEmail: optionalEmail,
  clientPhone: z.string().trim().max(80).optional(),
  clientAddress: z.string().trim().max(400).optional(),
  projectId: optionalUuid,
  quotationRequestId: optionalUuid,
  issueDate: z.string().trim().regex(DATE_REGEX, { error: 'Use a valid YYYY-MM-DD issue date.' }),
  validUntil: optionalDate,
  discountNgn: z.number().finite().min(0).max(999999999999),
  vatRate: z.number().finite().min(0).max(50),
  termsAndConditions: z.string().trim().max(2000).optional(),
  notes: z.string().trim().max(2000).optional(),
  items: z.array(documentLineItemSchema).min(1, { error: 'Add at least one line item.' }).max(100),
});

export const updateQuotationStatusSchema = z.object({
  quotationId: z.uuid({ error: 'Invalid quotation ID.' }),
  status: z.enum(['sent', 'accepted', 'declined', 'expired', 'cancelled']),
  note: z.string().trim().max(500).optional(),
});

export const saveInvoiceDraftSchema = sellerSnapshotSchema.extend({
  invoiceId: optionalUuid,
  title: z.string().trim().min(3, { error: 'Title must be at least 3 characters.' }).max(160),
  clientName: z.string().trim().min(2, { error: 'Client name is required.' }).max(160),
  clientCompany: z.string().trim().max(160).optional(),
  clientEmail: optionalEmail,
  clientPhone: z.string().trim().max(80).optional(),
  clientAddress: z.string().trim().max(400).optional(),
  projectId: optionalUuid,
  issueDate: z.string().trim().regex(DATE_REGEX, { error: 'Use a valid YYYY-MM-DD issue date.' }),
  dueDate: optionalDate,
  discountNgn: z.number().finite().min(0).max(999999999999),
  vatRate: z.number().finite().min(0).max(50),
  paymentTerms: z.string().trim().max(2000).optional(),
  notes: z.string().trim().max(2000).optional(),
  items: z.array(documentLineItemSchema).min(1, { error: 'Add at least one line item.' }).max(100),
});

export const docIdSchema = z.object({
  id: z.uuid({ error: 'Invalid document ID.' }),
});

export const voidDocSchema = z.object({
  id: z.uuid({ error: 'Invalid document ID.' }),
  reason: z.string().trim().min(3, { error: 'Enter a brief reason (at least 3 characters).' }).max(500),
});

export const recordInvoicePaymentSchema = z.object({
  invoiceId: z.uuid({ error: 'Invalid invoice ID.' }),
  amountNgn: z.number().finite().positive({ error: 'Amount must be greater than zero.' }).max(999999999999),
  paymentMethod: paymentMethodSchema,
  paymentReference: z.string().trim().max(120).optional(),
  paidDate: optionalDate,
  note: z.string().trim().max(1000).optional(),
  issueReceipt: z.boolean().optional(),
});

export const linkTransactionToInvoiceSchema = z.object({
  invoiceId: z.uuid({ error: 'Invalid invoice ID.' }),
  transactionId: z.uuid({ error: 'Invalid transaction ID.' }),
  amountNgn: z.number().finite().positive().max(999999999999).optional(),
  issueReceipt: z.boolean().optional(),
});

export const generateReceiptSchema = z.object({
  transactionId: z.uuid({ error: 'Invalid transaction ID.' }),
  invoiceId: optionalUuid,
  receivedFor: z.string().trim().max(240).optional(),
  notes: z.string().trim().max(1000).optional(),
});