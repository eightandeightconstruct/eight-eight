'use server';

import { revalidatePath } from 'next/cache';
import type { z } from 'zod';
import { computeDocumentTotals } from '@/lib/document-utils';
import type { PermissionKey } from '@/lib/permissions/catalog';
import {
  AuthorizationError,
  hasPermission,
  requireAuth,
  requireRole,
  type ActiveSession,
} from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import {
  companyBillingSettingsSchema,
  docIdSchema,
  generateReceiptSchema,
  linkTransactionToInvoiceSchema,
  recordInvoicePaymentSchema,
  saveInvoiceDraftSchema,
  saveQuotationDraftSchema,
  updateQuotationStatusSchema,
  voidDocSchema,
} from '@/lib/validations/documents';
import type {
  CompanyBillingSettingsRow,
  InvoiceRow,
  PaymentReceiptRow,
  QuotationStatus,
} from '@/types/documents';
import type { UserRole } from '@/types/roles';

export interface DocumentActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

const SETTINGS_ENTITY_ID = '00000000-0000-0000-0000-000000000001';

const ALLOWED_QUOTATION_TRANSITIONS: Record<
  QuotationStatus,
  readonly QuotationStatus[]
> = {
  draft: ['sent', 'cancelled'],
  sent: ['accepted', 'declined', 'expired', 'cancelled'],
  accepted: ['cancelled'],
  expired: ['sent', 'cancelled'],
  declined: [],
  converted: [],
  cancelled: [],
};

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

async function requireDocPerm(key: PermissionKey): Promise<ActiveSession> {
  const session = await requireAuth();
  if (session.profile.role_code === 'CEO') return session;
  if (session.profile.role_code !== 'ADMIN') {
    throw new AuthorizationError(
      'You do not have access to Invoices & Quotations.',
      403
    );
  }
  if (!hasPermission(session, key)) {
    throw new AuthorizationError(
      `Locked by CEO. Missing required permission: ${key}.`,
      403
    );
  }
  return session;
}

async function requirePaymentRecordPerm(): Promise<ActiveSession> {
  const session = await requireAuth();
  if (session.profile.role_code === 'CEO') return session;
  if (session.profile.role_code !== 'ADMIN') {
    throw new AuthorizationError(
      'You do not have permission to record invoice payments.',
      403
    );
  }
  if (
    !hasPermission(session, 'finance.record_transaction') &&
    !hasPermission(session, 'finance.release_money')
  ) {
    throw new AuthorizationError(
      'Locked by CEO. Requires finance.record_transaction or finance.release_money.',
      403
    );
  }
  return session;
}

function revalidateBillingPaths() {
  revalidatePath('/portal/invoices');
  revalidatePath('/portal/invoices/[id]/print', 'page');
  revalidatePath('/portal/settings');
  revalidatePath('/portal/settings/billing');
  revalidatePath('/portal/finance');
  revalidatePath('/portal/projects');
  revalidatePath('/portal/projects/[id]', 'page');
  revalidatePath('/portal/dashboard');
  revalidatePath('/portal/audit-logs');
  revalidatePath('/portal/inquiries');
}

async function recordBillingHistory(
  entityType: 'settings' | 'quotation' | 'invoice' | 'receipt',
  entityId: string,
  actorId: string,
  actorRole: UserRole,
  action: string,
  fromStatus: string | null,
  toStatus: string | null,
  note: string | null
) {
  try {
    const supabase = await createClient();
    await supabase.from('billing_history').insert({
      entity_type: entityType,
      entity_id: entityId,
      actor_id: actorId,
      actor_role: actorRole,
      action,
      from_status: fromStatus,
      to_status: toStatus,
      note,
    });
  } catch {
    // Non-blocking audit write
  }
}

async function loadDefaultCurrency(): Promise<string> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('company_billing_settings')
    .select('default_currency')
    .eq('id', 1)
    .maybeSingle();
  const cur = (data as { default_currency?: string } | null)?.default_currency;
  return cur && cur.trim().length >= 3 ? cur.trim().toUpperCase() : 'NGN';
}

