import { z } from 'zod';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const uuidString = z.string().regex(UUID_RE, 'Invalid record ID.');

const optionalUuidString = z
  .string()
  .trim()
  .optional()
  .default('')
  .refine((v) => v === '' || UUID_RE.test(v), 'Invalid record ID.');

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
  .positive('Amount must be greater than zero.')
  .max(100_000_000_000)
  .refine(Number.isFinite, 'Enter a valid number.');

const optionalFiniteNonNegative = z
  .number()
  .min(0, 'Value cannot be negative.')
  .refine(Number.isFinite, 'Enter a valid number.')
  .nullable()
  .optional();

export const EQUIPMENT_CATEGORY_VALUES = [
  'heavy_plant',
  'marine_vessel',
  'lifting_crane',
  'earthmoving',
  'power_generator',
  'pumping_dewatering',
  'welding_fabrication',
  'compaction_concrete',
  'vehicles_transport',
  'survey_testing',
  'tools_handheld',
  'other',
] as const;

export const EQUIPMENT_STATUS_VALUES = [
  'available',
  'assigned',
  'in_maintenance',
  'out_of_service',
  'retired',
  'disposed',
] as const;

export const EQUIPMENT_CONDITION_VALUES = [
  'excellent',
  'good',
  'fair',
  'poor',
  'damaged',
] as const;

export const EQUIPMENT_METER_UNIT_VALUES = ['hours', 'km', 'none'] as const;

export const MAINTENANCE_TYPE_VALUES = [
  'preventive',
  'corrective',
  'inspection_certification',
  'overhaul',
  'calibration',
  'breakdown',
] as const;

export const PAYMENT_METHOD_VALUES = [
  'bank_transfer',
  'cash',
  'pos',
  'cheque',
  'card',
  'other',
] as const;

export const EXPENSE_POST_STATUS_VALUES = ['pending_approval', 'paid'] as const;

export const equipmentIdSchema = z.object({
  id: uuidString,
});

export const equipmentReasonSchema = z.object({
  id: uuidString,
  reason: z.string().trim().min(3, 'Enter a reason (at least 3 characters).').max(500),
});

export const saveEquipmentAssetSchema = z.object({
  assetId: optionalUuidString,
  assetCode: z.string().trim().max(40).optional().default(''),
  name: z.string().trim().min(2, 'Asset name must be at least 2 characters.').max(160),
  category: z.enum(EQUIPMENT_CATEGORY_VALUES),
  make: z.string().trim().max(100).optional().default(''),
  model: z.string().trim().max(100).optional().default(''),
  serialNumber: z.string().trim().max(120).optional().default(''),
  registrationNumber: z.string().trim().max(80).optional().default(''),
  yearManufactured: z
    .number()
    .int('Year must be a whole number.')
    .min(1950, 'Year must be 1950 or later.')
    .max(2100, 'Year must be 2100 or earlier.')
    .nullable()
    .optional(),
  purchaseDate: optionalIsoDateString,
  purchaseCostNgn: finiteNonNegative.max(100_000_000_000).optional().default(0),
  vendorId: optionalUuidString,
  condition: z.enum(EQUIPMENT_CONDITION_VALUES).optional().default('good'),
  homeLocation: z.string().trim().max(200).optional().default(''),
  meterUnit: z.enum(EQUIPMENT_METER_UNIT_VALUES).optional().default('none'),
  meterReading: finiteNonNegative.max(100_000_000).optional().default(0),
  nextServiceDueDate: optionalIsoDateString,
  nextServiceDueMeter: optionalFiniteNonNegative,
  insuranceExpiryDate: optionalIsoDateString,
  certificationExpiryDate: optionalIsoDateString,
  notes: z.string().trim().max(2000).optional().default(''),
});

