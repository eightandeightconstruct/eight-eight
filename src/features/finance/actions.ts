'use server';

import { revalidatePath } from 'next/cache';
import type { PermissionKey } from '@/lib/permissions/catalog';
import {
  AuthorizationError,
  hasPermission,
  requireAuth,
  type ActiveSession,
} from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import {
  cancelExpenseRequestSchema,
  createExpenseRequestSchema,
  createTransactionSchema,
  deleteTransactionSchema,
  disburseExpenseRequestSchema,
  registerFinanceReceiptSchema,
  reviewExpenseRequestSchema,
  transitionTransactionSchema,
  updateExpenseRequestSchema,
} from '@/lib/validations/finance';
import type { UserRole } from '@/types/roles';

export interface FinanceActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

function getAuthError(err: unknown): string {
  if (err instanceof AuthorizationError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return 'Authentication or permission check failed.';
}

function normalizeOptional(value?: string): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function todayWatIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

async function requireAnyFinancePerm(
  allowedKeys: readonly PermissionKey[]
): Promise<ActiveSession> {
  const session = await requireAuth();
  if (session.profile.role_code === 'CEO') return session;
  if (session.profile.role_code !== 'ADMIN') {
    throw new AuthorizationError('You do not have access to Finance controls.', 403);
  }
  const ok = allowedKeys.some((key) => hasPermission(session, key));
  if (!ok) {
    throw new AuthorizationError(
      'Locked by CEO. Request the required Finance permission to perform this action.',
      403
    );
  }
  return session;
}

function revalidateFinancePaths() {
  revalidatePath('/portal/finance');
  revalidatePath('/portal/expenses');
  revalidatePath('/portal/equipment');
  revalidatePath('/portal/assignments');
  revalidatePath('/portal/assignments/[id]', 'page');
  revalidatePath('/portal/projects');
  revalidatePath('/portal/projects/[id]', 'page');
  revalidatePath('/portal/dashboard');
  revalidatePath('/portal/audit-logs');
}

async function recordHistory(
  entityType: 'transaction' | 'expense_request',
  entityId: string,
  actorId: string,
  actorRole: UserRole,
  action: string,
  fromStatus: string | null,
  toStatus: string | null,
  note: string | null
) {
  const supabase = await createClient();
  await supabase.from('finance_history').insert({
    entity_type: entityType,
    entity_id: entityId,
    actor_id: actorId,
    actor_role: actorRole,
    action,
    from_status: fromStatus,
    to_status: toStatus,
    note,
  });
}

// =========================================================================
// TRANSACTIONS (CEO + explicitly permitted ADMIN only)
// =========================================================================

export async function createTransactionAction(
  rawInput: unknown
): Promise<FinanceActionResult<{ id: string }>> {
  const parsed = createTransactionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid transaction details.',
    };
  }

  const v = parsed.data;
  let session: ActiveSession;
  try {
    if (v.mode === 'record_settled') {
      session =
        v.direction === 'expense'
          ? await requireAnyFinancePerm(['finance.release_money'])
          : await requireAnyFinancePerm([
              'finance.record_transaction',
              'finance.release_money',
            ]);
    } else {
      session =
        v.direction === 'expense'
          ? await requireAnyFinancePerm([
              'finance.prepare_transaction',
              'finance.record_expenses',
            ])
          : await requireAnyFinancePerm([
              'finance.prepare_transaction',
              'finance.record_transaction',
            ]);
    }
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  if (v.mode === 'record_settled' && !v.paymentMethod) {
    return {
      ok: false,
      error: 'Select a payment method when recording a settled transaction.',
    };
  }

  const isSettled = v.mode === 'record_settled';
  const nextStatus = isSettled ? 'paid' : v.mode;
  const nowIso = new Date().toISOString();

  // BEFORE INSERT trigger trg_default_fin_tx_parent_tag populates source_module,
  // source_ref_code, and source_record_id authoritatively from linked IDs.
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('financial_transactions')
    .insert({
      direction: v.direction,
      status: nextStatus,
      category: v.category,
      title: v.title,
      description: normalizeOptional(v.description),
      amount_ngn: v.amountNgn,
      transaction_date: v.transactionDate,
      counterparty: normalizeOptional(v.counterparty),
      payment_method: isSettled ? v.paymentMethod ?? null : null,
      payment_reference: isSettled ? normalizeOptional(v.paymentReference) : null,
      project_id: normalizeOptional(v.projectId),
      assignment_id: normalizeOptional(v.assignmentId),
      equipment_id: normalizeOptional(v.equipmentId),
      department_id: normalizeOptional(v.departmentId),
      created_by: session.userId,
      prepared_at: nowIso,
      ...(isSettled
        ? {
            paid_by: session.userId,
            paid_at: nowIso,
            paid_date: v.transactionDate,
            payment_note: normalizeOptional(v.paymentNote),
          }
        : {}),
    })
    .select('id')
    .single();

  if (error || !data) {
    return {
      ok: false,
      error: error
        ? `Could not save transaction (${error.code ?? 'error'}): ${error.message}`
        : 'Could not save transaction.',
    };
  }

  const id = data.id as string;
  await recordHistory(
    'transaction',
    id,
    session.userId,
    session.profile.role_code,
    isSettled ? 'recorded_settled' : nextStatus,
    null,
    nextStatus,
    normalizeOptional(v.paymentNote) ?? normalizeOptional(v.description)
  );

  revalidateFinancePaths();
  return { ok: true, data: { id } };
}

