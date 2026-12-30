import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { AlertTriangle, Settings } from 'lucide-react';
import { PortalShell } from '@/components/dashboard/portal-shell';
import { LoadingState } from '@/components/shared/loading-state';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent } from '@/components/ui/card';
import {
  DocumentsWorkbench,
  type SettledIncomeOption,
  type WebsiteQuoteRequestItem,
  type WorkbenchTab,
} from '@/features/documents/components/documents-workbench';
import type { EditorProjectOption } from '@/features/documents/components/document-editor-modal';
import {
  canAccessDocumentsModule,
  isMissingBillingTableError,
} from '@/lib/document-utils';
import { requireRoleForPage } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import type {
  CompanyBillingSettingsRow,
  InvoiceItemRow,
  InvoicePaymentRow,
  InvoicePaymentView,
  InvoiceRow,
  InvoiceView,
  PaymentReceiptRow,
  PaymentReceiptView,
  QuotationItemRow,
  QuotationRow,
  QuotationView,
} from '@/types/documents';
import type { PaymentMethod } from '@/types/finance';

export const metadata: Metadata = {
  title: 'Invoices & Quotes',
};

export const instant = false;

interface InvoicesPageProps {
  searchParams: Promise<{ tab?: string | string[]; projectId?: string | string[] }>;
}

function firstParam(value?: string | string[]): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

function resolveTab(raw: string): WorkbenchTab {
  if (raw === 'quotations' || raw === 'receipts' || raw === 'requests') {
    return raw;
  }
  return 'invoices';
}

