'use server';

import { revalidatePath } from 'next/cache';
import {
  AuthorizationError,
  hasPermission,
  requireAuth,
  requireRole,
  type ActiveSession,
} from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import {
  checkinEquipmentSchema,
  checkoutEquipmentSchema,
  completeMaintenanceLogSchema,
  createMaintenanceLogSchema,
  equipmentReasonSchema,
  linkTransactionToMaintenanceSchema,
  recordEquipmentAssignmentExpenseSchema,
  recordEquipmentPurchaseExpenseSchema,
  recordMaintenanceExpenseSchema,
  saveEquipmentAssetSchema,
  startMaintenanceLogSchema,
  updateEquipmentMeterSchema,
  updateEquipmentStatusSchema,
  type CheckinEquipmentInput,
  type CheckoutEquipmentInput,
  type CompleteMaintenanceLogInput,
  type CreateMaintenanceLogInput,
  type LinkTransactionToMaintenanceInput,
  type RecordEquipmentAssignmentExpenseInput,
  type RecordEquipmentPurchaseExpenseInput,
  type RecordMaintenanceExpenseInput,
  type SaveEquipmentAssetInput,
  type StartMaintenanceLogInput,
  type UpdateEquipmentMeterInput,
  type UpdateEquipmentStatusInput,
} from '@/lib/validations/equipment';
import type {
  EquipmentAssetRow,
  EquipmentAssignmentRow,
  EquipmentMaintenanceLogRow,
} from '@/types/equipment';

export interface EquipmentActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

function nullIfEmpty(value?: string): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed.length > 0 ? trimmed : null;
}

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof AuthorizationError) {
    return error.message;
  }
  if (error && typeof error === 'object') {
    const code = 'code' in error ? (error as { code?: unknown }).code : undefined;
    if (code === '23505') {
      return 'A record with that unique code or reference already exists.';
    }
    if ('message' in error) {
      const msg = (error as { message?: unknown }).message;
      if (typeof msg === 'string' && msg.trim().length > 0) {
        return msg;
      }
    }
  }
  return fallback;
}

function revalidateEquipment() {
  revalidatePath('/portal/equipment');
  revalidatePath('/portal/projects');
  revalidatePath('/portal/projects/[id]', 'page');
  revalidatePath('/portal/finance');
  revalidatePath('/portal/dashboard');
}

async function requireEquipmentAccess(): Promise<ActiveSession> {
  const session = await requireAuth();
  if (
    session.profile.role_code === 'CEO' ||
    (session.profile.role_code === 'ADMIN' &&
      hasPermission(session, 'equipment.manage'))
  ) {
    return session;
  }
  throw new AuthorizationError('Permission denied: equipment.manage required.', 403);
}

// --- ASSETS ---