export async function transitionTransactionAction(
  rawInput: unknown
): Promise<FinanceActionResult> {
  const parsed = transitionTransactionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid transaction action.',
    };
  }

  const v = parsed.data;
  const supabase = await createClient();

  let session: ActiveSession;
  try {
    switch (v.action) {
      case 'submit':
        session = await requireAnyFinancePerm([
          'finance.prepare_transaction',
          'finance.record_expenses',
          'finance.manage_transactions',
        ]);
        break;
      case 'approve':
        session = await requireAnyFinancePerm(['finance.approve_payments']);
        break;
      case 'authorise':
        session = await requireAnyFinancePerm(['finance.authorise_payments']);
        break;
      case 'release_payment':
        session = await requireAnyFinancePerm([
          'finance.release_money',
          'finance.record_transaction',
        ]);
        break;
      case 'void':
        session = await requireAnyFinancePerm(['finance.manage_transactions']);
        break;
    }
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const { data: tx, error: loadErr } = await supabase
    .from('financial_transactions')
    .select('id, direction, status, created_by')
    .eq('id', v.transactionId)
    .maybeSingle();

  if (loadErr || !tx) {
    return { ok: false, error: 'Transaction not found or access denied.' };
  }

  const currentStatus = tx.status as string;
  const direction = tx.direction as 'income' | 'expense';
  const nowIso = new Date().toISOString();
  const note = normalizeOptional(v.note);

  let patch: Record<string, unknown> = {};
  let nextStatus = currentStatus;

  if (v.action === 'submit') {
    if (currentStatus !== 'draft') {
      return { ok: false, error: 'Only draft transactions can be submitted.' };
    }
    nextStatus = 'pending_approval';
    patch = { status: nextStatus, prepared_at: nowIso };
  } else if (v.action === 'approve') {
    if (currentStatus !== 'pending_approval') {
      return { ok: false, error: 'Only pending transactions can be approved.' };
    }
    nextStatus = 'approved';
    patch = {
      status: nextStatus,
      approved_by: session.userId,
      approved_at: nowIso,
      approval_note: note,
    };
  } else if (v.action === 'authorise') {
    if (currentStatus !== 'approved') {
      return { ok: false, error: 'Approve the transaction before authorising payment.' };
    }
    nextStatus = 'authorised';
    patch = {
      status: nextStatus,
      authorised_by: session.userId,
      authorised_at: nowIso,
      authorisation_note: note,
    };
  } else if (v.action === 'release_payment') {
    if (
      direction === 'expense' &&
      session.profile.role_code !== 'CEO' &&
      !hasPermission(session, 'finance.release_money')
    ) {
      return {
        ok: false,
        error: 'Permission required (finance.release_money) to disburse an expense.',
      };
    }
    if (currentStatus !== 'authorised' && !(direction === 'income' && currentStatus === 'approved')) {
      return {
        ok: false,
        error:
          direction === 'expense'
            ? 'Expense payment must be approved and authorised before money is released.'
            : 'Approve the income record before marking it settled.',
      };
    }
    if (!v.paymentMethod) {
      return { ok: false, error: 'Select the payment method used.' };
    }
    nextStatus = 'paid';
    patch = {
      status: nextStatus,
      payment_method: v.paymentMethod,
      payment_reference: normalizeOptional(v.paymentReference),
      paid_by: session.userId,
      paid_at: nowIso,
      paid_date: normalizeOptional(v.paidDate) ?? todayWatIso(),
      payment_note: note,
    };
  } else if (v.action === 'void') {
    if (currentStatus === 'voided') {
      return { ok: false, error: 'Transaction is already voided.' };
    }
    if (currentStatus === 'paid' && session.profile.role_code !== 'CEO') {
      return { ok: false, error: 'Only the CEO can void a paid transaction.' };
    }
    if (!note || note.length < 3) {
      return { ok: false, error: 'Provide a short reason before voiding.' };
    }
    nextStatus = 'voided';
    patch = {
      status: nextStatus,
      voided_by: session.userId,
      voided_at: nowIso,
      void_reason: note,
    };
  }

  const { data: updatedTx, error: updateErr } = await supabase
    .from('financial_transactions')
    .update(patch)
    .eq('id', v.transactionId)
    .eq('status', currentStatus)
    .select('id')
    .maybeSingle();

  if (updateErr) {
    return {
      ok: false,
      error: `Could not update transaction (${updateErr.code ?? 'error'}): ${updateErr.message}`,
    };
  }
  if (!updatedTx) {
    return {
      ok: false,
      error: 'Transaction status changed in another tab. Refresh and try again.',
    };
  }

  await recordHistory(
    'transaction',
    v.transactionId,
    session.userId,
    session.profile.role_code,
    v.action,
    currentStatus,
    nextStatus,
    note
  );

  revalidateFinancePaths();
  return { ok: true };
}

