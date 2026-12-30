import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';
import { PrintControls } from '@/components/documents/print-controls';
import { LoadingState } from '@/components/shared/loading-state';
import { hasPermission, requireRoleForPage } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import type {
  InvoiceItemRow,
  InvoicePaymentRow,
  InvoiceRow,
  PaymentReceiptRow,
  QuotationItemRow,
  QuotationRow,
} from '@/types/documents';
import { PAYMENT_METHOD_LABELS, type PaymentMethod } from '@/types/finance';

export const metadata: Metadata = {
  title: 'Print Document — A4',
};

export const instant = false;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface PrintPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ type?: string | string[] }>;
}

function formatMoney(amount: number | string, currency = 'NGN'): string {
  const num = Number(amount ?? 0);
  const code = currency.trim().toUpperCase() || 'NGN';
  try {
    return `${code} ${new Intl.NumberFormat('en-NG', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number.isFinite(num) ? num : 0)}`;
  } catch {
    return `${code} ${(Number.isFinite(num) ? num : 0).toFixed(2)}`;
  }
}

function formatWatDate(isoOrDate: string | null): string {
  if (!isoOrDate) return '—';
  const raw = /^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)
    ? `${isoOrDate}T12:00:00Z`
    : isoOrDate;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  return new Intl.DateTimeFormat('en-NG', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Africa/Lagos',
  }).format(d);
}

function resolveType(raw?: string | string[]): 'invoice' | 'quotation' | 'receipt' {
  const val = Array.isArray(raw) ? raw[0] : raw;
  if (val === 'quotation' || val === 'receipt') return val;
  return 'invoice';
}

function SellerLetterhead({
  name,
  tagline,
  address,
  phone,
  email,
  website,
  rcNumber,
  taxId,
  docTitle,
  docCode,
  metaLines,
}: {
  name: string;
  tagline: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  rcNumber: string | null;
  taxId: string | null;
  docTitle: string;
  docCode: string;
  metaLines: Array<{ label: string; value: string }>;
}) {
  return (
    <div className="flex flex-col justify-between gap-6 border-b-2 border-brand-navy pb-6 sm:flex-row">
      <div className="space-y-1">
        <p className="text-2xl font-bold tracking-tight text-brand-navy">{name}</p>
        {tagline ? <p className="text-xs font-medium text-muted-foreground">{tagline}</p> : null}
        <div className="pt-2 space-y-0.5 text-xs text-slate-600">
          {address ? <p className="whitespace-pre-line">{address}</p> : null}
          {phone || email || website ? (
            <p>{[phone, email, website].filter(Boolean).join(' • ')}</p>
          ) : null}
          {rcNumber || taxId ? (
            <p className="font-semibold text-brand-navy">
              {[
                rcNumber ? `RC: ${rcNumber}` : null,
                taxId ? `TIN: ${taxId}` : null,
              ]
                .filter(Boolean)
                .join(' | ')}
            </p>
          ) : null}
        </div>
      </div>

      <div className="space-y-2 sm:text-right">
        <p className="text-lg font-extrabold uppercase tracking-wider text-brand-gold">
          {docTitle}
        </p>
        <p className="font-mono text-sm font-bold text-brand-navy">{docCode}</p>
        <div className="space-y-0.5 text-xs text-slate-600">
          {metaLines.map((line) => (
            <p key={line.label}>
              <span className="text-muted-foreground">{line.label}: </span>
              <span className="font-semibold text-brand-navy">{line.value}</span>
            </p>
          ))}
        </div>
      </div>
    </div>
  );
}