export async function saveEquipmentAssetAction(
  input: SaveEquipmentAssetInput
): Promise<EquipmentActionResult<{ id: string; code: string }>> {
  try {
    await requireEquipmentAccess();
    const parsed = saveEquipmentAssetSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid equipment details.',
      };
    }

    const d = parsed.data;
    const supabase = await createClient();

    const commonFields = {
      name: d.name,
      category: d.category,
      make: nullIfEmpty(d.make),
      model: nullIfEmpty(d.model),
      serial_number: nullIfEmpty(d.serialNumber),
      registration_number: nullIfEmpty(d.registrationNumber),
      year_manufactured: d.yearManufactured ?? null,
      purchase_date: nullIfEmpty(d.purchaseDate),
      purchase_cost_ngn: d.purchaseCostNgn,
      vendor_id: nullIfEmpty(d.vendorId),
      condition: d.condition,
      home_location: nullIfEmpty(d.homeLocation),
      meter_unit: d.meterUnit,
      next_service_due_date: nullIfEmpty(d.nextServiceDueDate),
      next_service_due_meter:
        d.meterUnit === 'none' ? null : (d.nextServiceDueMeter ?? null),
      insurance_expiry_date: nullIfEmpty(d.insuranceExpiryDate),
      certification_expiry_date: nullIfEmpty(d.certificationExpiryDate),
      notes: nullIfEmpty(d.notes),
    };

    if (d.assetId) {
      // Protected lifecycle fields (status, current_project_id, meter_reading, last_service_*) are omitted
      const { data, error } = await supabase
        .from('equipment_assets')
        .update({
          ...commonFields,
          ...(d.assetCode ? { asset_code: d.assetCode.toUpperCase() } : {}),
        })
        .eq('id', d.assetId)
        .select('id, asset_code')
        .single();

      if (error) {
        return {
          ok: false,
          error: extractErrorMessage(error, 'Could not update equipment asset.'),
        };
      }

      const row = data as Pick<EquipmentAssetRow, 'id' | 'asset_code'>;
      await supabase.from('equipment_history').insert({
        equipment_id: row.id,
        event_type: 'asset_updated',
        summary: `Updated asset metadata for ${row.asset_code} (${d.name}).`,
      });

      if (d.purchaseCostNgn > 0) {
        const { error: fxError } = await supabase.rpc('record_equipment_purchase_expense', {
          p_equipment_id: row.id,
          p_amount_ngn: d.purchaseCostNgn,
          p_expense_status: 'pending_approval',
          p_transaction_date: nullIfEmpty(d.purchaseDate),
          p_payment_method: null,
          p_payment_reference: null,
          p_project_id: null,
          p_note: null,
        });
        if (fxError) {
          revalidateEquipment();
          return {
            ok: false,
            error: `Asset ${row.asset_code} updated, but Finance sync failed: ${fxError.message}`,
          };
        }
      }

      revalidateEquipment();
      return { ok: true, data: { id: row.id, code: row.asset_code } };
    }

    const { data, error } = await supabase
      .from('equipment_assets')
      .insert({
        ...commonFields,
        status: 'available',
        meter_reading: d.meterUnit === 'none' ? 0 : d.meterReading,
        ...(d.assetCode ? { asset_code: d.assetCode.toUpperCase() } : {}),
      })
      .select('id, asset_code')
      .single();

    if (error) {
      return {
        ok: false,
        error: extractErrorMessage(error, 'Could not register equipment asset.'),
      };
    }

    const row = data as Pick<EquipmentAssetRow, 'id' | 'asset_code'>;
    await supabase.from('equipment_history').insert({
      equipment_id: row.id,
      event_type: 'asset_created',
      summary: `Registered equipment asset ${row.asset_code} (${d.name}).`,
      metadata: {
        category: d.category,
        meter_unit: d.meterUnit,
        opening_meter: d.meterUnit === 'none' ? 0 : d.meterReading,
      },
    });

    if (d.purchaseCostNgn > 0) {
      const { error: fxError } = await supabase.rpc('record_equipment_purchase_expense', {
        p_equipment_id: row.id,
        p_amount_ngn: d.purchaseCostNgn,
        p_expense_status: 'pending_approval',
        p_transaction_date: nullIfEmpty(d.purchaseDate),
        p_payment_method: null,
        p_payment_reference: null,
        p_project_id: null,
        p_note: null,
      });
      if (fxError) {
        revalidateEquipment();
        return {
          ok: false,
          error: `Asset ${row.asset_code} registered, but Finance posting failed: ${fxError.message}`,
        };
      }
    }

    revalidateEquipment();
    return { ok: true, data: { id: row.id, code: row.asset_code } };
  } catch (error) {
    return {
      ok: false,
      error: extractErrorMessage(error, 'Could not save equipment asset.'),
    };
  }
}

export async function recordEquipmentPurchaseExpenseAction(
  input: RecordEquipmentPurchaseExpenseInput
): Promise<
  EquipmentActionResult<{
    assetCode: string;
    transactionId: string;
    txCode: string;
    status: string;
    amountNgn: number;
  }>
> {
  try {
    const session = await requireEquipmentAccess();
    const parsed = recordEquipmentPurchaseExpenseSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid purchase expense details.',
      };
    }

    const d = parsed.data;
    if (
      d.expenseStatus === 'paid' &&
      session.profile.role_code !== 'CEO' &&
      !hasPermission(session, 'finance.release_money')
    ) {
      return {
        ok: false,
        error:
          'Permission denied: CEO or finance.release_money required to record a paid equipment purchase.',
      };
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc('record_equipment_purchase_expense', {
      p_equipment_id: d.equipmentId,
      p_amount_ngn: d.amountNgn,
      p_expense_status: d.expenseStatus,
      p_transaction_date: nullIfEmpty(d.transactionDate),
      p_payment_method: d.expenseStatus === 'paid' ? (d.paymentMethod ?? null) : null,
      p_payment_reference:
        d.expenseStatus === 'paid' ? nullIfEmpty(d.paymentReference) : null,
      p_project_id: nullIfEmpty(d.projectId),
      p_note: nullIfEmpty(d.note),
    });

    if (error) {
      return {
        ok: false,
        error: extractErrorMessage(error, 'Could not record equipment purchase expense.'),
      };
    }

    const res = data as {
      asset_code?: string;
      transaction_id?: string;
      tx_code?: string;
      status?: string;
      amount_ngn?: number;
    } | null;

    revalidateEquipment();
    return {
      ok: true,
      data: {
        assetCode: res?.asset_code ?? 'ASSET',
        transactionId: res?.transaction_id ?? '',
        txCode: res?.tx_code ?? 'TXN',
        status: res?.status ?? d.expenseStatus,
        amountNgn: Number(res?.amount_ngn ?? d.amountNgn),
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: extractErrorMessage(error, 'Could not record equipment purchase expense.'),
    };
  }
}