export async function deleteDraftTransactionAction(
  rawInput: unknown
): Promise<FinanceActionResult> {
  let session: ActiveSession;
  try {
    session = await requireAuth();
    if (session.profile.role_code !== 'CEO') {
      throw new AuthorizationError('Only the CEO can delete draft transactions.', 403);
    }
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = deleteTransactionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid transaction ID.' };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('financial_transactions')
    .delete()
    .eq('id', parsed.data.transactionId)
    .eq('status', 'draft');

  if (error) {
    return {
      ok: false,
      error: `Could not delete draft (${error.code ?? 'error'}): ${error.message}`,
    };
  }

  revalidateFinancePaths();
  return { ok: true };
}

// =========================================================================
// EXPENSE REQUESTS (Supervisors own requests + CEO / toggled-on ADMIN)
// =========================================================================

export async function createExpenseRequestAction(
  rawInput: unknown
): Promise<FinanceActionResult<{ id: string }>> {
  let session: ActiveSession;
  try {
    session = await requireAuth();
    if (
      session.profile.role_code === 'ADMIN' &&
      !hasPermission(session, 'finance.record_expenses') &&
      !hasPermission(session, 'finance.prepare_transaction') &&
      !hasPermission(session, 'finance.approve_expense_requests')
    ) {
      throw new AuthorizationError(
        'Locked by CEO. Expense access requires explicit Finance permission.',
        403
      );
    }
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = createExpenseRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid expense request details.',
    };
  }

  const v = parsed.data;
  const nextStatus = v.saveAsDraft ? 'draft' : 'submitted';
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('expense_requests')
    .insert({
      title: v.title,
      category: v.category,
      description: v.description,
      amount_ngn: v.amountNgn,
      needed_by_date: v.neededByDate,
      project_id: normalizeOptional(v.projectId),
      assignment_id: normalizeOptional(v.assignmentId),
      department_id: normalizeOptional(v.departmentId),
      payee_name: normalizeOptional(v.payeeName),
      payment_details: normalizeOptional(v.paymentDetails),
      status: nextStatus,
      requested_by: session.userId,
      submitted_at: nextStatus === 'submitted' ? new Date().toISOString() : null,
    })
    .select('id')
    .single();

  if (error || !data) {
    return {
      ok: false,
      error: error
        ? `Could not save expense request (${error.code ?? 'error'}): ${error.message}`
        : 'Could not save expense request.',
    };
  }

  const id = data.id as string;
  await recordHistory(
    'expense_request',
    id,
    session.userId,
    session.profile.role_code,
    nextStatus === 'draft' ? 'created_draft' : 'submitted',
    null,
    nextStatus,
    null
  );

  revalidateFinancePaths();
  return { ok: true, data: { id } };
}

