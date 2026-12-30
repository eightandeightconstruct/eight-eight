import type { PermissionKey } from '@/lib/permissions/catalog';
import { ALLOWED_FINANCE_RECEIPT_MIME_TYPES } from '@/lib/validations/finance';
import {
  TRANSACTION_SOURCE_MODULE_LABELS,
  type ExpenseRequestStatus,
  type FinanceHistoryRow,
  type FinancialTransactionRow,
  type TransactionDirection,
  type TransactionSourceModule,
  type TransactionStatus,
} from '@/types/finance';

export const FINANCE_LEDGER_KEYS: readonly PermissionKey[] = [
  'finance.view_dashboard',
  'finance.view_transactions',
  'finance.calculate',
  'finance.view_reports',
  'finance.prepare_transaction',
  'finance.record_expenses',
  'finance.record_transaction',
  'finance.manage_transactions',
  'finance.approve_payments',
  'finance.authorise_payments',
  'finance.release_money',
];

export const FINANCE_SUMMARY_KEYS: readonly PermissionKey[] = [
  'finance.view_dashboard',
  'finance.view_transactions',
  'finance.calculate',
  'finance.view_reports',
];

export const ALL_FINANCE_KEYS: readonly PermissionKey[] = [
  ...FINANCE_LEDGER_KEYS,
  'finance.approve_expense_requests',
];

export interface FinanceHistoryView extends FinanceHistoryRow {
  actorName: string;
}

export function hasAnyKey(
  permissions: Record<string, boolean>,
  keys: readonly PermissionKey[]
): boolean {
  return keys.some((key) => Boolean(permissions[key]));
}

export function hasAnyFinancePermission(
  permissions: Record<string, boolean>
): boolean {
  return hasAnyKey(permissions, ALL_FINANCE_KEYS);
}

export function canViewFinanceLedger(
  role: string,
  permissions: Record<string, boolean>
): boolean {
  if (role === 'CEO') return true;
  if (role !== 'ADMIN') return false;
  return hasAnyKey(permissions, FINANCE_LEDGER_KEYS);
}

export function formatNgn(amount: number | string): string {
  const num = Number(amount);
  if (!Number.isFinite(num)) return 'NGN 0';
  const abs = Math.abs(num).toLocaleString('en-NG', {
    maximumFractionDigits: 2,
  });
  return num < 0 ? `-NGN ${abs}` : `NGN ${abs}`;
}

export function isMissingTableError(code?: string): boolean {
  return code === '42P01' || code === 'PGRST205';
}

export function txStatusBadgeClass(status: TransactionStatus): string {
  switch (status) {
    case 'draft':
      return 'border-slate-300 bg-slate-100 text-slate-700';
    case 'pending_approval':
      return 'border-brand-gold/60 bg-brand-gold-soft text-brand-navy';
    case 'approved':
      return 'border-sky-200 bg-sky-50 text-sky-800';
    case 'authorised':
      return 'border-indigo-200 bg-indigo-50 text-indigo-800';
    case 'paid':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'voided':
      return 'border-red-200 bg-red-50 text-red-700 line-through';
  }
}

export function reqStatusBadgeClass(status: ExpenseRequestStatus): string {
  switch (status) {
    case 'draft':
      return 'border-slate-300 bg-slate-100 text-slate-700';
    case 'submitted':
      return 'border-brand-gold/60 bg-brand-gold-soft text-brand-navy';
    case 'approved':
      return 'border-sky-200 bg-sky-50 text-sky-800';
    case 'returned':
      return 'border-amber-300 bg-amber-50 text-amber-800';
    case 'rejected':
      return 'border-red-200 bg-red-50 text-red-700';
    case 'paid':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'cancelled':
      return 'border-slate-200 bg-slate-50 text-slate-500';
  }
}

export function resolveSourceModule(
  sourceModule?: TransactionSourceModule | null,
  direction?: TransactionDirection
): TransactionSourceModule {
  if (
    sourceModule &&
    Object.prototype.hasOwnProperty.call(TRANSACTION_SOURCE_MODULE_LABELS, sourceModule)
  ) {
    return sourceModule;
  }
  return direction === 'income' ? 'general_income' : 'general_expense';
}

export function resolveSourceModuleLabel(
  sourceModule?: TransactionSourceModule | null,
  direction?: TransactionDirection
): string {
  return TRANSACTION_SOURCE_MODULE_LABELS[resolveSourceModule(sourceModule, direction)];
}

export function sourceModuleBadgeClass(
  sourceModule?: TransactionSourceModule | null,
  direction?: TransactionDirection
): string {
  switch (resolveSourceModule(sourceModule, direction)) {
    case 'equipment_purchase':
      return 'border-purple-200 bg-purple-50 text-purple-800';
    case 'equipment_maintenance':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'equipment_assignment':
      return 'border-cyan-200 bg-cyan-50 text-cyan-800';
    case 'procurement_po':
      return 'border-indigo-200 bg-indigo-50 text-indigo-800';
    case 'assignment_expense':
      return 'border-blue-200 bg-blue-50 text-blue-800';
    case 'project_expense':
      return 'border-slate-300 bg-slate-100 text-slate-800';
    case 'expense_request':
      return 'border-orange-200 bg-orange-50 text-orange-800';
    case 'invoice_payment':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'project_income':
      return 'border-teal-200 bg-teal-50 text-teal-800';
    case 'general_expense':
      return 'border-slate-200 bg-slate-50 text-slate-700';
    case 'general_income':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  }
}

export function resolveTransactionSourceHref(
  tx: Pick<
    FinancialTransactionRow,
    'direction' | 'source_module' | 'project_id' | 'assignment_id' | 'equipment_id'
  >
): string | null {
  switch (resolveSourceModule(tx.source_module, tx.direction)) {
    case 'equipment_purchase':
    case 'equipment_maintenance':
    case 'equipment_assignment':
      return '/portal/equipment';
    case 'procurement_po':
      return '/portal/procurement';
    case 'assignment_expense':
      if (tx.assignment_id) return `/portal/assignments/${tx.assignment_id}`;
      return tx.project_id ? `/portal/projects/${tx.project_id}` : null;
    case 'project_expense':
    case 'project_income':
      return tx.project_id ? `/portal/projects/${tx.project_id}` : null;
    case 'expense_request':
      return '/portal/finance?tab=requests';
    case 'invoice_payment':
      return '/portal/invoices';
    case 'general_expense':
    case 'general_income':
      return null;
  }
}

const EXT_TO_RECEIPT: Record<string, { mime: string; ext: string }> = {
  jpg: { mime: 'image/jpeg', ext: 'jpg' },
  jpeg: { mime: 'image/jpeg', ext: 'jpg' },
  png: { mime: 'image/png', ext: 'png' },
  webp: { mime: 'image/webp', ext: 'webp' },
  heic: { mime: 'image/heic', ext: 'heic' },
  pdf: { mime: 'application/pdf', ext: 'pdf' },
};

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'application/pdf': 'pdf',
};

export function resolveFinanceReceiptMeta(
  fileName: string,
  rawMime: string
): { mime: string; ext: string } | null {
  const normalized = rawMime.trim().toLowerCase();
  if ((ALLOWED_FINANCE_RECEIPT_MIME_TYPES as readonly string[]).includes(normalized)) {
    return { mime: normalized, ext: MIME_TO_EXT[normalized] ?? 'bin' };
  }
  const dot = fileName.lastIndexOf('.');
  if (dot >= 0) {
    const ext = fileName.slice(dot + 1).toLowerCase();
    return EXT_TO_RECEIPT[ext] ?? null;
  }
  return null;
}