function pickStr(row: Record<string, unknown>, keys: readonly string[]): string {
  for (const key of keys) {
    const val = row[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }
  return '';
}

async function InvoicesContent({ searchParams }: InvoicesPageProps) {
  const { profile, permissions } = await requireRoleForPage(['CEO', 'ADMIN']);

  if (!canAccessDocumentsModule(profile.role_code, permissions)) {
    redirect('/portal/unauthorized');
  }

  const sp = await searchParams;
  const initialTab = resolveTab(firstParam(sp.tab));
  const defaultProjectId = firstParam(sp.projectId);

  const isCeo = profile.role_code === 'CEO';
  const canManageInvoices = isCeo || Boolean(permissions['documents.generate_invoices']);
  const canManageQuotes = isCeo || Boolean(permissions['documents.generate_quotations']);
  const canManageReceipts = isCeo || Boolean(permissions['documents.generate_receipts']);
  const canRecordPayments =
    isCeo ||
    Boolean(permissions['finance.record_transaction']) ||
    Boolean(permissions['finance.release_money']);

  const supabase = await createClient();

  const [
    settingsRes,
    invoicesRes,
    invoiceItemsRes,
    invoicePaymentsRes,
    quotesRes,
    quoteItemsRes,
    receiptsRes,
    incomeTxRes,
    projectsRes,
    profilesRes,
    requestsRes,
  ] = await Promise.all([
    supabase.from('company_billing_settings').select('*').eq('id', 1).maybeSingle(),
    supabase.from('invoices').select('*').order('created_at', { ascending: false }).limit(200),
    supabase.from('invoice_items').select('*').order('sort_order', { ascending: true }),
    supabase
      .from('invoice_payments')
      .select('*')
      .eq('status', 'active')
      .order('created_at', { ascending: true }),
    supabase.from('quotations').select('*').order('created_at', { ascending: false }).limit(200),
    supabase.from('quotation_items').select('*').order('sort_order', { ascending: true }),
    supabase
      .from('payment_receipts')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200),
    supabase
      .from('financial_transactions')
      .select(
        'id, tx_code, title, counterparty, amount_ngn, payment_method, payment_reference, transaction_date, paid_date, project_id'
      )
      .eq('direction', 'income')
      .eq('status', 'paid')
      .order('transaction_date', { ascending: false })
      .limit(200),
    supabase.from('projects').select('*').order('created_at', { ascending: false }).limit(200),
    supabase.from('profiles').select('id, full_name').limit(200),
    supabase
      .from('quotation_requests')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100),
  ]);

  const missingTable =
    isMissingBillingTableError(settingsRes.error?.code) ||
    isMissingBillingTableError(invoicesRes.error?.code) ||
    isMissingBillingTableError(quotesRes.error?.code) ||
    isMissingBillingTableError(receiptsRes.error?.code);

  const settings = missingTable
    ? null
    : ((settingsRes.data ?? null) as CompanyBillingSettingsRow | null);

  // Lookup maps
  const profileMap = new Map<string, string>();
  for (const row of (profilesRes.data ?? []) as Array<{ id: string; full_name: string }>) {
    profileMap.set(row.id, row.full_name);
  }

  const projectOptions: EditorProjectOption[] = [];
  const projectMap = new Map<string, { code: string; name: string }>();
  for (const raw of (projectsRes.data ?? []) as Record<string, unknown>[]) {
    const id = String(raw.id ?? '');
    if (!id) continue;
    const code = pickStr(raw, ['project_code', 'code']);
    const name = pickStr(raw, ['name', 'title', 'project_name']) || 'Untitled Project';
    const clientName = pickStr(raw, ['client_name', 'client']);
    projectOptions.push({ id, code, name, clientName });
    projectMap.set(id, { code, name });
  }

  const txMap = new Map<
    string,
    {
      id: string;
      tx_code: string;
      title: string;
      counterparty: string | null;
      amount_ngn: number | string;
      payment_method: PaymentMethod | null;
      payment_reference: string | null;
      transaction_date: string;
      paid_date: string | null;
      project_id: string | null;
    }
  >();
  for (const row of (incomeTxRes.data ?? []) as Array<{
    id: string;
    tx_code: string;
    title: string;
    counterparty: string | null;
    amount_ngn: number | string;
    payment_method: PaymentMethod | null;
    payment_reference: string | null;
    transaction_date: string;
    paid_date: string | null;
    project_id: string | null;
  }>) {
    txMap.set(row.id, row);
  }

  // Group line items & payments
  const invItemsByParent = new Map<string, InvoiceItemRow[]>();
  for (const item of (invoiceItemsRes.data ?? []) as InvoiceItemRow[]) {
    const list = invItemsByParent.get(item.invoice_id) ?? [];
    list.push(item);
    invItemsByParent.set(item.invoice_id, list);
  }

  const quoItemsByParent = new Map<string, QuotationItemRow[]>();
  for (const item of (quoteItemsRes.data ?? []) as QuotationItemRow[]) {
    const list = quoItemsByParent.get(item.quotation_id) ?? [];
    list.push(item);
    quoItemsByParent.set(item.quotation_id, list);
  }

  const invoiceCodeById = new Map<string, string>();
  for (const inv of (invoicesRes.data ?? []) as InvoiceRow[]) {
    invoiceCodeById.set(inv.id, inv.invoice_code);
  }

  const activeReceiptByTx = new Map<string, { id: string; code: string }>();
  const receiptViews: PaymentReceiptView[] = (
    (receiptsRes.data ?? []) as PaymentReceiptRow[]
  ).map((rcp) => {
    if (rcp.status === 'issued') {
      activeReceiptByTx.set(rcp.transaction_id, {
        id: rcp.id,
        code: rcp.receipt_code,
      });
    }
    const proj = rcp.project_id ? projectMap.get(rcp.project_id) : undefined;
    const tx = txMap.get(rcp.transaction_id);
    return {
      ...rcp,
      txCode: tx?.tx_code ?? null,
      invoiceCode: rcp.invoice_id ? invoiceCodeById.get(rcp.invoice_id) ?? null : null,
      projectCode: proj?.code ?? null,
      projectName: proj?.name ?? null,
      issuerName: profileMap.get(rcp.issued_by) ?? 'Staff',
    };
  });

  const allocatedByTxId = new Map<string, number>();
  const paymentsByInvoice = new Map<string, InvoicePaymentView[]>();
  for (const pay of (invoicePaymentsRes.data ?? []) as InvoicePaymentRow[]) {
    const amt = Number(pay.amount_ngn ?? 0);
    allocatedByTxId.set(pay.transaction_id, (allocatedByTxId.get(pay.transaction_id) ?? 0) + amt);
    const tx = txMap.get(pay.transaction_id);
    const activeRcp = activeReceiptByTx.get(pay.transaction_id);
    const list = paymentsByInvoice.get(pay.invoice_id) ?? [];
    list.push({
      ...pay,
      txCode: tx?.tx_code ?? null,
      txDate: tx?.paid_date ?? tx?.transaction_date ?? null,
      paymentMethod: tx?.payment_method ?? null,
      paymentReference: tx?.payment_reference ?? null,
      receiptId: activeRcp?.id ?? null,
      receiptCode: activeRcp?.code ?? null,
    });
    paymentsByInvoice.set(pay.invoice_id, list);
  }

  const invoiceViews: InvoiceView[] = ((invoicesRes.data ?? []) as InvoiceRow[]).map(
    (inv) => {
      const proj = inv.project_id ? projectMap.get(inv.project_id) : undefined;
      return {
        ...inv,
        items: invItemsByParent.get(inv.id) ?? [],
        payments: paymentsByInvoice.get(inv.id) ?? [],
        projectCode: proj?.code ?? null,
        projectName: proj?.name ?? null,
        creatorName: profileMap.get(inv.created_by) ?? 'Staff',
        issuerName: inv.issued_by ? profileMap.get(inv.issued_by) ?? 'CEO' : null,
      };
    }
  );

  const quotationViews: QuotationView[] = ((quotesRes.data ?? []) as QuotationRow[]).map(
    (quo) => {
      const proj = quo.project_id ? projectMap.get(quo.project_id) : undefined;
      return {
        ...quo,
        items: quoItemsByParent.get(quo.id) ?? [],
        projectCode: proj?.code ?? null,
        projectName: proj?.name ?? null,
        creatorName: profileMap.get(quo.created_by) ?? 'Staff',
      };
    }
  );

  const settledIncomeOptions: SettledIncomeOption[] = Array.from(txMap.values()).map((tx) => {
    const amountNgn = Number(tx.amount_ngn ?? 0);
    const allocatedNgn = allocatedByTxId.get(tx.id) ?? 0;
    const proj = tx.project_id ? projectMap.get(tx.project_id) : undefined;
    return {
      id: tx.id,
      txCode: tx.tx_code,
      title: tx.title,
      counterparty: tx.counterparty,
      amountNgn,
      allocatedNgn,
      availableNgn: Math.max(0, Math.round((amountNgn - allocatedNgn) * 100) / 100),
      paymentMethod: tx.payment_method,
      paymentReference: tx.payment_reference,
      paidDate: tx.paid_date ?? tx.transaction_date,
      projectId: tx.project_id,
      projectCode: proj?.code ?? null,
      hasActiveReceipt: activeReceiptByTx.has(tx.id),
    };
  });

  const websiteRequests: WebsiteQuoteRequestItem[] = requestsRes.error
    ? []
    : ((requestsRes.data ?? []) as Record<string, unknown>[]).map((raw) => ({
        id: String(raw.id ?? ''),
        clientName: pickStr(raw, ['client_name', 'full_name', 'contact_name', 'name']),
        companyName: pickStr(raw, ['company_name', 'company', 'organization']),
        email: pickStr(raw, ['email', 'client_email']),
        phone: pickStr(raw, ['phone', 'client_phone', 'phone_number']),
        subject: pickStr(raw, [
          'service_type',
          'project_type',
          'service_needed',
          'subject',
          'title',
        ]),
        message: pickStr(raw, [
          'project_description',
          'description',
          'message',
          'details',
          'scope',
        ]),
        status: pickStr(raw, ['status']) || 'new',
        createdAt: pickStr(raw, ['created_at']),
      }));

  return (
    <PortalShell
      fullName={profile.full_name}
      role={profile.role_code}
      permissions={permissions}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <PageHeader
            title="Invoices & Quotes"
            description="Prepare quotations, draft and issue formal client invoices (CEO-only issuing), link existing Finance payments with zero double-counting, and generate printable A4 PDFs."
          />
          {isCeo ? (
            <Link
              href="/portal/settings/billing"
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-md border border-border bg-white px-4 text-sm font-semibold text-brand-navy hover:bg-secondary/50"
            >
              <Settings className="size-4" aria-hidden="true" />
              Billing Defaults
            </Link>
          ) : null}
        </div>

        {missingTable ? (
          <Card className="border-amber-300 bg-amber-50">
            <CardContent className="flex items-start gap-3 py-5 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold">Phase 12 migration not applied yet</p>
                <p>
                  Run{' '}
                  <code className="rounded bg-amber-100 px-1.5 py-0.5 text-xs">
                    20261229000012_phase12_invoices_quotes.sql
                  </code>{' '}
                  and{' '}
                  <code className="rounded bg-amber-100 px-1.5 py-0.5 text-xs">
                    20261229000012b_phase12_grants_fix.sql
                  </code>{' '}
                  in Supabase SQL Editor first.
                </p>
              </div>
            </CardContent>
          </Card>
        ) : (
          <DocumentsWorkbench
            initialTab={initialTab}
            defaultProjectId={defaultProjectId}
            settings={settings}
            invoices={invoiceViews}
            quotations={quotationViews}
            receipts={receiptViews}
            settledIncome={settledIncomeOptions}
            websiteRequests={websiteRequests}
            projects={projectOptions}
            isCeo={isCeo}
            canManageInvoices={canManageInvoices}
            canManageQuotes={canManageQuotes}
            canManageReceipts={canManageReceipts}
            canRecordPayments={canRecordPayments}
            currentUserName={profile.full_name}
          />
        )}
      </div>
    </PortalShell>
  );
}

export default function InvoicesPage(props: InvoicesPageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <LoadingState rows={6} />
        </div>
      }
    >
      <InvoicesContent {...props} />
    </Suspense>
  );
}