export async function updateExpenseRequestAction(
  rawInput: unknown
): Promise<FinanceActionResult> {
  let session: ActiveSession;
  try {
    session = await requireAuth();
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = updateExpenseRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid request update.',
    };
  }

  const v = parsed.data;
  const supabase = await createClient();
  const { data: existing } = await supabase
    .from('expense_requests')
    .select('id, requested_by, status')
    .eq('id', v.requestId)
    .maybeSingle();

  if (!existing || existing.requested_by !== session.userId) {
    return { ok: false, error: 'Expense request not found.' };
  }

  if (existing.status !== 'draft' && existing.status !== 'returned') {
    return { ok: false, error: 'Only draft or returned requests can be edited.' };
  }

  const nextStatus = v.submitNow ? 'submitted' : (existing.status as string);
  const { error } = await supabase
    .from('expense_requests')
    .update({
      title: v.title,
      category: v.category,
      description: v.description,
      amount_ngn: v.amountNgn,
      needed_by_date: v.neededByDate,
      project_id: normalizeOptional(v.projectId),
      assignment_id: normalizeOptional(v.assignmentId),
      department_id: normalizeOptional(v.departmentId),
      payee_name: normalizeOptional(v.payeeName),
      payment_details: normalizeOptional(v.paymentDetails),
      status: nextStatus,
      ...(v.submitNow ? { submitted_at: new Date().toISOString() } : {}),
    })
    .eq('id', v.requestId)
    .eq('requested_by', session.userId);

  if (error) {
    return {
      ok: false,
      error: `Could not update request (${error.code ?? 'error'}): ${error.message}`,
    };
  }

  await recordHistory(
    'expense_request',
    v.requestId,
    session.userId,
    session.profile.role_code,
    v.submitNow ? 'resubmitted' : 'updated',
    existing.status as string,
    nextStatus,
    null
  );

  revalidateFinancePaths();
  return { ok: true };
}

export async function cancelExpenseRequestAction(
  rawInput: unknown
): Promise<FinanceActionResult> {
  let session: ActiveSession;
  try {
    session = await requireAuth();
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = cancelExpenseRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid request ID.' };
  }

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from('expense_requests')
    .select('id, requested_by, status')
    .eq('id', parsed.data.requestId)
    .maybeSingle();

  if (
    !existing ||
    (existing.requested_by !== session.userId && session.profile.role_code !== 'CEO')
  ) {
    return { ok: false, error: 'Expense request not found.' };
  }

  if (
    existing.status !== 'draft' &&
    existing.status !== 'submitted' &&
    existing.status !== 'returned'
  ) {
    return { ok: false, error: 'Approved or paid requests cannot be cancelled here.' };
  }

  const { data: updatedReq, error } = await supabase
    .from('expense_requests')
    .update({ status: 'cancelled' })
    .eq('id', parsed.data.requestId)
    .eq('status', existing.status as string)
    .select('id')
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: `Could not cancel request (${error.code ?? 'error'}): ${error.message}`,
    };
  }
  if (!updatedReq) {
    return {
      ok: false,
      error: 'Request status changed already. Refresh and try again.',
    };
  }

  await recordHistory(
    'expense_request',
    parsed.data.requestId,
    session.userId,
    session.profile.role_code,
    'cancelled',
    existing.status as string,
    'cancelled',
    null
  );

  revalidateFinancePaths();
  return { ok: true };
}

export async function reviewExpenseRequestAction(
  rawInput: unknown
): Promise<FinanceActionResult> {
  let session: ActiveSession;
  try {
    session = await requireAnyFinancePerm(['finance.approve_expense_requests']);
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = reviewExpenseRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid review input.',
    };
  }

  const v = parsed.data;
  const note = normalizeOptional(v.reviewNote);

  if ((v.decision === 'return' || v.decision === 'reject') && (!note || note.length < 3)) {
    return {
      ok: false,
      error: 'Add a short note explaining why the request is being returned or rejected.',
    };
  }

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from('expense_requests')
    .select('id, status, amount_ngn')
    .eq('id', v.requestId)
    .maybeSingle();

  if (!existing) {
    return { ok: false, error: 'Expense request not found.' };
  }

  if (existing.status !== 'submitted') {
    return { ok: false, error: 'Only submitted requests can be reviewed.' };
  }

  const nextStatus =
    v.decision === 'approve'
      ? 'approved'
      : v.decision === 'return'
        ? 'returned'
        : 'rejected';

  const { data: reviewedReq, error } = await supabase
    .from('expense_requests')
    .update({
      status: nextStatus,
      approved_amount_ngn:
        v.decision === 'approve'
          ? (v.approvedAmountNgn ?? Number(existing.amount_ngn))
          : null,
      reviewed_by: session.userId,
      reviewed_at: new Date().toISOString(),
      review_note: note,
    })
    .eq('id', v.requestId)
    .eq('status', 'submitted')
    .select('id')
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      error: `Could not review request (${error.code ?? 'error'}): ${error.message}`,
    };
  }
  if (!reviewedReq) {
    return {
      ok: false,
      error: 'Request was already reviewed. Refresh and try again.',
    };
  }

  await recordHistory(
    'expense_request',
    v.requestId,
    session.userId,
    session.profile.role_code,
    v.decision,
    'submitted',
    nextStatus,
    note
  );

  revalidateFinancePaths();
  return { ok: true };
}