async function PrintContent({ params, searchParams }: PrintPageProps) {
  const session = await requireRoleForPage(['CEO', 'ADMIN']);
  const { id } = await params;
  const sp = await searchParams;
  const docType = resolveType(sp.type);

  if (!UUID_REGEX.test(id)) {
    notFound();
  }

  const allowed =
    docType === 'invoice'
      ? hasPermission(session, 'documents.generate_invoices') ||
        hasPermission(session, 'documents.generate_receipts')
      : docType === 'quotation'
        ? hasPermission(session, 'documents.generate_quotations') ||
          hasPermission(session, 'documents.generate_invoices')
        : hasPermission(session, 'documents.generate_receipts') ||
          hasPermission(session, 'documents.generate_invoices');

  if (!allowed) {
    redirect('/portal/unauthorized');
  }

  const supabase = await createClient();
  const printStyle =
    '@media print { @page { size: A4; margin: 12mm; } html, body { background: #ffffff !important; } }';

  if (docType === 'receipt') {
    const { data: rcpData } = await supabase
      .from('payment_receipts')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (!rcpData) notFound();
    const rcp = rcpData as PaymentReceiptRow;

    const [invRes, txRes] = await Promise.all([
      rcp.invoice_id
        ? supabase
            .from('invoices')
            .select('invoice_code, title')
            .eq('id', rcp.invoice_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      supabase
        .from('financial_transactions')
        .select('tx_code')
        .eq('id', rcp.transaction_id)
        .maybeSingle(),
    ]);

    const invInfo = invRes.data as { invoice_code?: string; title?: string } | null;
    const txInfo = txRes.data as { tx_code?: string } | null;

    return (
      <div className="min-h-screen bg-slate-100 pb-12 print:bg-white print:pb-0">
        <style>{printStyle}</style>
        <PrintControls
          docLabel="Payment Receipt"
          docCode={rcp.receipt_code}
          backTab="receipts"
        />

        <main className="mx-auto my-6 w-full max-w-[210mm] rounded-lg border border-border bg-white p-8 shadow-sm sm:p-10 print:my-0 print:max-w-none print:rounded-none print:border-0 print:p-2 print:shadow-none">
          <SellerLetterhead
            name={rcp.seller_name}
            tagline={rcp.seller_tagline}
            address={rcp.seller_address}
            phone={rcp.seller_phone}
            email={rcp.seller_email}
            website={rcp.seller_website}
            rcNumber={rcp.seller_rc_number}
            taxId={rcp.seller_tax_id}
            docTitle="Official Payment Receipt"
            docCode={rcp.receipt_code}
            metaLines={[
              { label: 'Payment Date', value: formatWatDate(rcp.payment_date) },
              ...(txInfo?.tx_code ? [{ label: 'Finance Ref', value: txInfo.tx_code }] : []),
              ...(invInfo?.invoice_code
                ? [{ label: 'Invoice Ref', value: invInfo.invoice_code }]
                : []),
            ]}
          />

          {rcp.status === 'voided' ? (
            <div className="mt-6 rounded-md border-2 border-red-400 bg-red-50 px-4 py-3 text-center text-sm font-bold text-red-700">
              VOIDED RECEIPT — {rcp.void_reason ?? 'Cancelled'}
            </div>
          ) : null}

          <div className="mt-8 rounded-lg border-2 border-emerald-700/30 bg-emerald-50/70 p-6 text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-800">
              Amount Received
            </p>
            <p className="mt-2 text-3xl font-extrabold text-brand-navy tabular-nums">
              {formatMoney(rcp.amount_ngn, rcp.currency)}
            </p>
          </div>

          <div className="mt-8 divide-y divide-border rounded-lg border border-border text-sm">
            <div className="grid grid-cols-3 gap-3 px-4 py-3">
              <span className="font-semibold text-muted-foreground">Received From</span>
              <span className="col-span-2 font-bold text-brand-navy">{rcp.payer_name}</span>
            </div>
            <div className="grid grid-cols-3 gap-3 px-4 py-3">
              <span className="font-semibold text-muted-foreground">Being Payment For</span>
              <span className="col-span-2 text-brand-navy">{rcp.received_for}</span>
            </div>
            <div className="grid grid-cols-3 gap-3 px-4 py-3">
              <span className="font-semibold text-muted-foreground">Payment Method</span>
              <span className="col-span-2 text-brand-navy">
                {PAYMENT_METHOD_LABELS[rcp.payment_method] ?? rcp.payment_method}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-3 px-4 py-3">
              <span className="font-semibold text-muted-foreground">Transfer / Ref ID</span>
              <span className="col-span-2 font-mono text-brand-navy">
                {rcp.payment_reference || '—'}
              </span>
            </div>
            {rcp.notes ? (
              <div className="grid grid-cols-3 gap-3 px-4 py-3">
                <span className="font-semibold text-muted-foreground">Notes</span>
                <span className="col-span-2 text-slate-700">{rcp.notes}</span>
              </div>
            ) : null}
          </div>

          <div className="mt-14 flex flex-col justify-between gap-8 sm:flex-row sm:items-end">
            <p className="text-xs text-muted-foreground">
              Issued {formatWatDate(rcp.issued_at)} (WAT). Computer-generated official
              receipt tied to verified company ledger record.
            </p>
            <div className="min-w-[200px] border-t border-brand-navy pt-2 text-xs sm:text-right">
              <p className="font-bold text-brand-navy">
                {rcp.signatory_name || 'Authorised Signatory'}
              </p>
              <p className="text-muted-foreground">
                {rcp.signatory_title || 'Chief Executive Officer'}
              </p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (docType === 'quotation') {
    const [quoRes, itemsRes] = await Promise.all([
      supabase.from('quotations').select('*').eq('id', id).maybeSingle(),
      supabase
        .from('quotation_items')
        .select('*')
        .eq('quotation_id', id)
        .order('sort_order', { ascending: true }),
    ]);

    if (!quoRes.data) notFound();
    const quo = quoRes.data as QuotationRow;
    const items = (itemsRes.data ?? []) as QuotationItemRow[];

    return (
      <div className="min-h-screen bg-slate-100 pb-12 print:bg-white print:pb-0">
        <style>{printStyle}</style>
        <PrintControls
          docLabel="Quotation"
          docCode={quo.quote_code}
          backTab="quotations"
        />

        <main className="mx-auto my-6 w-full max-w-[210mm] rounded-lg border border-border bg-white p-8 shadow-sm sm:p-10 print:my-0 print:max-w-none print:rounded-none print:border-0 print:p-2 print:shadow-none">
          <SellerLetterhead
            name={quo.seller_name}
            tagline={quo.seller_tagline}
            address={quo.seller_address}
            phone={quo.seller_phone}
            email={quo.seller_email}
            website={quo.seller_website}
            rcNumber={quo.seller_rc_number}
            taxId={quo.seller_tax_id}
            docTitle="Quotation"
            docCode={quo.quote_code}
            metaLines={[
              { label: 'Issue Date', value: formatWatDate(quo.issue_date) },
              ...(quo.valid_until
                ? [{ label: 'Valid Until', value: formatWatDate(quo.valid_until) }]
                : []),
              { label: 'Status', value: quo.status.toUpperCase() },
            ]}
          />

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="rounded-md bg-slate-50 p-4 text-xs">
              <p className="font-bold uppercase tracking-wide text-brand-navy">Prepared For</p>
              <p className="mt-1.5 text-sm font-bold text-brand-navy">{quo.client_name}</p>
              {quo.client_company ? <p className="text-slate-700">{quo.client_company}</p> : null}
              {quo.client_address ? (
                <p className="mt-1 whitespace-pre-line text-slate-600">{quo.client_address}</p>
              ) : null}
              {quo.client_email || quo.client_phone ? (
                <p className="mt-1 text-slate-600">
                  {[quo.client_phone, quo.client_email].filter(Boolean).join(' • ')}
                </p>
              ) : null}
            </div>
            <div className="rounded-md bg-slate-50 p-4 text-xs">
              <p className="font-bold uppercase tracking-wide text-brand-navy">Subject / Scope</p>
              <p className="mt-1.5 text-sm font-bold text-brand-navy">{quo.title}</p>
            </div>
          </div>

          <div className="mt-6 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-brand-navy text-white">
                  <th className="w-10 px-3 py-2.5 font-semibold">#</th>
                  <th className="px-3 py-2.5 font-semibold">Description</th>
                  <th className="w-20 px-3 py-2.5 font-semibold">Unit</th>
                  <th className="w-16 px-3 py-2.5 text-right font-semibold">Qty</th>
                  <th className="w-32 px-3 py-2.5 text-right font-semibold">Unit Price</th>
                  <th className="w-32 px-3 py-2.5 text-right font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((item, idx) => (
                  <tr key={item.id}>
                    <td className="px-3 py-2.5 text-muted-foreground">{idx + 1}</td>
                    <td className="px-3 py-2.5 font-medium text-brand-navy">{item.description}</td>
                    <td className="px-3 py-2.5 text-slate-600">{item.unit}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {Number(item.quantity)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {formatMoney(item.unit_price_ngn, quo.currency)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-brand-navy tabular-nums">
                      {formatMoney(item.line_total_ngn, quo.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-6 grid gap-6 sm:grid-cols-2">
            <div className="space-y-3 text-xs">
              {quo.bank_name || quo.bank_account_number ? (
                <div className="rounded-md border border-border p-3.5">
                  <p className="font-bold uppercase tracking-wide text-brand-navy">
                    Payment Bank Details
                  </p>
                  <div className="mt-1.5 space-y-0.5 text-slate-700">
                    {quo.bank_name ? <p>Bank: {quo.bank_name}</p> : null}
                    {quo.bank_account_name ? <p>Account Name: {quo.bank_account_name}</p> : null}
                    {quo.bank_account_number ? (
                      <p className="font-bold text-brand-navy">
                        Account No: {quo.bank_account_number}
                      </p>
                    ) : null}
                    {quo.bank_sort_code ? <p>Sort Code: {quo.bank_sort_code}</p> : null}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="space-y-1.5 rounded-md bg-slate-50 p-4 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="font-semibold tabular-nums">
                  {formatMoney(quo.subtotal_ngn, quo.currency)}
                </span>
              </div>
              {Number(quo.discount_ngn) > 0 ? (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Discount</span>
                  <span className="font-semibold text-red-700 tabular-nums">
                    &minus;{formatMoney(quo.discount_ngn, quo.currency)}
                  </span>
                </div>
              ) : null}
              <div className="flex justify-between">
                <span className="text-muted-foreground">VAT ({Number(quo.vat_rate)}%)</span>
                <span className="font-semibold tabular-nums">
                  {formatMoney(quo.vat_ngn, quo.currency)}
                </span>
              </div>
              <div className="flex justify-between border-t-2 border-brand-navy pt-2 text-sm font-extrabold text-brand-navy">
                <span>Total Estimate</span>
                <span className="tabular-nums">{formatMoney(quo.total_ngn, quo.currency)}</span>
              </div>
            </div>
          </div>

          {quo.terms_and_conditions || quo.notes ? (
            <div className="mt-8 space-y-2 border-t border-border pt-4 text-xs text-slate-600">
              {quo.terms_and_conditions ? (
                <p>
                  <strong className="text-brand-navy">Terms: </strong>
                  {quo.terms_and_conditions}
                </p>
              ) : null}
              {quo.notes ? <p className="italic">{quo.notes}</p> : null}
            </div>
          ) : null}

          <div className="mt-12 flex justify-end">
            <div className="min-w-[200px] border-t border-brand-navy pt-2 text-right text-xs">
              <p className="font-bold text-brand-navy">
                {quo.signatory_name || 'Authorised Signatory'}
              </p>
              <p className="text-muted-foreground">
                {quo.signatory_title || 'Chief Executive Officer'}
              </p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // Default: INVOICE
  const [invRes, itemsRes, paymentsRes] = await Promise.all([
    supabase.from('invoices').select('*').eq('id', id).maybeSingle(),
    supabase
      .from('invoice_items')
      .select('*')
      .eq('invoice_id', id)
      .order('sort_order', { ascending: true }),
    supabase
      .from('invoice_payments')
      .select('*')
      .eq('invoice_id', id)
      .eq('status', 'active')
      .order('created_at', { ascending: true }),
  ]);

  if (!invRes.data) notFound();
  const inv = invRes.data as InvoiceRow;
  const items = (itemsRes.data ?? []) as InvoiceItemRow[];
  const payments = (paymentsRes.data ?? []) as InvoicePaymentRow[];

  const txIds = payments.map((p) => p.transaction_id);
  const txLookup = new Map<
    string,
    { tx_code: string; payment_method: PaymentMethod | null; payment_reference: string | null; paid_date: string | null }
  >();
  if (txIds.length > 0) {
    const { data: txRows } = await supabase
      .from('financial_transactions')
      .select('id, tx_code, payment_method, payment_reference, paid_date')
      .in('id', txIds);
    for (const row of (txRows ?? []) as Array<{
      id: string;
      tx_code: string;
      payment_method: PaymentMethod | null;
      payment_reference: string | null;
      paid_date: string | null;
    }>) {
      txLookup.set(row.id, row);
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 pb-12 print:bg-white print:pb-0">
      <style>{printStyle}</style>
      <PrintControls
        docLabel="Invoice"
        docCode={inv.invoice_code}
        backTab="invoices"
      />

      <main className="mx-auto my-6 w-full max-w-[210mm] rounded-lg border border-border bg-white p-8 shadow-sm sm:p-10 print:my-0 print:max-w-none print:rounded-none print:border-0 print:p-2 print:shadow-none">
        <SellerLetterhead
          name={inv.seller_name}
          tagline={inv.seller_tagline}
          address={inv.seller_address}
          phone={inv.seller_phone}
          email={inv.seller_email}
          website={inv.seller_website}
          rcNumber={inv.seller_rc_number}
          taxId={inv.seller_tax_id}
          docTitle="Invoice"
          docCode={inv.invoice_code}
          metaLines={[
            { label: 'Issue Date', value: formatWatDate(inv.issue_date) },
            ...(inv.due_date ? [{ label: 'Due Date', value: formatWatDate(inv.due_date) }] : []),
            { label: 'Status', value: inv.status.replace('_', ' ').toUpperCase() },
          ]}
        />

        {inv.status === 'draft' ? (
          <div className="mt-5 rounded-md border-2 border-amber-400 bg-amber-50 px-4 py-2.5 text-center text-xs font-bold uppercase tracking-wide text-amber-900">
            DRAFT &mdash; PENDING CEO ISSUANCE (Not yet a formal invoice)
          </div>
        ) : null}

        {inv.status === 'voided' ? (
          <div className="mt-5 rounded-md border-2 border-red-400 bg-red-50 px-4 py-2.5 text-center text-xs font-bold uppercase tracking-wide text-red-700">
            VOIDED INVOICE &mdash; {inv.void_reason ?? 'Cancelled'}
          </div>
        ) : null}

        {inv.status === 'paid' ? (
          <div className="mt-5 rounded-md border-2 border-emerald-500 bg-emerald-50 px-4 py-2 text-center text-xs font-extrabold uppercase tracking-widest text-emerald-800">
            PAID IN FULL
          </div>
        ) : null}

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-md bg-slate-50 p-4 text-xs">
            <p className="font-bold uppercase tracking-wide text-brand-navy">Bill To</p>
            <p className="mt-1.5 text-sm font-bold text-brand-navy">{inv.client_name}</p>
            {inv.client_company ? <p className="text-slate-700">{inv.client_company}</p> : null}
            {inv.client_address ? (
              <p className="mt-1 whitespace-pre-line text-slate-600">{inv.client_address}</p>
            ) : null}
            {inv.client_email || inv.client_phone ? (
              <p className="mt-1 text-slate-600">
                {[inv.client_phone, inv.client_email].filter(Boolean).join(' • ')}
              </p>
            ) : null}
          </div>
          <div className="rounded-md bg-slate-50 p-4 text-xs">
            <p className="font-bold uppercase tracking-wide text-brand-navy">Project / Description</p>
            <p className="mt-1.5 text-sm font-bold text-brand-navy">{inv.title}</p>
          </div>
        </div>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="bg-brand-navy text-white">
                <th className="w-10 px-3 py-2.5 font-semibold">#</th>
                <th className="px-3 py-2.5 font-semibold">Description</th>
                <th className="w-20 px-3 py-2.5 font-semibold">Unit</th>
                <th className="w-16 px-3 py-2.5 text-right font-semibold">Qty</th>
                <th className="w-32 px-3 py-2.5 text-right font-semibold">Unit Price</th>
                <th className="w-32 px-3 py-2.5 text-right font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((item, idx) => (
                <tr key={item.id}>
                  <td className="px-3 py-2.5 text-muted-foreground">{idx + 1}</td>
                  <td className="px-3 py-2.5 font-medium text-brand-navy">{item.description}</td>
                  <td className="px-3 py-2.5 text-slate-600">{item.unit}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {Number(item.quantity)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {formatMoney(item.unit_price_ngn, inv.currency)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-brand-navy tabular-nums">
                    {formatMoney(item.line_total_ngn, inv.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <div className="text-xs">
            {inv.bank_name || inv.bank_account_number ? (
              <div className="rounded-md border border-border p-3.5">
                <p className="font-bold uppercase tracking-wide text-brand-navy">
                  Bank Transfer Details
                </p>
                <div className="mt-1.5 space-y-0.5 text-slate-700">
                  {inv.bank_name ? <p>Bank: {inv.bank_name}</p> : null}
                  {inv.bank_account_name ? <p>Account Name: {inv.bank_account_name}</p> : null}
                  {inv.bank_account_number ? (
                    <p className="font-bold text-brand-navy">
                      Account No: {inv.bank_account_number}
                    </p>
                  ) : null}
                  {inv.bank_sort_code ? <p>Sort Code: {inv.bank_sort_code}</p> : null}
                </div>
              </div>
            ) : null}
          </div>

          <div className="space-y-1.5 rounded-md bg-slate-50 p-4 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="font-semibold tabular-nums">
                {formatMoney(inv.subtotal_ngn, inv.currency)}
              </span>
            </div>
            {Number(inv.discount_ngn) > 0 ? (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Discount</span>
                <span className="font-semibold text-red-700 tabular-nums">
                  &minus;{formatMoney(inv.discount_ngn, inv.currency)}
                </span>
              </div>
            ) : null}
            <div className="flex justify-between">
              <span className="text-muted-foreground">VAT ({Number(inv.vat_rate)}%)</span>
              <span className="font-semibold tabular-nums">
                {formatMoney(inv.vat_ngn, inv.currency)}
              </span>
            </div>
            <div className="flex justify-between border-t border-border pt-1.5 text-sm font-bold text-brand-navy">
              <span>Invoice Total</span>
              <span className="tabular-nums">{formatMoney(inv.total_ngn, inv.currency)}</span>
            </div>
            <div className="flex justify-between text-emerald-700">
              <span>Amount Paid</span>
              <span className="font-semibold tabular-nums">
                {formatMoney(inv.amount_paid_ngn, inv.currency)}
              </span>
            </div>
            <div className="flex justify-between border-t-2 border-brand-navy pt-2 text-sm font-extrabold text-brand-navy">
              <span>Balance Due</span>
              <span className="tabular-nums">{formatMoney(inv.balance_due_ngn, inv.currency)}</span>
            </div>
          </div>
        </div>

        {payments.length > 0 ? (
          <div className="mt-6 rounded-md border border-border p-3.5 text-xs">
            <p className="mb-2 font-bold uppercase tracking-wide text-brand-navy">
              Payments Received
            </p>
            <div className="space-y-1">
              {payments.map((pay) => {
                const tx = txLookup.get(pay.transaction_id);
                return (
                  <div key={pay.id} className="flex flex-wrap justify-between gap-2 text-slate-700">
                    <span>
                      {tx?.tx_code ?? 'Verified Payment'}
                      {tx?.paid_date ? ` • ${formatWatDate(tx.paid_date)}` : ''}
                      {tx?.payment_method
                        ? ` • ${PAYMENT_METHOD_LABELS[tx.payment_method] ?? tx.payment_method}`
                        : ''}
                      {tx?.payment_reference ? ` • Ref: ${tx.payment_reference}` : ''}
                    </span>
                    <span className="font-semibold text-emerald-700 tabular-nums">
                      {formatMoney(pay.amount_ngn, inv.currency)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {inv.payment_terms || inv.notes ? (
          <div className="mt-8 space-y-2 border-t border-border pt-4 text-xs text-slate-600">
            {inv.payment_terms ? (
              <p>
                <strong className="text-brand-navy">Payment Terms: </strong>
                {inv.payment_terms}
              </p>
            ) : null}
            {inv.notes ? <p className="italic">{inv.notes}</p> : null}
          </div>
        ) : null}

        <div className="mt-12 flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <p className="text-[11px] text-muted-foreground">
            {inv.issued_at
              ? `Formally issued ${formatWatDate(inv.issued_at)} (WAT).`
              : 'Draft preview — not yet formally issued.'}
          </p>
          <div className="min-w-[200px] border-t border-brand-navy pt-2 text-right text-xs">
            <p className="font-bold text-brand-navy">
              {inv.signatory_name || 'Authorised Signatory'}
            </p>
            <p className="text-muted-foreground">
              {inv.signatory_title || 'Chief Executive Officer'}
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function PrintDocumentPage(props: PrintPageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl px-4 py-12">
          <LoadingState rows={6} />
        </div>
      }
    >
      <PrintContent {...props} />
    </Suspense>
  );
}