// 1. Company Billing Settings (CEO only)
export async function updateCompanyBillingSettingsAction(
  input: z.infer<typeof companyBillingSettingsSchema>
): Promise<DocumentActionResult<CompanyBillingSettingsRow>> {
  let session: ActiveSession;
  try {
    session = await requireRole(['CEO']);
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = companyBillingSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid billing settings.',
    };
  }

  const d = parsed.data;
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('company_billing_settings')
    .upsert(
      {
        id: 1,
        company_name: d.companyName,
        tagline: normalizeOptional(d.tagline) ?? '',
        rc_number: normalizeOptional(d.rcNumber) ?? '',
        tax_id: normalizeOptional(d.taxId) ?? '',
        address: normalizeOptional(d.address) ?? '',
        phone: normalizeOptional(d.phone) ?? '',
        email: normalizeOptional(d.email) ?? '',
        website: normalizeOptional(d.website) ?? '',
        bank_name: normalizeOptional(d.bankName) ?? '',
        account_name: normalizeOptional(d.accountName) ?? '',
        account_number: normalizeOptional(d.accountNumber) ?? '',
        sort_code: normalizeOptional(d.sortCode) ?? '',
        default_currency: d.defaultCurrency.toUpperCase(),
        default_vat_rate: d.defaultVatRate,
        default_payment_terms: normalizeOptional(d.defaultPaymentTerms) ?? '',
        default_footer_note: normalizeOptional(d.defaultFooterNote) ?? '',
        default_signatory_name: normalizeOptional(d.defaultSignatoryName) ?? '',
        default_signatory_title: normalizeOptional(d.defaultSignatoryTitle) ?? '',
        updated_by: session.userId,
      },
      { onConflict: 'id' }
    )
    .select('*')
    .single();

  if (error || !data) {
    return {
      ok: false,
      error: error?.message ?? 'Could not save company billing settings.',
    };
  }

  await recordBillingHistory(
    'settings',
    SETTINGS_ENTITY_ID,
    session.userId,
    session.profile.role_code,
    'updated_billing_settings',
    null,
    null,
    `Updated defaults for ${d.companyName}`
  );

  revalidateBillingPaths();
  return { ok: true, data: data as CompanyBillingSettingsRow };
}