export async function updateEquipmentStatusAction(
  input: UpdateEquipmentStatusInput
): Promise<EquipmentActionResult> {
  try {
    const session = await requireEquipmentAccess();
    const parsed = updateEquipmentStatusSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid status update.',
      };
    }

    const d = parsed.data;
    if (
      (d.status === 'retired' || d.status === 'disposed') &&
      session.profile.role_code !== 'CEO'
    ) {
      return {
        ok: false,
        error: 'Only the CEO can retire or dispose of equipment assets.',
      };
    }

    const supabase = await createClient();
    const { error } = await supabase.rpc('update_equipment_status', {
      p_equipment_id: d.equipmentId,
      p_status: d.status,
      p_condition: d.condition ?? null,
      p_reason: nullIfEmpty(d.reason),
    });

    if (error) {
      return {
        ok: false,
        error: extractErrorMessage(error, 'Could not update equipment status.'),
      };
    }

    revalidateEquipment();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: extractErrorMessage(error, 'Could not update equipment status.'),
    };
  }
}

export async function updateEquipmentMeterAction(
  input: UpdateEquipmentMeterInput
): Promise<EquipmentActionResult> {
  try {
    await requireEquipmentAccess();
    const parsed = updateEquipmentMeterSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid meter reading.',
      };
    }

    const d = parsed.data;
    const supabase = await createClient();
    const { error } = await supabase.rpc('update_equipment_meter', {
      p_equipment_id: d.equipmentId,
      p_meter_reading: d.meterReading,
      p_note: nullIfEmpty(d.note),
    });

    if (error) {
      return {
        ok: false,
        error: extractErrorMessage(error, 'Could not update meter reading.'),
      };
    }

    revalidateEquipment();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: extractErrorMessage(error, 'Could not update meter reading.'),
    };
  }
}

// --- ASSIGNMENTS (CHECKOUT / CHECK-IN) ---