export const checkoutEquipmentSchema = z
  .object({
    equipmentId: uuidString,
    projectId: optionalUuidString,
    custodianProfileId: optionalUuidString,
    custodianName: z.string().trim().max(160).optional().default(''),
    siteLocation: z.string().trim().max(240).optional().default(''),
    checkedOutDate: optionalIsoDateString,
    expectedReturnDate: optionalIsoDateString,
    checkoutCondition: z.enum(EQUIPMENT_CONDITION_VALUES).optional(),
    checkoutMeter: optionalFiniteNonNegative,
    purpose: z.string().trim().max(500).optional().default(''),
    checkoutNotes: z.string().trim().max(1200).optional().default(''),
    mobilizationCostNgn: finiteNonNegative.max(100_000_000_000).optional().default(0),
    recordExpense: z.boolean().optional().default(false),
    expenseStatus: z.enum(EXPENSE_POST_STATUS_VALUES).optional().default('pending_approval'),
    paymentMethod: z.enum(PAYMENT_METHOD_VALUES).optional(),
    paymentReference: z.string().trim().max(120).optional().default(''),
  })
  .superRefine((val, ctx) => {
    if (!val.projectId && !val.custodianProfileId && !val.custodianName) {
      ctx.addIssue({
        code: 'custom',
        path: ['projectId'],
        message: 'Select a project or specify a custodian when checking out equipment.',
      });
    }
    if (
      val.checkedOutDate &&
      val.expectedReturnDate &&
      val.expectedReturnDate < val.checkedOutDate
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['expectedReturnDate'],
        message: 'Expected return date cannot be earlier than checkout date.',
      });
    }
    if (val.recordExpense) {
      if (val.mobilizationCostNgn <= 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['mobilizationCostNgn'],
          message: 'Mobilization cost must be greater than zero to record an expense.',
        });
      }
      if (val.expenseStatus === 'paid' && !val.paymentMethod) {
        ctx.addIssue({
          code: 'custom',
          path: ['paymentMethod'],
          message: 'Select a payment method when recording a paid mobilization expense.',
        });
      }
    }
  });

export const checkinEquipmentSchema = z.object({
  assignmentId: uuidString,
  returnedDate: optionalIsoDateString,
  returnCondition: z.enum(EQUIPMENT_CONDITION_VALUES).optional(),
  returnMeter: optionalFiniteNonNegative,
  homeLocation: z.string().trim().max(200).optional().default(''),
  returnNotes: z.string().trim().max(1200).optional().default(''),
  sendToMaintenance: z.boolean().optional().default(false),
});

export const updateEquipmentStatusSchema = z.object({
  equipmentId: uuidString,
  status: z.enum(EQUIPMENT_STATUS_VALUES),
  condition: z.enum(EQUIPMENT_CONDITION_VALUES).optional(),
  reason: z.string().trim().max(500).optional().default(''),
});

export const updateEquipmentMeterSchema = z.object({
  equipmentId: uuidString,
  meterReading: finiteNonNegative.max(100_000_000),
  note: z.string().trim().max(500).optional().default(''),
});

export const createMaintenanceLogSchema = z
  .object({
    equipmentId: uuidString,
    maintenanceType: z.enum(MAINTENANCE_TYPE_VALUES),
    title: z.string().trim().min(3, 'Title must be at least 3 characters.').max(160),
    description: z.string().trim().max(2000).optional().default(''),
    vendorId: optionalUuidString,
    technicianName: z.string().trim().max(160).optional().default(''),
    scheduledDate: optionalIsoDateString,
    estimatedCostNgn: finiteNonNegative.max(100_000_000_000).optional().default(0),
    startImmediately: z.boolean().optional().default(false),
    notes: z.string().trim().max(2000).optional().default(''),
    recordExpense: z.boolean().optional().default(false),
    expenseStatus: z.enum(EXPENSE_POST_STATUS_VALUES).optional().default('pending_approval'),
    paymentMethod: z.enum(PAYMENT_METHOD_VALUES).optional(),
    paymentReference: z.string().trim().max(120).optional().default(''),
  })
  .superRefine((val, ctx) => {
    if (val.recordExpense) {
      if (val.estimatedCostNgn <= 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['estimatedCostNgn'],
          message: 'Enter an estimated cost greater than zero to record in Finance.',
        });
      }
      if (val.expenseStatus === 'paid' && !val.paymentMethod) {
        ctx.addIssue({
          code: 'custom',
          path: ['paymentMethod'],
          message: 'Select a payment method when recording a paid maintenance expense.',
        });
      }
    }
  });

export const startMaintenanceLogSchema = z.object({
  logId: uuidString,
  startedDate: optionalIsoDateString,
});

export const completeMaintenanceLogSchema = z
  .object({
    logId: uuidString,
    completedDate: optionalIsoDateString,
    meterAtService: optionalFiniteNonNegative,
    nextServiceDueDate: optionalIsoDateString,
    nextServiceDueMeter: optionalFiniteNonNegative,
    actualCostNgn: finiteNonNegative.max(100_000_000_000).optional().default(0),
    downtimeHours: finiteNonNegative.max(100_000).optional().default(0),
    partsReplaced: z.string().trim().max(1200).optional().default(''),
    invoiceReference: z.string().trim().max(120).optional().default(''),
    newCondition: z.enum(EQUIPMENT_CONDITION_VALUES).optional(),
    restoreAvailable: z.boolean().optional().default(true),
    notes: z.string().trim().max(2000).optional().default(''),
    recordExpense: z.boolean().optional().default(false),
    paymentMethod: z.enum(PAYMENT_METHOD_VALUES).optional(),
    paymentReference: z.string().trim().max(120).optional().default(''),
  })
  .superRefine((val, ctx) => {
    if (val.recordExpense) {
      if (val.actualCostNgn <= 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['actualCostNgn'],
          message: 'Actual cost must be greater than zero to record a Finance expense.',
        });
      }
      if (!val.paymentMethod) {
        ctx.addIssue({
          code: 'custom',
          path: ['paymentMethod'],
          message: 'Select a payment method to record a Finance expense.',
        });
      }
    }
  });