// 2. Quotations: Create or Edit Draft
export async function saveQuotationDraftAction(
  input: z.infer<typeof saveQuotationDraftSchema>
): Promise<DocumentActionResult<{ id: string; code: string }>> {
  let session: ActiveSession;
  try {
    session = await requireDocPerm('documents.generate_quotations');
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = saveQuotationDraftSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid quotation details.',
    };
  }

  const d = parsed.data;
  const totals = computeDocumentTotals(d.items, d.discountNgn, d.vatRate);
  if (d.discountNgn > totals.subtotal) {
    return {
      ok: false,
      error: 'Discount cannot exceed the line-item subtotal.',
    };
  }

  const supabase = await createClient();
  const headerPayload = {
    title: d.title,
    client_name: d.clientName,
    client_company: normalizeOptional(d.clientCompany),
    client_email: normalizeOptional(d.clientEmail),
    client_phone: normalizeOptional(d.clientPhone),
    client_address: normalizeOptional(d.clientAddress),
    project_id: normalizeOptional(d.projectId),
    quotation_request_id: normalizeOptional(d.quotationRequestId),
    issue_date: d.issueDate,
    valid_until: normalizeOptional(d.validUntil),
    seller_name: d.sellerName,
    seller_tagline: normalizeOptional(d.sellerTagline),
    seller_rc_number: normalizeOptional(d.sellerRcNumber),
    seller_tax_id: normalizeOptional(d.sellerTaxId),
    seller_address: normalizeOptional(d.sellerAddress),
    seller_phone: normalizeOptional(d.sellerPhone),
    seller_email: normalizeOptional(d.sellerEmail),
    seller_website: normalizeOptional(d.sellerWebsite),
    bank_name: normalizeOptional(d.bankName),
    bank_account_name: normalizeOptional(d.bankAccountName),
    bank_account_number: normalizeOptional(d.bankAccountNumber),
    bank_sort_code: normalizeOptional(d.bankSortCode),
    signatory_name: normalizeOptional(d.signatoryName),
    signatory_title: normalizeOptional(d.signatoryTitle),
    discount_ngn: d.discountNgn,
    vat_rate: d.vatRate,
    terms_and_conditions: normalizeOptional(d.termsAndConditions),
    notes: normalizeOptional(d.notes),
  };

  const existingId = normalizeOptional(d.quotationId);
  let quotationId: string;
  let quoteCode: string;
  let previousItemIds: string[] = [];

  if (existingId) {
    const { data: existing, error: fetchErr } = await supabase
      .from('quotations')
      .select('id, quote_code, status')
      .eq('id', existingId)
      .maybeSingle();

    if (fetchErr || !existing) {
      return { ok: false, error: 'Quotation not found.' };
    }
    if (existing.status !== 'draft') {
      return {
        ok: false,
        error: 'Only Draft quotations can be edited. Create a new draft instead.',
      };
    }

    const { data: oldItems } = await supabase
      .from('quotation_items')
      .select('id')
      .eq('quotation_id', existingId);
    previousItemIds = (oldItems ?? []).map((r) => (r as { id: string }).id);

    const { error: updErr } = await supabase
      .from('quotations')
      .update(headerPayload)
      .eq('id', existingId)
      .eq('status', 'draft');

    if (updErr) {
      return { ok: false, error: updErr.message };
    }

    quotationId = existing.id as string;
    quoteCode = existing.quote_code as string;
  } else {
    const currency = await loadDefaultCurrency();
    const { data: created, error: insErr } = await supabase
      .from('quotations')
      .insert({
        ...headerPayload,
        status: 'draft',
        currency,
        created_by: session.userId,
      })
      .select('id, quote_code')
      .single();

    if (insErr || !created) {
      return {
        ok: false,
        error: insErr?.message ?? 'Could not create quotation draft.',
      };
    }

    quotationId = created.id as string;
    quoteCode = created.quote_code as string;
  }

  const newItemRows = d.items.map((item, index) => ({
    quotation_id: quotationId,
    sort_order: index,
    description: item.description,
    unit: item.unit,
    quantity: item.quantity,
    unit_price_ngn: item.unitPriceNgn,
  }));

  const { error: itemsErr } = await supabase
    .from('quotation_items')
    .insert(newItemRows);

  if (itemsErr) {
    if (!existingId) {
      await supabase.from('quotations').delete().eq('id', quotationId);
    }
    return { ok: false, error: itemsErr.message };
  }

  if (previousItemIds.length > 0) {
    const { error: delOldErr } = await supabase
      .from('quotation_items')
      .delete()
      .eq('quotation_id', quotationId)
      .in('id', previousItemIds);

    if (delOldErr) {
      return {
        ok: false,
        error: `New items saved, but removing old lines failed: ${delOldErr.message}`,
      };
    }
  }

  await recordBillingHistory(
    'quotation',
    quotationId,
    session.userId,
    session.profile.role_code,
    existingId ? 'updated_draft' : 'created_draft',
    existingId ? 'draft' : null,
    'draft',
    `${quoteCode} — ${d.items.length} line item(s)`
  );

  revalidateBillingPaths();
  return { ok: true, data: { id: quotationId, code: quoteCode } };
}

