import { z } from 'zod';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const uuidString = z.string().regex(UUID_RE, 'Invalid record ID.');

const optionalUuidString = z
  .string()
  .trim()
  .optional()
  .default('')
  .refine((v) => v === '' || UUID_RE.test(v), 'Invalid record ID.');

const optionalEmailString = z
  .string()
  .trim()
  .max(160)
  .optional()
  .default('')
  .refine((v) => v === '' || EMAIL_RE.test(v), 'Enter a valid email address.');

const isoDateString = z
  .string()
  .regex(ISO_DATE_RE, 'Use YYYY-MM-DD date format.');

const optionalIsoDateString = z
  .string()
  .trim()
  .optional()
  .default('')
  .refine((v) => v === '' || ISO_DATE_RE.test(v), 'Use YYYY-MM-DD date format.');

const finiteNonNegative = z
  .number()
  .min(0, 'Value cannot be negative.')
  .refine(Number.isFinite, 'Enter a valid number.');

const finitePositive = z
  .number()
  .gt(0, 'Value must be greater than zero.')
  .refine(Number.isFinite, 'Enter a valid number.');

export const PAYMENT_METHOD_VALUES = [
  'bank_transfer',
  'cash',
  'pos',
  'cheque',
  'card',
  'other',
] as const;

export const INVENTORY_CATEGORY_VALUES = [
  'marine_hardware',
  'structural_steel',
  'timber_aggregates',
  'concrete_cement',
  'fasteners_bolts',
  'pipes_fittings',
  'electrical',
  'safety_ppe',
  'consumables',
  'fuel_lubricants',
  'other',
] as const;

export const VENDOR_STATUS_VALUES = [
  'active',
  'inactive',
  'blacklisted',
] as const;

export const MANUAL_MOVEMENT_TYPES = [
  'project_issue',
  'project_return',
  'adjustment_in',
  'adjustment_out',
] as const;

export const recordIdSchema = z.object({
  id: uuidString,
});

export const reasonActionSchema = z.object({
  id: uuidString,
  reason: z.string().trim().min(3, 'Enter a reason (at least 3 characters).').max(500),
});

export const optionalReasonActionSchema = z.object({
  id: uuidString,
  reason: z.string().trim().max(500).optional().default(''),
});

// Vendors
export const saveVendorSchema = z.object({
  vendorId: optionalUuidString,
  vendorCode: z.string().trim().max(40).optional().default(''),
  name: z.string().trim().min(2, 'Vendor name must be at least 2 characters.').max(160),
  contactPerson: z.string().trim().max(120).optional().default(''),
  phone: z.string().trim().max(80).optional().default(''),
  email: optionalEmailString,
  address: z.string().trim().max(400).optional().default(''),
  category: z.string().trim().max(100).optional().default(''),
  taxId: z.string().trim().max(80).optional().default(''),
  bankName: z.string().trim().max(120).optional().default(''),
  bankAccountName: z.string().trim().max(160).optional().default(''),
  bankAccountNumber: z.string().trim().max(40).optional().default(''),
  notes: z.string().trim().max(1200).optional().default(''),
  status: z.enum(VENDOR_STATUS_VALUES).optional().default('active'),
});

export const setVendorStatusSchema = z.object({
  id: uuidString,
  status: z.enum(VENDOR_STATUS_VALUES),
});

// Purchase Orders
export const poLineItemSchema = z.object({
  inventoryItemId: optionalUuidString,
  description: z.string().trim().min(2, 'Line description must be at least 2 characters.').max(300),
  unit: z.string().trim().min(1, 'Unit is required.').max(40),
  quantityOrdered: finitePositive.max(1_000_000),
  unitPriceNgn: finiteNonNegative.max(100_000_000_000),
});

export const savePurchaseOrderDraftSchema = z.object({
  poId: optionalUuidString,
  vendorId: uuidString,
  projectId: optionalUuidString,
  title: z.string().trim().min(3, 'PO title must be at least 3 characters.').max(160),
  orderDate: isoDateString,
  expectedDeliveryDate: optionalIsoDateString,
  currency: z.string().trim().min(3).max(8).optional().default('NGN'),
  discountNgn: finiteNonNegative.max(100_000_000_000).optional().default(0),
  vatRate: finiteNonNegative.max(50, 'VAT rate cannot exceed 50%.').optional().default(0),
  deliveryLocation: z.string().trim().max(300).optional().default(''),
  terms: z.string().trim().max(2000).optional().default(''),
  notes: z.string().trim().max(2000).optional().default(''),
  items: z.array(poLineItemSchema).min(1, 'Add at least one line item.').max(200),
});