export async function checkoutEquipmentAction(
  input: CheckoutEquipmentInput
): Promise<EquipmentActionResult<{ id: string; assignmentCode: string }>> {
  try {
    const session = await requireEquipmentAccess();
    const parsed = checkoutEquipmentSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid checkout details.',
      };
    }

    const d = parsed.data;
    const canPay =
      session.profile.role_code === 'CEO' ||
      hasPermission(session, 'finance.release_money');

    if (d.recordExpense && d.expenseStatus === 'paid' && !canPay) {
      return {
        ok: false,
        error:
          'Permission denied: CEO or finance.release_money required to record a paid mobilization expense.',
      };
    }

    const shouldRecord = d.recordExpense || d.mobilizationCostNgn > 0;
    const postStatus: 'pending_approval' | 'paid' =
      d.recordExpense && d.expenseStatus === 'paid' && d.paymentMethod && canPay
        ? 'paid'
        : 'pending_approval';

    const supabase = await createClient();
    const { data, error } = await supabase.rpc('checkout_equipment', {
      p_equipment_id: d.equipmentId,
      p_project_id: nullIfEmpty(d.projectId),
      p_custodian_profile_id: nullIfEmpty(d.custodianProfileId),
      p_custodian_name: nullIfEmpty(d.custodianName),
      p_site_location: nullIfEmpty(d.siteLocation),
      p_checked_out_date: nullIfEmpty(d.checkedOutDate),
      p_expected_return_date: nullIfEmpty(d.expectedReturnDate),
      p_checkout_condition: d.checkoutCondition ?? null,
      p_checkout_meter: d.checkoutMeter ?? null,
      p_purpose: nullIfEmpty(d.purpose),
      p_checkout_notes: nullIfEmpty(d.checkoutNotes),
      p_mobilization_cost_ngn: d.mobilizationCostNgn,
      p_record_expense: shouldRecord,
      p_expense_status: postStatus,
      p_payment_method: postStatus === 'paid' ? (d.paymentMethod ?? null) : null,
      p_payment_reference:
        postStatus === 'paid' ? nullIfEmpty(d.paymentReference) : null,
    });

    if (error) {
      return {
        ok: false,
        error: extractErrorMessage(error, 'Could not check out equipment.'),
      };
    }

    const row = data as Pick<EquipmentAssignmentRow, 'id' | 'assignment_code'>;
    if (d.mobilizationCostNgn > 0) {
      const { data: checkRow } = await supabase
        .from('equipment_assignments')
        .select('transaction_id')
        .eq('id', row.id)
        .maybeSingle();

      if (!checkRow?.transaction_id) {
        const { error: fxError } = await supabase.rpc('record_equipment_assignment_expense', {
          p_assignment_id: row.id,
          p_amount_ngn: d.mobilizationCostNgn,
          p_expense_status: postStatus,
          p_transaction_date: nullIfEmpty(d.checkedOutDate),
          p_payment_method: postStatus === 'paid' ? (d.paymentMethod ?? null) : null,
          p_payment_reference:
            postStatus === 'paid' ? nullIfEmpty(d.paymentReference) : null,
          p_note: nullIfEmpty(d.purpose),
        });
        if (fxError) {
          revalidateEquipment();
          return {
            ok: false,
            error: `Checked out (${row.assignment_code}), but Finance posting failed: ${fxError.message}`,
          };
        }
      }
    }

    revalidateEquipment();
    return { ok: true, data: { id: row.id, assignmentCode: row.assignment_code } };
  } catch (error) {
    return {
      ok: false,
      error: extractErrorMessage(error, 'Could not check out equipment.'),
    };
  }
}

export async function checkinEquipmentAction(
  input: CheckinEquipmentInput
): Promise<EquipmentActionResult<{ id: string; assignmentCode: string }>> {
  try {
    await requireEquipmentAccess();
    const parsed = checkinEquipmentSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid check-in details.',
      };
    }

    const d = parsed.data;
    const supabase = await createClient();
    const { data, error } = await supabase.rpc('checkin_equipment', {
      p_assignment_id: d.assignmentId,
      p_returned_date: nullIfEmpty(d.returnedDate),
      p_return_condition: d.returnCondition ?? null,
      p_return_meter: d.returnMeter ?? null,
      p_home_location: nullIfEmpty(d.homeLocation),
      p_return_notes: nullIfEmpty(d.returnNotes),
      p_send_to_maintenance: d.sendToMaintenance,
    });

    if (error) {
      return {
        ok: false,
        error: extractErrorMessage(error, 'Could not check in equipment.'),
      };
    }

    const row = data as Pick<EquipmentAssignmentRow, 'id' | 'assignment_code'>;
    revalidateEquipment();
    return { ok: true, data: { id: row.id, assignmentCode: row.assignment_code } };
  } catch (error) {
    return {
      ok: false,
      error: extractErrorMessage(error, 'Could not check in equipment.'),
    };
  }
}

export async function cancelEquipmentAssignmentAction(input: {
  id: string;
  reason: string;
}): Promise<EquipmentActionResult> {
  try {
    await requireEquipmentAccess();
    const parsed = equipmentReasonSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid cancellation input.',
      };
    }

    const supabase = await createClient();
    const { error } = await supabase.rpc('cancel_equipment_assignment', {
      p_assignment_id: parsed.data.id,
      p_reason: parsed.data.reason,
    });

    if (error) {
      return {
        ok: false,
        error: extractErrorMessage(error, 'Could not cancel assignment.'),
      };
    }

    revalidateEquipment();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: extractErrorMessage(error, 'Could not cancel assignment.'),
    };
  }
}

// --- MAINTENANCE LOGS ---

