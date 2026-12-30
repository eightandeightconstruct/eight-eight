import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';
import { PoPrintControls } from '@/components/procurement/po-print-controls';
import { LoadingState } from '@/components/shared/loading-state';
import { hasPermission, requireRoleForPage } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import type { CompanyBillingSettingsRow } from '@/types/documents';
import { PAYMENT_METHOD_LABELS, type PaymentMethod } from '@/types/finance';
import {
  PO_STATUS_LABELS,
  type PurchaseOrderItemRow,
  type PurchaseOrderPaymentRow,
  type PurchaseOrderRow,
  type VendorRow,
} from '@/types/procurement';

export const metadata: Metadata = {
  title: 'Print Purchase Order — A4',
};

export const instant = false;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface PrintPoPageProps {
  params: Promise<{ id: string }>;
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

async function PrintPoContent({ params }: PrintPoPageProps) {
  const session = await requireRoleForPage(['CEO', 'ADMIN']);
  const { id } = await params;

  if (!UUID_REGEX.test(id)) notFound();

  const allowed =
    session.profile.role_code === 'CEO' ||
    hasPermission(session, 'procurement.manage') ||
    hasPermission(session, 'inventory.manage');

  if (!allowed) redirect('/portal/unauthorized');

  const supabase = await createClient();
  const [poRes, itemsRes, paymentsRes, settingsRes] = await Promise.all([
    supabase.from('purchase_orders').select('*').eq('id', id).maybeSingle(),
    supabase
      .from('purchase_order_items')
      .select('*')
      .eq('purchase_order_id', id)
      .order('sort_order', { ascending: true }),
    supabase
      .from('purchase_order_payments')
      .select('*')
      .eq('purchase_order_id', id)
      .eq('status', 'active')
      .order('created_at', { ascending: true }),
    supabase.from('company_billing_settings').select('*').eq('id', 1).maybeSingle(),
  ]);

  if (!poRes.data) notFound();
  const po = poRes.data as PurchaseOrderRow;
  const items = (itemsRes.data ?? []) as PurchaseOrderItemRow[];
  const payments = (paymentsRes.data ?? []) as PurchaseOrderPaymentRow[];
  const settings = settingsRes.error
    ? null
    : ((settingsRes.data ?? null) as CompanyBillingSettingsRow | null);

  const [vendorRes, approverRes] = await Promise.all([
    supabase.from('vendors').select('*').eq('id', po.vendor_id).maybeSingle(),
    po.approved_by
      ? supabase.from('profiles').select('full_name').eq('id', po.approved_by).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const vendor = (vendorRes.data ?? null) as VendorRow | null;
  const approverName =
    (approverRes.data as { full_name?: string } | null)?.full_name ??
    settings?.default_signatory_name ??
    'Authorised Signatory';

  const txIds = payments.map((p) => p.transaction_id);
  const txLookup = new Map<
    string,
    {
      tx_code: string;
      payment_method: PaymentMethod | null;
      payment_reference: string | null;
      paid_date: string | null;
    }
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

  const printStyle =
    '@media print { @page { size: A4; margin: 12mm; } html, body { background: #ffffff !important; } }';

  return (
    <div className="min-h-screen bg-slate-100 pb-12 print:bg-white print:pb-0">
      <style>{printStyle}</style>
      <PoPrintControls poCode={po.po_code} />

      <main className="mx-auto my-6 w-full max-w-[210mm] rounded-lg border border-border bg-white p-8 shadow-sm sm:p-10 print:my-0 print:max-w-none print:rounded-none print:border-0 print:p-2 print:shadow-none">
        {/* Letterhead */}
        <div className="flex flex-col justify-between gap-6 border-b-2 border-brand-navy pb-6 sm:flex-row">
          <div className="space-y-1">
            <p className="text-2xl font-bold tracking-tight text-brand-navy">
              {settings?.company_name ?? 'Eight & Eight'}
            </p>
            {settings?.tagline ? (
              <p className="text-xs font-medium text-muted-foreground">{settings.tagline}</p>
            ) : null}
            <div className="space-y-0.5 pt-2 text-xs text-slate-600">
              {settings?.address ? (
                <p className="whitespace-pre-line">{settings.address}</p>
              ) : null}
              {settings?.phone || settings?.email || settings?.website ? (
                <p>
                  {[settings.phone, settings.email, settings.website]
                    .filter(Boolean)
                    .join(' • ')}
                </p>
              ) : null}
              {settings?.rc_number || settings?.tax_id ? (
                <p className="font-semibold text-brand-navy">
                  {[
                    settings.rc_number ? `RC: ${settings.rc_number}` : null,
                    settings.tax_id ? `TIN: ${settings.tax_id}` : null,
                  ]
                    .filter(Boolean)
                    .join(' | ')}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5 sm:text-right">
            <p className="text-lg font-extrabold uppercase tracking-wider text-brand-gold">
              Purchase Order
            </p>
            <p className="font-mono text-sm font-bold text-brand-navy">{po.po_code}</p>
            <div className="space-y-0.5 text-xs text-slate-600">
              <p>
                <span className="text-muted-foreground">Order Date: </span>
                <span className="font-semibold text-brand-navy">
                  {formatWatDate(po.order_date)}
                </span>
              </p>
              {po.expected_delivery_date ? (
                <p>
                  <span className="text-muted-foreground">Expected Delivery: </span>
                  <span className="font-semibold text-brand-navy">
                    {formatWatDate(po.expected_delivery_date)}
                  </span>
                </p>
              ) : null}
              <p>
                <span className="text-muted-foreground">Status: </span>
                <span className="font-semibold text-brand-navy">
                  {PO_STATUS_LABELS[po.status].toUpperCase()}
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Status Banners */}
        {po.status === 'draft' || po.status === 'pending_approval' ? (
          <div className="mt-5 rounded-md border-2 border-amber-400 bg-amber-50 px-4 py-2.5 text-center text-xs font-bold uppercase tracking-wide text-amber-900">
            {po.status === 'draft'
              ? 'DRAFT — NOT YET APPROVED FOR SUPPLIER DISPATCH'
              : 'PENDING CEO APPROVAL — NOT YET AUTHORISED'}
          </div>
        ) : null}

        {po.status === 'cancelled' ? (
          <div className="mt-5 rounded-md border-2 border-red-400 bg-red-50 px-4 py-2.5 text-center text-xs font-bold uppercase tracking-wide text-red-700">
            CANCELLED PURCHASE ORDER &mdash; {po.cancel_reason ?? 'Cancelled'}
          </div>
        ) : null}

        {po.payment_status === 'paid' && po.status !== 'cancelled' ? (
          <div className="mt-5 rounded-md border-2 border-emerald-500 bg-emerald-50 px-4 py-2 text-center text-xs font-extrabold uppercase tracking-widest text-emerald-800">
            PAID IN FULL
          </div>
        ) : null}

        {/* Vendor & Delivery */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-md bg-slate-50 p-4 text-xs">
            <p className="font-bold uppercase tracking-wide text-brand-navy">Supplier / Vendor</p>
            <p className="mt-1.5 text-sm font-bold text-brand-navy">
              {vendor?.name ?? 'Unknown Vendor'}
            </p>
            {vendor?.contact_person ? (
              <p className="text-slate-700">Attn: {vendor.contact_person}</p>
            ) : null}
            {vendor?.address ? (
              <p className="mt-1 whitespace-pre-line text-slate-600">{vendor.address}</p>
            ) : null}
            {vendor?.phone || vendor?.email ? (
              <p className="mt-1 text-slate-600">
                {[vendor.phone, vendor.email].filter(Boolean).join(' • ')}
              </p>
            ) : null}
          </div>

          <div className="rounded-md bg-slate-50 p-4 text-xs">
            <p className="font-bold uppercase tracking-wide text-brand-navy">Order Summary</p>
            <p className="mt-1.5 text-sm font-bold text-brand-navy">{po.title}</p>
            {po.delivery_location ? (
              <p className="mt-1 text-slate-700">
                <strong>Deliver To:</strong> {po.delivery_location}
              </p>
            ) : null}
          </div>
        </div>

        {/* Line Items */}
        <div className="mt-6 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="bg-brand-navy text-white">
                <th className="w-10 px-3 py-2.5 font-semibold">#</th>
                <th className="px-3 py-2.5 font-semibold">Description</th>
                <th className="w-20 px-3 py-2.5 font-semibold">Unit</th>
                <th className="w-16 px-3 py-2.5 text-right font-semibold">Qty</th>
                <th className="w-16 px-3 py-2.5 text-right font-semibold">Rcvd</th>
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
                    {Number(item.quantity_ordered)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                    {Number(item.quantity_received)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {formatMoney(item.unit_price_ngn, po.currency)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-brand-navy tabular-nums">
                    {formatMoney(item.line_total_ngn, po.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals & Vendor Bank */}
        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <div className="text-xs">
            {vendor?.bank_name || vendor?.bank_account_number ? (
              <div className="rounded-md border border-border p-3.5">
                <p className="font-bold uppercase tracking-wide text-brand-navy">
                  Supplier Bank Details
                </p>
                <div className="mt-1.5 space-y-0.5 text-slate-700">
                  {vendor.bank_name ? <p>Bank: {vendor.bank_name}</p> : null}
                  {vendor.bank_account_name ? (
                    <p>Account Name: {vendor.bank_account_name}</p>
                  ) : null}
                  {vendor.bank_account_number ? (
                    <p className="font-bold text-brand-navy">
                      Account No: {vendor.bank_account_number}
                    </p>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>

          <div className="space-y-1.5 rounded-md bg-slate-50 p-4 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="font-semibold tabular-nums">
                {formatMoney(po.subtotal_ngn, po.currency)}
              </span>
            </div>
            {Number(po.discount_ngn) > 0 ? (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Discount</span>
                <span className="font-semibold text-red-700 tabular-nums">
                  &minus;{formatMoney(po.discount_ngn, po.currency)}
                </span>
              </div>
            ) : null}
            <div className="flex justify-between">
              <span className="text-muted-foreground">VAT ({Number(po.vat_rate)}%)</span>
              <span className="font-semibold tabular-nums">
                {formatMoney(po.vat_ngn, po.currency)}
              </span>
            </div>
            <div className="flex justify-between border-t border-border pt-1.5 text-sm font-bold text-brand-navy">
              <span>PO Total</span>
              <span className="tabular-nums">{formatMoney(po.total_ngn, po.currency)}</span>
            </div>
            <div className="flex justify-between text-emerald-700">
              <span>Amount Paid</span>
              <span className="font-semibold tabular-nums">
                {formatMoney(po.amount_paid_ngn, po.currency)}
              </span>
            </div>
            <div className="flex justify-between border-t-2 border-brand-navy pt-2 text-sm font-extrabold text-brand-navy">
              <span>Balance Due</span>
              <span className="tabular-nums">{formatMoney(po.balance_due_ngn, po.currency)}</span>
            </div>
          </div>
        </div>

        {payments.length > 0 ? (
          <div className="mt-6 rounded-md border border-border p-3.5 text-xs">
            <p className="mb-2 font-bold uppercase tracking-wide text-brand-navy">
              Disbursed Payments
            </p>
            <div className="space-y-1">
              {payments.map((pay) => {
                const tx = txLookup.get(pay.transaction_id);
                return (
                  <div key={pay.id} className="flex flex-wrap justify-between gap-2 text-slate-700">
                    <span>
                      {tx?.tx_code ?? 'Verified Expense'}
                      {tx?.paid_date ? ` • ${formatWatDate(tx.paid_date)}` : ''}
                      {tx?.payment_method
                        ? ` • ${PAYMENT_METHOD_LABELS[tx.payment_method] ?? tx.payment_method}`
                        : ''}
                      {tx?.payment_reference ? ` • Ref: ${tx.payment_reference}` : ''}
                    </span>
                    <span className="font-semibold text-emerald-700 tabular-nums">
                      {formatMoney(pay.amount_ngn, po.currency)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {po.terms || po.notes ? (
          <div className="mt-8 space-y-2 border-t border-border pt-4 text-xs text-slate-600">
            {po.terms ? (
              <p>
                <strong className="text-brand-navy">Terms: </strong>
                {po.terms}
              </p>
            ) : null}
            {po.notes ? <p className="italic">{po.notes}</p> : null}
          </div>
        ) : null}

        <div className="mt-12 flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <p className="text-[11px] text-muted-foreground">
            {po.approved_at
              ? `Approved by CEO on ${formatWatDate(po.approved_at)} (WAT).`
              : 'Draft / pending preview — requires CEO approval before dispatch.'}
          </p>
          <div className="min-w-[200px] border-t border-brand-navy pt-2 text-right text-xs">
            <p className="font-bold text-brand-navy">{approverName}</p>
            <p className="text-muted-foreground">
              {settings?.default_signatory_title ?? 'Chief Executive Officer'}
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function PrintPurchaseOrderPage(props: PrintPoPageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl px-4 py-12">
          <LoadingState rows={6} />
        </div>
      }
    >
      <PrintPoContent {...props} />
    </Suspense>
  );
}