// 3. Quotations: Status Transition
export async function updateQuotationStatusAction(
  input: z.infer<typeof updateQuotationStatusSchema>
): Promise<DocumentActionResult<{ id: string; status: QuotationStatus }>> {
  let session: ActiveSession;
  try {
    session = await requireDocPerm('documents.generate_quotations');
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = updateQuotationStatusSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid quotation status update.',
    };
  }

  const d = parsed.data;
  const supabase = await createClient();

  const { data: existing, error: fetchErr } = await supabase
    .from('quotations')
    .select('id, quote_code, status, total_ngn')
    .eq('id', d.quotationId)
    .maybeSingle();

  if (fetchErr || !existing) {
    return { ok: false, error: 'Quotation not found.' };
  }

  const currentStatus = existing.status as QuotationStatus;
  if (!ALLOWED_QUOTATION_TRANSITIONS[currentStatus].includes(d.status)) {
    return {
      ok: false,
      error: `Cannot move quotation from "${currentStatus}" to "${d.status}".`,
    };
  }

  if (d.status === 'sent') {
    const { count } = await supabase
      .from('quotation_items')
      .select('id', { count: 'exact', head: true })
      .eq('quotation_id', d.quotationId);

    if (!count || count < 1) {
      return {
        ok: false,
        error: 'Add at least one line item before marking a quotation as Sent.',
      };
    }
    if (Number(existing.total_ngn ?? 0) <= 0) {
      return {
        ok: false,
        error: 'Quotation total must be greater than zero before sending.',
      };
    }
  }

  // Update status only so non-draft immutable header checks pass cleanly
  const { error: updErr } = await supabase
    .from('quotations')
    .update({ status: d.status })
    .eq('id', d.quotationId);

  if (updErr) {
    return { ok: false, error: updErr.message };
  }

  await recordBillingHistory(
    'quotation',
    d.quotationId,
    session.userId,
    session.profile.role_code,
    `status_${d.status}`,
    currentStatus,
    d.status,
    normalizeOptional(d.note) ?? `${existing.quote_code} marked ${d.status}`
  );

  revalidateBillingPaths();
  return { ok: true, data: { id: d.quotationId, status: d.status } };
}

// 4. Quotations: Delete Draft
export async function deleteDraftQuotationAction(
  input: z.infer<typeof docIdSchema>
): Promise<DocumentActionResult> {
  let session: ActiveSession;
  try {
    session = await requireDocPerm('documents.generate_quotations');
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = docIdSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid ID.' };
  }

  const supabase = await createClient();
  const { data: existing, error: fetchErr } = await supabase
    .from('quotations')
    .select('id, quote_code, status')
    .eq('id', parsed.data.id)
    .maybeSingle();

  if (fetchErr || !existing) {
    return { ok: false, error: 'Quotation not found.' };
  }
  if (existing.status !== 'draft') {
    return { ok: false, error: 'Only Draft quotations can be deleted.' };
  }

  const { error: delErr } = await supabase
    .from('quotations')
    .delete()
    .eq('id', parsed.data.id)
    .eq('status', 'draft');

  if (delErr) {
    return { ok: false, error: delErr.message };
  }

  await recordBillingHistory(
    'quotation',
    parsed.data.id,
    session.userId,
    session.profile.role_code,
    'deleted_draft',
    'draft',
    null,
    `Deleted draft ${existing.quote_code}`
  );

  revalidateBillingPaths();
  return { ok: true };
}

// 5. Quotations: Convert to Draft Invoice (CEO still issues)
export async function convertQuotationToInvoiceAction(
  input: z.infer<typeof docIdSchema>
): Promise<DocumentActionResult<{ id: string; code: string }>> {
  try {
    await requireDocPerm('documents.generate_invoices');
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = docIdSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid ID.' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('convert_quotation_to_invoice', {
    p_quotation_id: parsed.data.id,
  });

  if (error || !data) {
    return {
      ok: false,
      error: error?.message ?? 'Could not convert quotation to invoice.',
    };
  }

  const inv = data as InvoiceRow;
  revalidateBillingPaths();
  return { ok: true, data: { id: inv.id, code: inv.invoice_code } };
}