export async function createMaintenanceLogAction(
  input: CreateMaintenanceLogInput
): Promise<EquipmentActionResult<{ id: string; maintenanceCode: string }>> {
  try {
    const session = await requireEquipmentAccess();
    const parsed = createMaintenanceLogSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid maintenance log details.',
      };
    }

    const d = parsed.data;
    const canPay =
      session.profile.role_code === 'CEO' ||
      hasPermission(session, 'finance.release_money');

    if (d.recordExpense && d.expenseStatus === 'paid' && !canPay) {
      return {
        ok: false,
        error:
          'Permission denied: CEO or finance.release_money required to record a paid maintenance expense.',
      };
    }

    const shouldRecord = d.recordExpense || d.estimatedCostNgn > 0;
    const postStatus: 'pending_approval' | 'paid' =
      d.recordExpense && d.expenseStatus === 'paid' && d.paymentMethod && canPay
        ? 'paid'
        : 'pending_approval';

    const supabase = await createClient();
    const { data, error } = await supabase.rpc('create_maintenance_log', {
      p_equipment_id: d.equipmentId,
      p_maintenance_type: d.maintenanceType,
      p_title: d.title,
      p_description: nullIfEmpty(d.description),
      p_vendor_id: nullIfEmpty(d.vendorId),
      p_technician_name: nullIfEmpty(d.technicianName),
      p_scheduled_date: nullIfEmpty(d.scheduledDate),
      p_estimated_cost_ngn: d.estimatedCostNgn,
      p_start_immediately: d.startImmediately,
      p_notes: nullIfEmpty(d.notes),
      p_record_expense: shouldRecord,
      p_expense_status: postStatus,
      p_payment_method: postStatus === 'paid' ? (d.paymentMethod ?? null) : null,
      p_payment_reference:
        postStatus === 'paid' ? nullIfEmpty(d.paymentReference) : null,
    });

    if (error) {
      return {
        ok: false,
        error: extractErrorMessage(error, 'Could not create maintenance log.'),
      };
    }

    const row = data as Pick<EquipmentMaintenanceLogRow, 'id' | 'maintenance_code'>;
    if (d.estimatedCostNgn > 0) {
      const { data: checkRow } = await supabase
        .from('equipment_maintenance_logs')
        .select('transaction_id')
        .eq('id', row.id)
        .maybeSingle();

      if (!checkRow?.transaction_id) {
        const { error: fxError } = await supabase.rpc('record_maintenance_expense', {
          p_log_id: row.id,
          p_amount_ngn: d.estimatedCostNgn,
          p_expense_status: postStatus,
          p_transaction_date: nullIfEmpty(d.scheduledDate),
          p_payment_method: postStatus === 'paid' ? (d.paymentMethod ?? null) : null,
          p_payment_reference:
            postStatus === 'paid' ? nullIfEmpty(d.paymentReference) : null,
          p_note: nullIfEmpty(d.description) ?? nullIfEmpty(d.notes),
        });
        if (fxError) {
          revalidateEquipment();
          return {
            ok: false,
            error: `Maintenance ${row.maintenance_code} saved, but Finance posting failed: ${fxError.message}`,
          };
        }
      }
    }

    revalidateEquipment();
    return { ok: true, data: { id: row.id, maintenanceCode: row.maintenance_code } };
  } catch (error) {
    return {
      ok: false,
      error: extractErrorMessage(error, 'Could not create maintenance log.'),
    };
  }
}

export async function recordEquipmentAssignmentExpenseAction(
  input: RecordEquipmentAssignmentExpenseInput
): Promise<
  EquipmentActionResult<{
    assignmentCode: string;
    transactionId: string;
    txCode: string;
    status: string;
    amountNgn: number;
  }>
> {
  try {
    const session = await requireEquipmentAccess();
    const parsed = recordEquipmentAssignmentExpenseSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid mobilization expense details.',
      };
    }

    const d = parsed.data;
    if (
      d.expenseStatus === 'paid' &&
      session.profile.role_code !== 'CEO' &&
      !hasPermission(session, 'finance.release_money')
    ) {
      return {
        ok: false,
        error:
          'Permission denied: CEO or finance.release_money required to record a paid mobilization expense.',
      };
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc('record_equipment_assignment_expense', {
      p_assignment_id: d.assignmentId,
      p_amount_ngn: d.amountNgn,
      p_expense_status: d.expenseStatus,
      p_transaction_date: nullIfEmpty(d.transactionDate),
      p_payment_method: d.expenseStatus === 'paid' ? (d.paymentMethod ?? null) : null,
      p_payment_reference:
        d.expenseStatus === 'paid' ? nullIfEmpty(d.paymentReference) : null,
      p_note: nullIfEmpty(d.note),
    });

    if (error) {
      return {
        ok: false,
        error: extractErrorMessage(error, 'Could not record mobilization expense.'),
      };
    }

    const res = data as {
      assignment_code?: string;
      transaction_id?: string;
      tx_code?: string;
      status?: string;
      amount_ngn?: number;
    } | null;

    revalidateEquipment();
    return {
      ok: true,
      data: {
        assignmentCode: res?.assignment_code ?? 'EQA',
        transactionId: res?.transaction_id ?? '',
        txCode: res?.tx_code ?? 'TXN',
        status: res?.status ?? d.expenseStatus,
        amountNgn: Number(res?.amount_ngn ?? d.amountNgn),
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: extractErrorMessage(error, 'Could not record mobilization expense.'),
    };
  }
}

