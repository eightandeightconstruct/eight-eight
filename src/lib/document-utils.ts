import type { PermissionKey } from '@/lib/permissions/catalog';
import type {
  DocumentLineItemInput,
  InvoiceStatus,
  QuotationStatus,
  ReceiptStatus,
} from '@/types/documents';

export const DOCUMENT_PERMISSION_KEYS: readonly PermissionKey[] = [
  'documents.generate_invoices',
  'documents.generate_receipts',
  'documents.generate_quotations',
];

export function hasAnyDocumentPermission(
  permissions: Partial<Record<string, boolean>>
): boolean {
  return DOCUMENT_PERMISSION_KEYS.some((key) => Boolean(permissions[key]));
}

export function canAccessDocumentsModule(
  role: string,
  permissions: Partial<Record<string, boolean>>
): boolean {
  if (role === 'CEO') return true;
  if (role !== 'ADMIN') return false;
  return hasAnyDocumentPermission(permissions);
}

export function isMissingBillingTableError(code?: string): boolean {
  return code === '42P01' || code === 'PGRST205';
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function computeDocumentTotals(
  items: readonly Pick<DocumentLineItemInput, 'quantity' | 'unitPriceNgn'>[],
  discountNgn: number,
  vatRate: number
): { subtotal: number; discount: number; taxable: number; vat: number; total: number } {
  const subtotal = round2(
    items.reduce((sum, item) => {
      const qty = Number.isFinite(item.quantity) && item.quantity > 0 ? item.quantity : 0;
      const price =
        Number.isFinite(item.unitPriceNgn) && item.unitPriceNgn >= 0
          ? item.unitPriceNgn
          : 0;
      return sum + round2(qty * price);
    }, 0)
  );
  const discount = round2(
    Number.isFinite(discountNgn) && discountNgn > 0 ? discountNgn : 0
  );
  const taxable = round2(Math.max(0, subtotal - discount));
  const safeRate =
    Number.isFinite(vatRate) && vatRate >= 0 && vatRate <= 50 ? vatRate : 0;
  const vat = round2(taxable * (safeRate / 100));
  const total = round2(taxable + vat);
  return { subtotal, discount, taxable, vat, total };
}

export function invoiceStatusBadgeClass(status: InvoiceStatus): string {
  switch (status) {
    case 'draft':
      return 'border-slate-300 bg-slate-100 text-slate-700';
    case 'issued':
      return 'border-brand-gold/60 bg-brand-gold-soft text-brand-navy';
    case 'partially_paid':
      return 'border-sky-200 bg-sky-50 text-sky-800';
    case 'paid':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'voided':
      return 'border-red-200 bg-red-50 text-red-700 line-through';
  }
}

export function quotationStatusBadgeClass(status: QuotationStatus): string {
  switch (status) {
    case 'draft':
      return 'border-slate-300 bg-slate-100 text-slate-700';
    case 'sent':
      return 'border-sky-200 bg-sky-50 text-sky-800';
    case 'accepted':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'converted':
      return 'border-indigo-200 bg-indigo-50 text-indigo-800';
    case 'declined':
    case 'cancelled':
      return 'border-red-200 bg-red-50 text-red-700';
    case 'expired':
      return 'border-amber-300 bg-amber-50 text-amber-800';
  }
}

export function receiptStatusBadgeClass(status: ReceiptStatus): string {
  return status === 'issued'
    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
    : 'border-red-200 bg-red-50 text-red-700 line-through';
}