// 6. Invoices: Create or Edit Draft
export async function saveInvoiceDraftAction(
  input: z.infer<typeof saveInvoiceDraftSchema>
): Promise<DocumentActionResult<{ id: string; code: string }>> {
  let session: ActiveSession;
  try {
    session = await requireDocPerm('documents.generate_invoices');
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = saveInvoiceDraftSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid invoice details.',
    };
  }

  const d = parsed.data;
  const totals = computeDocumentTotals(d.items, d.discountNgn, d.vatRate);
  if (d.discountNgn > totals.subtotal) {
    return {
      ok: false,
      error: 'Discount cannot exceed the line-item subtotal.',
    };
  }

  const supabase = await createClient();
  const headerPayload = {
    title: d.title,
    client_name: d.clientName,
    client_company: normalizeOptional(d.clientCompany),
    client_email: normalizeOptional(d.clientEmail),
    client_phone: normalizeOptional(d.clientPhone),
    client_address: normalizeOptional(d.clientAddress),
    project_id: normalizeOptional(d.projectId),
    issue_date: d.issueDate,
    due_date: normalizeOptional(d.dueDate),
    seller_name: d.sellerName,
    seller_tagline: normalizeOptional(d.sellerTagline),
    seller_rc_number: normalizeOptional(d.sellerRcNumber),
    seller_tax_id: normalizeOptional(d.sellerTaxId),
    seller_address: normalizeOptional(d.sellerAddress),
    seller_phone: normalizeOptional(d.sellerPhone),
    seller_email: normalizeOptional(d.sellerEmail),
    seller_website: normalizeOptional(d.sellerWebsite),
    bank_name: normalizeOptional(d.bankName),
    bank_account_name: normalizeOptional(d.bankAccountName),
    bank_account_number: normalizeOptional(d.bankAccountNumber),
    bank_sort_code: normalizeOptional(d.bankSortCode),
    signatory_name: normalizeOptional(d.signatoryName),
    signatory_title: normalizeOptional(d.signatoryTitle),
    discount_ngn: d.discountNgn,
    vat_rate: d.vatRate,
    payment_terms: normalizeOptional(d.paymentTerms),
    notes: normalizeOptional(d.notes),
  };

  const existingId = normalizeOptional(d.invoiceId);
  let invoiceId: string;
  let invoiceCode: string;
  let previousItemIds: string[] = [];

  if (existingId) {
    const { data: existing, error: fetchErr } = await supabase
      .from('invoices')
      .select('id, invoice_code, status')
      .eq('id', existingId)
      .maybeSingle();

    if (fetchErr || !existing) {
      return { ok: false, error: 'Invoice not found.' };
    }
    if (existing.status !== 'draft') {
      return {
        ok: false,
        error: 'Issued or settled invoices are locked and cannot be edited.',
      };
    }

    const { data: oldItems } = await supabase
      .from('invoice_items')
      .select('id')
      .eq('invoice_id', existingId);
    previousItemIds = (oldItems ?? []).map((r) => (r as { id: string }).id);

    const { error: updErr } = await supabase
      .from('invoices')
      .update(headerPayload)
      .eq('id', existingId)
      .eq('status', 'draft');

    if (updErr) {
      return { ok: false, error: updErr.message };
    }

    invoiceId = existing.id as string;
    invoiceCode = existing.invoice_code as string;
  } else {
    const currency = await loadDefaultCurrency();
    const { data: created, error: insErr } = await supabase
      .from('invoices')
      .insert({
        ...headerPayload,
        status: 'draft',
        currency,
        created_by: session.userId,
      })
      .select('id, invoice_code')
      .single();

    if (insErr || !created) {
      return {
        ok: false,
        error: insErr?.message ?? 'Could not create invoice draft.',
      };
    }

    invoiceId = created.id as string;
    invoiceCode = created.invoice_code as string;
  }

  const newItemRows = d.items.map((item, index) => ({
    invoice_id: invoiceId,
    sort_order: index,
    description: item.description,
    unit: item.unit,
    quantity: item.quantity,
    unit_price_ngn: item.unitPriceNgn,
  }));

  const { error: itemsErr } = await supabase
    .from('invoice_items')
    .insert(newItemRows);

  if (itemsErr) {
    if (!existingId) {
      await supabase.from('invoices').delete().eq('id', invoiceId);
    }
    return { ok: false, error: itemsErr.message };
  }

  if (previousItemIds.length > 0) {
    const { error: delOldErr } = await supabase
      .from('invoice_items')
      .delete()
      .eq('invoice_id', invoiceId)
      .in('id', previousItemIds);

    if (delOldErr) {
      return {
        ok: false,
        error: `New items saved, but removing old lines failed: ${delOldErr.message}`,
      };
    }
  }

  await recordBillingHistory(
    'invoice',
    invoiceId,
    session.userId,
    session.profile.role_code,
    existingId ? 'updated_draft' : 'created_draft',
    existingId ? 'draft' : null,
    'draft',
    `${invoiceCode} — ${d.items.length} line item(s)`
  );

  revalidateBillingPaths();
  return { ok: true, data: { id: invoiceId, code: invoiceCode } };
}