export const receivePoItemsSchema = z.object({
  poId: uuidString,
  receivedDate: optionalIsoDateString,
  referenceNote: z.string().trim().max(400).optional().default(''),
  receipts: z
    .array(
      z.object({
        itemId: uuidString,
        qtyReceived: finitePositive.max(1_000_000),
      })
    )
    .min(1, 'Enter a received quantity for at least one line item.')
    .max(200),
});

export const recordPoPaymentSchema = z.object({
  poId: uuidString,
  amountNgn: finitePositive.max(100_000_000_000),
  paymentMethod: z.enum(PAYMENT_METHOD_VALUES),
  paymentReference: z.string().trim().max(120).optional().default(''),
  paidDate: optionalIsoDateString,
  note: z.string().trim().max(1000).optional().default(''),
});

export const linkTransactionToPoSchema = z.object({
  poId: uuidString,
  transactionId: uuidString,
  amountNgn: finitePositive.max(100_000_000_000),
  note: z.string().trim().max(1000).optional().default(''),
});

// Inventory
export const createInventoryItemSchema = z.object({
  sku: z.string().trim().max(40).optional().default(''),
  name: z.string().trim().min(2, 'Item name must be at least 2 characters.').max(160),
  category: z.enum(INVENTORY_CATEGORY_VALUES),
  unit: z.string().trim().min(1, 'Unit is required.').max(40),
  openingQty: finiteNonNegative.max(10_000_000).optional().default(0),
  reorderLevel: finiteNonNegative.max(10_000_000).optional().default(0),
  unitCostNgn: finiteNonNegative.max(100_000_000_000).optional().default(0),
  storageLocation: z.string().trim().max(160).optional().default(''),
  description: z.string().trim().max(1200).optional().default(''),
});

export const updateInventoryItemSchema = z.object({
  itemId: uuidString,
  name: z.string().trim().min(2, 'Item name must be at least 2 characters.').max(160),
  category: z.enum(INVENTORY_CATEGORY_VALUES),
  unit: z.string().trim().min(1, 'Unit is required.').max(40),
  reorderLevel: finiteNonNegative.max(10_000_000),
  storageLocation: z.string().trim().max(160).optional().default(''),
  description: z.string().trim().max(1200).optional().default(''),
  isActive: z.boolean(),
});

export const recordStockMovementSchema = z
  .object({
    inventoryItemId: uuidString,
    movementType: z.enum(MANUAL_MOVEMENT_TYPES),
    quantity: finitePositive.max(10_000_000),
    projectId: optionalUuidString,
    unitCostNgn: finiteNonNegative.max(100_000_000_000).optional(),
    recipientName: z.string().trim().max(160).optional().default(''),
    referenceNote: z.string().trim().max(500).optional().default(''),
    movementDate: optionalIsoDateString,
  })
  .superRefine((val, ctx) => {
    if (val.movementType === 'project_issue' && !val.projectId) {
      ctx.addIssue({
        code: 'custom',
        path: ['projectId'],
        message: 'Select a project when issuing stock to site.',
      });
    }
  });

export type SaveVendorInput = z.input<typeof saveVendorSchema>;
export type SetVendorStatusInput = z.input<typeof setVendorStatusSchema>;
export type SavePurchaseOrderDraftInput = z.input<typeof savePurchaseOrderDraftSchema>;
export type ReceivePoItemsInput = z.input<typeof receivePoItemsSchema>;
export type RecordPoPaymentInput = z.input<typeof recordPoPaymentSchema>;
export type LinkTransactionToPoInput = z.input<typeof linkTransactionToPoSchema>;
export type CreateInventoryItemInput = z.input<typeof createInventoryItemSchema>;
export type UpdateInventoryItemInput = z.input<typeof updateInventoryItemSchema>;
export type RecordStockMovementInput = z.input<typeof recordStockMovementSchema>;