export async function recordMaintenanceExpenseAction(
  input: RecordMaintenanceExpenseInput
): Promise<
  EquipmentActionResult<{
    maintenanceCode: string;
    transactionId: string;
    txCode: string;
    status: string;
    amountNgn: number;
  }>
> {
  try {
    const session = await requireEquipmentAccess();
    const parsed = recordMaintenanceExpenseSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid maintenance expense details.',
      };
    }

    const d = parsed.data;
    if (
      d.expenseStatus === 'paid' &&
      session.profile.role_code !== 'CEO' &&
      !hasPermission(session, 'finance.release_money')
    ) {
      return {
        ok: false,
        error:
          'Permission denied: CEO or finance.release_money required to record a paid maintenance expense.',
      };
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc('record_maintenance_expense', {
      p_log_id: d.logId,
      p_amount_ngn: d.amountNgn,
      p_expense_status: d.expenseStatus,
      p_transaction_date: nullIfEmpty(d.transactionDate),
      p_payment_method: d.expenseStatus === 'paid' ? (d.paymentMethod ?? null) : null,
      p_payment_reference:
        d.expenseStatus === 'paid' ? nullIfEmpty(d.paymentReference) : null,
      p_note: nullIfEmpty(d.note),
    });

    if (error) {
      return {
        ok: false,
        error: extractErrorMessage(error, 'Could not record maintenance expense.'),
      };
    }

    const res = data as {
      maintenance_code?: string;
      transaction_id?: string;
      tx_code?: string;
      status?: string;
      amount_ngn?: number;
    } | null;

    revalidateEquipment();
    return {
      ok: true,
      data: {
        maintenanceCode: res?.maintenance_code ?? 'MNT',
        transactionId: res?.transaction_id ?? '',
        txCode: res?.tx_code ?? 'TXN',
        status: res?.status ?? d.expenseStatus,
        amountNgn: Number(res?.amount_ngn ?? d.amountNgn),
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: extractErrorMessage(error, 'Could not record maintenance expense.'),
    };
  }
}

export async function startMaintenanceLogAction(
  input: StartMaintenanceLogInput
): Promise<EquipmentActionResult> {
  try {
    await requireEquipmentAccess();
    const parsed = startMaintenanceLogSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid maintenance start input.',
      };
    }

    const supabase = await createClient();
    const { error } = await supabase.rpc('start_maintenance_log', {
      p_log_id: parsed.data.logId,
      p_started_date: nullIfEmpty(parsed.data.startedDate),
    });

    if (error) {
      return {
        ok: false,
        error: extractErrorMessage(error, 'Could not start maintenance log.'),
      };
    }

    revalidateEquipment();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: extractErrorMessage(error, 'Could not start maintenance log.'),
    };
  }
}

export async function completeMaintenanceLogAction(
  input: CompleteMaintenanceLogInput
): Promise<
  EquipmentActionResult<{
    maintenanceCode: string;
    txCode: string | null;
    assetStatus: string;
  }>