// 7. Invoices: Delete Draft
export async function deleteDraftInvoiceAction(
  input: z.infer<typeof docIdSchema>
): Promise<DocumentActionResult> {
  let session: ActiveSession;
  try {
    session = await requireDocPerm('documents.generate_invoices');
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = docIdSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid ID.' };
  }

  const supabase = await createClient();
  const { data: existing, error: fetchErr } = await supabase
    .from('invoices')
    .select('id, invoice_code, status')
    .eq('id', parsed.data.id)
    .maybeSingle();

  if (fetchErr || !existing) {
    return { ok: false, error: 'Invoice not found.' };
  }
  if (existing.status !== 'draft') {
    return { ok: false, error: 'Only Draft invoices can be deleted.' };
  }

  const { error: delErr } = await supabase
    .from('invoices')
    .delete()
    .eq('id', parsed.data.id)
    .eq('status', 'draft');

  if (delErr) {
    return { ok: false, error: delErr.message };
  }

  await recordBillingHistory(
    'invoice',
    parsed.data.id,
    session.userId,
    session.profile.role_code,
    'deleted_draft',
    'draft',
    null,
    `Deleted draft ${existing.invoice_code}`
  );

  revalidateBillingPaths();
  return { ok: true };
}

// 8. Invoices: Issue (CEO only)
export async function issueInvoiceAction(
  input: z.infer<typeof docIdSchema>
): Promise<DocumentActionResult<InvoiceRow>> {
  try {
    await requireRole(['CEO']);
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = docIdSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid ID.' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('issue_invoice', {
    p_invoice_id: parsed.data.id,
  });

  if (error || !data) {
    return {
      ok: false,
      error: error?.message ?? 'Could not issue invoice.',
    };
  }

  revalidateBillingPaths();
  return { ok: true, data: data as InvoiceRow };
}

// 9. Invoices: Void (CEO only)
export async function voidInvoiceAction(
  input: z.infer<typeof voidDocSchema>
): Promise<DocumentActionResult<InvoiceRow>> {
  try {
    await requireRole(['CEO']);
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = voidDocSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Provide a reason to void.',
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('void_invoice', {
    p_invoice_id: parsed.data.id,
    p_reason: parsed.data.reason,
  });

  if (error || !data) {
    return {
      ok: false,
      error: error?.message ?? 'Could not void invoice.',
    };
  }

  revalidateBillingPaths();
  return { ok: true, data: data as InvoiceRow };
}

// 10. Invoice Payment: Record new settled income transaction (+ optional receipt)
export async function recordInvoicePaymentAction(
  input: z.infer<typeof recordInvoicePaymentSchema>
): Promise<
  DocumentActionResult<{
    transactionId: string;
    txCode: string;
    receiptId: string | null;
    receiptCode: string | null;
  }>
> {
  try {
    await requirePaymentRecordPerm();
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = recordInvoicePaymentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid payment details.',
    };
  }

  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('record_invoice_payment', {
    p_invoice_id: d.invoiceId,
    p_amount_ngn: d.amountNgn,
    p_payment_method: d.paymentMethod,
    p_payment_reference: normalizeOptional(d.paymentReference),
    p_paid_date: normalizeOptional(d.paidDate),
    p_note: normalizeOptional(d.note),
    p_issue_receipt: d.issueReceipt ?? true,
  });

  if (error || !data) {
    return {
      ok: false,
      error: error?.message ?? 'Could not record invoice payment.',
    };
  }

  const res = data as Record<string, unknown>;
  revalidateBillingPaths();
  return {
    ok: true,
    data: {
      transactionId: String(res.transaction_id ?? ''),
      txCode: String(res.tx_code ?? ''),
      receiptId: res.receipt_id ? String(res.receipt_id) : null,
      receiptCode: res.receipt_code ? String(res.receipt_code) : null,
    },
  };
}