export const recordEquipmentPurchaseExpenseSchema = z
  .object({
    equipmentId: uuidString,
    amountNgn: finitePositive,
    expenseStatus: z.enum(EXPENSE_POST_STATUS_VALUES).optional().default('paid'),
    transactionDate: optionalIsoDateString,
    paymentMethod: z.enum(PAYMENT_METHOD_VALUES).optional(),
    paymentReference: z.string().trim().max(120).optional().default(''),
    projectId: optionalUuidString,
    note: z.string().trim().max(1000).optional().default(''),
  })
  .superRefine((val, ctx) => {
    if (val.expenseStatus === 'paid' && !val.paymentMethod) {
      ctx.addIssue({
        code: 'custom',
        path: ['paymentMethod'],
        message: 'Select a payment method when recording a paid equipment purchase.',
      });
    }
  });

export const recordMaintenanceExpenseSchema = z
  .object({
    logId: uuidString,
    amountNgn: finitePositive,
    expenseStatus: z.enum(EXPENSE_POST_STATUS_VALUES).optional().default('pending_approval'),
    transactionDate: optionalIsoDateString,
    paymentMethod: z.enum(PAYMENT_METHOD_VALUES).optional(),
    paymentReference: z.string().trim().max(120).optional().default(''),
    note: z.string().trim().max(1000).optional().default(''),
  })
  .superRefine((val, ctx) => {
    if (val.expenseStatus === 'paid' && !val.paymentMethod) {
      ctx.addIssue({
        code: 'custom',
        path: ['paymentMethod'],
        message: 'Select a payment method when recording a paid maintenance expense.',
      });
    }
  });

export const recordEquipmentAssignmentExpenseSchema = z
  .object({
    assignmentId: uuidString,
    amountNgn: finitePositive,
    expenseStatus: z.enum(EXPENSE_POST_STATUS_VALUES).optional().default('pending_approval'),
    transactionDate: optionalIsoDateString,
    paymentMethod: z.enum(PAYMENT_METHOD_VALUES).optional(),
    paymentReference: z.string().trim().max(120).optional().default(''),
    note: z.string().trim().max(1000).optional().default(''),
  })
  .superRefine((val, ctx) => {
    if (val.expenseStatus === 'paid' && !val.paymentMethod) {
      ctx.addIssue({
        code: 'custom',
        path: ['paymentMethod'],
        message: 'Select a payment method when recording a paid mobilization expense.',
      });
    }
  });

export const linkTransactionToMaintenanceSchema = z.object({
  logId: uuidString,
  transactionId: uuidString,
  note: z.string().trim().max(1000).optional().default(''),
});

export type SaveEquipmentAssetInput = z.input<typeof saveEquipmentAssetSchema>;
export type CheckoutEquipmentInput = z.input<typeof checkoutEquipmentSchema>;
export type CheckinEquipmentInput = z.input<typeof checkinEquipmentSchema>;
export type UpdateEquipmentStatusInput = z.input<typeof updateEquipmentStatusSchema>;
export type UpdateEquipmentMeterInput = z.input<typeof updateEquipmentMeterSchema>;
export type CreateMaintenanceLogInput = z.input<typeof createMaintenanceLogSchema>;
export type StartMaintenanceLogInput = z.input<typeof startMaintenanceLogSchema>;
export type CompleteMaintenanceLogInput = z.input<typeof completeMaintenanceLogSchema>;
export type RecordEquipmentPurchaseExpenseInput = z.input<
  typeof recordEquipmentPurchaseExpenseSchema
>;
export type RecordMaintenanceExpenseInput = z.input<typeof recordMaintenanceExpenseSchema>;
export type RecordEquipmentAssignmentExpenseInput = z.input<
  typeof recordEquipmentAssignmentExpenseSchema
>;
export type LinkTransactionToMaintenanceInput = z.input<
  typeof linkTransactionToMaintenanceSchema
>;