> {
  try {
    const session = await requireEquipmentAccess();
    const parsed = completeMaintenanceLogSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid completion details.',
      };
    }

    const d = parsed.data;
    if (
      d.recordExpense &&
      session.profile.role_code !== 'CEO' &&
      !hasPermission(session, 'finance.release_money')
    ) {
      return {
        ok: false,
        error:
          'Permission denied: CEO or finance.release_money required to record a paid maintenance expense.',
      };
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc('complete_maintenance_log', {
      p_log_id: d.logId,
      p_completed_date: nullIfEmpty(d.completedDate),
      p_meter_at_service: d.meterAtService ?? null,
      p_next_service_due_date: nullIfEmpty(d.nextServiceDueDate),
      p_next_service_due_meter: d.nextServiceDueMeter ?? null,
      p_actual_cost_ngn: d.actualCostNgn,
      p_downtime_hours: d.downtimeHours,
      p_parts_replaced: nullIfEmpty(d.partsReplaced),
      p_invoice_reference: nullIfEmpty(d.invoiceReference),
      p_new_condition: d.newCondition ?? null,
      p_restore_available: d.restoreAvailable,
      p_notes: nullIfEmpty(d.notes),
      p_record_expense: d.recordExpense,
      p_payment_method: d.recordExpense ? (d.paymentMethod ?? null) : null,
      p_payment_reference: d.recordExpense ? nullIfEmpty(d.paymentReference) : null,
    });

    if (error) {
      return {
        ok: false,
        error: extractErrorMessage(error, 'Could not complete maintenance log.'),
      };
    }

    const res = data as {
      maintenance_code?: string;
      tx_code?: string | null;
      asset_status?: string;
    } | null;

    let syncedTxCode = res?.tx_code ?? null;
    if (d.actualCostNgn > 0) {
      const postStatus: 'pending_approval' | 'paid' =
        d.recordExpense && d.paymentMethod ? 'paid' : 'pending_approval';
      const { data: fxData, error: fxError } = await supabase.rpc(
        'record_maintenance_expense',
        {
          p_log_id: d.logId,
          p_amount_ngn: d.actualCostNgn,
          p_expense_status: postStatus,
          p_transaction_date: nullIfEmpty(d.completedDate),
          p_payment_method: postStatus === 'paid' ? (d.paymentMethod ?? null) : null,
          p_payment_reference:
            postStatus === 'paid'
              ? nullIfEmpty(d.paymentReference) ?? nullIfEmpty(d.invoiceReference)
              : null,
          p_note: nullIfEmpty(d.notes),
        }
      );
      if (fxError) {
        revalidateEquipment();
        return {
          ok: false,
          error: `Maintenance ${res?.maintenance_code ?? d.logId} completed, but Finance sync failed: ${fxError.message}`,
        };
      }
      const fxRes = fxData as { tx_code?: string } | null;
      if (fxRes?.tx_code) syncedTxCode = fxRes.tx_code;
    }

    revalidateEquipment();
    return {
      ok: true,
      data: {
        maintenanceCode: res?.maintenance_code ?? 'MNT',
        txCode: syncedTxCode,
        assetStatus: res?.asset_status ?? 'available',
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: extractErrorMessage(error, 'Could not complete maintenance log.'),
    };
  }
}

export async function cancelMaintenanceLogAction(input: {
  id: string;
  reason: string;
}): Promise<EquipmentActionResult> {
  try {
    await requireEquipmentAccess();
    const parsed = equipmentReasonSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid cancellation input.',
      };
    }

    const supabase = await createClient();
    const { error } = await supabase.rpc('cancel_maintenance_log', {
      p_log_id: parsed.data.id,
      p_reason: parsed.data.reason,
    });

    if (error) {
      return {
        ok: false,
        error: extractErrorMessage(error, 'Could not cancel maintenance log.'),
      };
    }

    revalidateEquipment();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: extractErrorMessage(error, 'Could not cancel maintenance log.'),
    };
  }
}

export async function linkTransactionToMaintenanceAction(
  input: LinkTransactionToMaintenanceInput
): Promise<EquipmentActionResult<{ maintenanceCode: string; txCode: string }>> {
  try {
    await requireRole(['CEO']);
    const parsed = linkTransactionToMaintenanceSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid expense link details.',
      };
    }

    const d = parsed.data;
    const supabase = await createClient();
    const { data, error } = await supabase.rpc('link_transaction_to_maintenance', {
      p_log_id: d.logId,
      p_transaction_id: d.transactionId,
      p_note: nullIfEmpty(d.note),
    });

    if (error) {
      return {
        ok: false,
        error: extractErrorMessage(error, 'Could not link existing expense.'),
      };
    }

    const res = data as { maintenance_code?: string; tx_code?: string } | null;
    revalidateEquipment();
    return {
      ok: true,
      data: {
        maintenanceCode: res?.maintenance_code ?? 'MNT',
        txCode: res?.tx_code ?? 'TXN',
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: extractErrorMessage(error, 'Could not link existing expense.'),
    };
  }
}