export async function disburseExpenseRequestAction(
  rawInput: unknown
): Promise<FinanceActionResult<{ transactionId: string }>> {
  try {
    await requireAnyFinancePerm(['finance.release_money']);
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = disburseExpenseRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid payment details.',
    };
  }

  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('disburse_expense_request', {
    p_request_id: v.requestId,
    p_payment_method: v.paymentMethod,
    p_payment_reference: normalizeOptional(v.paymentReference),
    p_paid_date: normalizeOptional(v.paidDate),
    p_payment_note: normalizeOptional(v.paymentNote),
  });

  if (error) {
    return {
      ok: false,
      error: `Could not release payment (${error.code ?? 'error'}): ${error.message}`,
    };
  }

  const row = Array.isArray(data) ? data[0] : data;
  const transactionId =
    row && typeof row === 'object' && 'transaction_id' in row
      ? String((row as { transaction_id: string }).transaction_id)
      : '';

  revalidateFinancePaths();
  return { ok: true, data: { transactionId } };
}

export async function registerFinanceReceiptAction(
  rawInput: unknown
): Promise<FinanceActionResult> {
  let session: ActiveSession;
  try {
    session = await requireAuth();
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = registerFinanceReceiptSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: 'Invalid receipt details.' };
  }

  const v = parsed.data;
  const expectedPrefix =
    v.entityType === 'transaction'
      ? `transactions/${v.entityId}/`
      : `expense-requests/${v.entityId}/`;

  if (
    !v.storagePath.startsWith(expectedPrefix) ||
    v.storagePath.includes('..') ||
    v.storagePath.includes('\\')
  ) {
    return { ok: false, error: 'Invalid receipt storage path.' };
  }

  const supabase = await createClient();
  const isCeo = session.profile.role_code === 'CEO';

  if (v.entityType === 'transaction') {
    const { data: txRow } = await supabase
      .from('financial_transactions')
      .select('id, created_by')
      .eq('id', v.entityId)
      .maybeSingle();
    if (!txRow) return { ok: false, error: 'Transaction not found.' };
    const allowed =
      isCeo ||
      txRow.created_by === session.userId ||
      (session.profile.role_code === 'ADMIN' &&
        (hasPermission(session, 'finance.prepare_transaction') ||
          hasPermission(session, 'finance.record_expenses') ||
          hasPermission(session, 'finance.record_transaction') ||
          hasPermission(session, 'finance.manage_transactions') ||
          hasPermission(session, 'finance.release_money')));
    if (!allowed) return { ok: false, error: 'Not authorized to attach a receipt here.' };
  } else {
    const { data: reqRow } = await supabase
      .from('expense_requests')
      .select('id, requested_by')
      .eq('id', v.entityId)
      .maybeSingle();
    if (!reqRow) return { ok: false, error: 'Expense request not found.' };
    const allowed =
      isCeo ||
      reqRow.requested_by === session.userId ||
      (session.profile.role_code === 'ADMIN' &&
        (hasPermission(session, 'finance.approve_expense_requests') ||
          hasPermission(session, 'finance.release_money')));
    if (!allowed) return { ok: false, error: 'Not authorized to attach a receipt here.' };
  }

  const table =
    v.entityType === 'transaction' ? 'financial_transactions' : 'expense_requests';

  const { error } = await supabase
    .from(table)
    .update({
      receipt_path: v.storagePath,
      receipt_name: v.fileName,
    })
    .eq('id', v.entityId);

  if (error) {
    return {
      ok: false,
      error: `Could not attach receipt (${error.code ?? 'error'}): ${error.message}`,
    };
  }

  revalidateFinancePaths();
  return { ok: true };
}