// 11. Invoice Payment: Link existing settled income tx (CEO only, zero double-counting)
export async function linkTransactionToInvoiceAction(
  input: z.infer<typeof linkTransactionToInvoiceSchema>
): Promise<
  DocumentActionResult<{
    transactionId: string;
    txCode: string;
    allocatedNgn: number;
    receiptId: string | null;
    receiptCode: string | null;
  }>
> {
  try {
    await requireRole(['CEO']);
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = linkTransactionToInvoiceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid link details.',
    };
  }

  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('link_transaction_to_invoice', {
    p_invoice_id: d.invoiceId,
    p_transaction_id: d.transactionId,
    p_amount_ngn: d.amountNgn ?? null,
    p_issue_receipt: d.issueReceipt ?? true,
  });

  if (error || !data) {
    return {
      ok: false,
      error: error?.message ?? 'Could not link existing transaction.',
    };
  }

  const res = data as Record<string, unknown>;
  revalidateBillingPaths();
  return {
    ok: true,
    data: {
      transactionId: String(res.transaction_id ?? ''),
      txCode: String(res.tx_code ?? ''),
      allocatedNgn: Number(res.allocated_ngn ?? 0),
      receiptId: res.receipt_id ? String(res.receipt_id) : null,
      receiptCode: res.receipt_code ? String(res.receipt_code) : null,
    },
  };
}

// 12. Payment Receipt: Generate from settled income transaction
export async function generatePaymentReceiptAction(
  input: z.infer<typeof generateReceiptSchema>
): Promise<DocumentActionResult<PaymentReceiptRow>> {
  try {
    await requireDocPerm('documents.generate_receipts');
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = generateReceiptSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid receipt details.',
    };
  }

  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('generate_payment_receipt', {
    p_transaction_id: d.transactionId,
    p_invoice_id: normalizeOptional(d.invoiceId),
    p_received_for: normalizeOptional(d.receivedFor),
    p_notes: normalizeOptional(d.notes),
  });

  if (error || !data) {
    return {
      ok: false,
      error: error?.message ?? 'Could not generate payment receipt.',
    };
  }

  revalidateBillingPaths();
  return { ok: true, data: data as PaymentReceiptRow };
}

// 13. Payment Receipt: Void (CEO only)
export async function voidPaymentReceiptAction(
  input: z.infer<typeof voidDocSchema>
): Promise<DocumentActionResult<PaymentReceiptRow>> {
  try {
    await requireRole(['CEO']);
  } catch (err) {
    return { ok: false, error: getAuthError(err) };
  }

  const parsed = voidDocSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Provide a reason to void.',
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('void_payment_receipt', {
    p_receipt_id: parsed.data.id,
    p_reason: parsed.data.reason,
  });

  if (error || !data) {
    return {
      ok: false,
      error: error?.message ?? 'Could not void payment receipt.',
    };
  }

  revalidateBillingPaths();
  return { ok: true, data: data as PaymentReceiptRow };
}