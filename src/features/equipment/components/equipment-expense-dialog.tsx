'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Banknote, Loader2, X } from 'lucide-react';
import {
  recordEquipmentAssignmentExpenseAction,
  recordEquipmentPurchaseExpenseAction,
  recordMaintenanceExpenseAction,
} from '@/features/equipment/actions';
import { formatNgn } from '@/lib/finance-utils';
import { PAYMENT_METHOD_VALUES } from '@/lib/validations/equipment';
import type {
  EquipmentAssetView,
  EquipmentAssignmentView,
  EquipmentMaintenanceLogView,
} from '@/types/equipment';
import { PAYMENT_METHOD_LABELS, type PaymentMethod } from '@/types/finance';

export type EquipmentExpenseTarget =
  | {
      kind: 'purchase';
      mode: 'create' | 'settle';
      asset: EquipmentAssetView;
    }
  | {
      kind: 'maintenance';
      mode: 'create' | 'settle';
      log: EquipmentMaintenanceLogView;
    }
  | {
      kind: 'assignment';
      mode: 'create' | 'settle';
      assignment: EquipmentAssignmentView;
    };

interface ProjectChoice {
  id: string;
  code: string;
  name: string;
}

const INPUT_CLASS =
  'h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus:border-brand-navy focus:outline-none focus:ring-1 focus:ring-brand-navy';
const LABEL_CLASS = 'block text-xs font-medium text-slate-700';

export function EquipmentExpenseDialog({
  target,
  projects,
  canRecordExpense,
  todayIso,
  onClose,
  onSuccess,
  onError,
}: {
  target: EquipmentExpenseTarget;
  projects: ProjectChoice[];
  canRecordExpense: boolean;
  todayIso: string;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}) {
  const router = useRouter();
  const isPurchase = target.kind === 'purchase';
  const isAssignment = target.kind === 'assignment';
  const isSettle = target.mode === 'settle';

  const defaultAmount = isPurchase
    ? Number(target.asset.purchase_cost_ngn ?? 0)
    : isAssignment
      ? Number(target.assignment.mobilization_cost_ngn ?? 0)
      : Number(
          Number(target.log.actual_cost_ngn ?? 0) > 0
            ? target.log.actual_cost_ngn
            : (target.log.estimated_cost_ngn ?? 0)
        );

  const defaultDate = isPurchase
    ? target.asset.purchase_date || todayIso
    : isAssignment
      ? target.assignment.checked_out_date || todayIso
      : target.log.completed_date ||
        target.log.started_date ||
        target.log.scheduled_date ||
        todayIso;

  const initialStatus: 'pending_approval' | 'paid' = isSettle
    ? 'paid'
    : isPurchase && canRecordExpense
      ? 'paid'
      : 'pending_approval';

  const [amountNgn, setAmountNgn] = useState(defaultAmount > 0 ? String(defaultAmount) : '');
  const [txDate, setTxDate] = useState(defaultDate);
  const [expenseStatus, setExpenseStatus] = useState<'pending_approval' | 'paid'>(
    initialStatus
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('bank_transfer');
  const [paymentReference, setPaymentReference] = useState(
    target.kind === 'maintenance' ? (target.log.invoice_reference ?? '') : ''
  );
  const [projectId, setProjectId] = useState(
    isPurchase ? (target.asset.current_project_id ?? '') : ''
  );
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const blockedSettle = isSettle && !canRecordExpense;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (blockedSettle) return;

    const numericAmount = Number(amountNgn.replace(/,/g, '').trim());
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      onError('Enter a valid amount greater than zero.');
      return;
    }

    setSubmitting(true);
    try {
      if (target.kind === 'purchase') {
        const res = await recordEquipmentPurchaseExpenseAction({
          equipmentId: target.asset.id,
          amountNgn: numericAmount,
          expenseStatus,
          transactionDate: txDate,
          paymentMethod: expenseStatus === 'paid' ? paymentMethod : undefined,
          paymentReference: expenseStatus === 'paid' ? paymentReference : '',
          projectId,
          note,
        });
        if (!res.ok || !res.data) {
          onError(res.error ?? 'Could not record equipment purchase expense.');
          return;
        }
        router.refresh();
        onSuccess(
          `${isSettle ? 'Settled' : 'Posted'} ${res.data.assetCode} purchase (${formatNgn(
            res.data.amountNgn
          )}) in Finance as ${res.data.txCode} (${res.data.status}).`
        );
      } else if (target.kind === 'assignment') {
        const res = await recordEquipmentAssignmentExpenseAction({
          assignmentId: target.assignment.id,
          amountNgn: numericAmount,
          expenseStatus,
          transactionDate: txDate,
          paymentMethod: expenseStatus === 'paid' ? paymentMethod : undefined,
          paymentReference: expenseStatus === 'paid' ? paymentReference : '',
          note,
        });
        if (!res.ok || !res.data) {
          onError(res.error ?? 'Could not record mobilization expense.');
          return;
        }
        router.refresh();
        onSuccess(
          `${isSettle ? 'Settled' : 'Posted'} ${res.data.assignmentCode} mobilization (${formatNgn(
            res.data.amountNgn
          )}) in Finance as ${res.data.txCode} (${res.data.status}).`
        );
      } else {
        const res = await recordMaintenanceExpenseAction({
          logId: target.log.id,
          amountNgn: numericAmount,
          expenseStatus,
          transactionDate: txDate,
          paymentMethod: expenseStatus === 'paid' ? paymentMethod : undefined,
          paymentReference: expenseStatus === 'paid' ? paymentReference : '',
          note,
        });
        if (!res.ok || !res.data) {
          onError(res.error ?? 'Could not record maintenance expense.');
          return;
        }
        router.refresh();
        onSuccess(
          `${isSettle ? 'Settled' : 'Posted'} ${res.data.maintenanceCode} (${formatNgn(
            res.data.amountNgn
          )}) in Finance as ${res.data.txCode} (${res.data.status}).`
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  const title =
    target.kind === 'purchase'
      ? isSettle
        ? `Settle Equipment Purchase — ${target.asset.asset_code}`
        : `Post Equipment Purchase to Finance — ${target.asset.asset_code}`
      : target.kind === 'assignment'
        ? isSettle
          ? `Mark Mobilization Paid — ${target.assignment.assignment_code}`
          : `Post Mobilization Expense — ${target.assignment.assignment_code}`
        : isSettle
          ? `Mark Maintenance Expense Paid — ${target.log.maintenance_code}`
          : `Record Maintenance Expense — ${target.log.maintenance_code}`;

  const subtitle =
    target.kind === 'purchase'
      ? `${target.asset.name}${target.asset.purchaseTxCode ? ` · Linked ${target.asset.purchaseTxCode}` : ''}`
      : target.kind === 'assignment'
        ? `${target.assignment.assetCode ?? ''} · ${target.assignment.assetName ?? ''}${target.assignment.txCode ? ` · Linked ${target.assignment.txCode}` : ''}`
        : `${target.log.assetCode ?? ''} · ${target.log.title}${target.log.txCode ? ` · Linked ${target.log.txCode}` : ''}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-start gap-2.5">
            <Banknote className="mt-0.5 size-5 shrink-0 text-emerald-700" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-semibold text-brand-navy">{title}</h3>
              <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {blockedSettle ? (
            <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                CEO or <strong>finance.release_money</strong> permission is required to mark an
                existing Finance entry as paid.
              </span>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={LABEL_CLASS} htmlFor="exp-dlg-amt">
                Amount (NGN) *
              </label>
              <input
                id="exp-dlg-amt"
                type="number"
                required
                min="0.01"
                step="0.01"
                value={amountNgn}
                onChange={(e) => setAmountNgn(e.target.value)}
                placeholder="e.g. 100000"
                className={`${INPUT_CLASS} mt-1`}
              />
            </div>

            <div>
              <label className={LABEL_CLASS} htmlFor="exp-dlg-date">
                Transaction Date (WAT) *
              </label>
              <input
                id="exp-dlg-date"
                type="date"
                required
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                className={`${INPUT_CLASS} mt-1`}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={LABEL_CLASS} htmlFor="exp-dlg-status">
                Finance Entry Status *
              </label>
              <select
                id="exp-dlg-status"
                value={expenseStatus}
                disabled={isSettle}
                onChange={(e) =>
                  setExpenseStatus(e.target.value as 'pending_approval' | 'paid')
                }
                className={`${INPUT_CLASS} mt-1 disabled:bg-slate-100`}
              >
                {!isSettle ? (
                  <option value="pending_approval">Pending Approval</option>
                ) : null}
                {canRecordExpense ? (
                  <option value="paid">Paid / Settled</option>
                ) : null}
              </select>
            </div>

            {isPurchase ? (
              <div>
                <label className={LABEL_CLASS} htmlFor="exp-dlg-proj">
                  Linked Project (optional)
                </label>
                <select
                  id="exp-dlg-proj"
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className={`${INPUT_CLASS} mt-1`}
                >
                  <option value="">Company Asset / Unlinked</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code ? `${p.code} — ` : ''}
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>

          {expenseStatus === 'paid' ? (
            <div className="grid gap-3 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-emerald-900" htmlFor="exp-dlg-pm">
                  Payment Method *
                </label>
                <select
                  id="exp-dlg-pm"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="mt-1 h-9 w-full rounded-md border border-emerald-300 bg-white px-2.5 text-sm text-slate-900"
                >
                  {PAYMENT_METHOD_VALUES.map((pm) => (
                    <option key={pm} value={pm}>
                      {PAYMENT_METHOD_LABELS[pm]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-emerald-900" htmlFor="exp-dlg-ref">
                  Transfer / Invoice Ref.
                </label>
                <input
                  id="exp-dlg-ref"
                  type="text"
                  maxLength={120}
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder="Optional reference"
                  className="mt-1 h-9 w-full rounded-md border border-emerald-300 bg-white px-2.5 text-sm text-slate-900"
                />
              </div>
            </div>
          ) : (
            <p className="rounded-md border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
              This will appear immediately in the Finance ledger as{' '}
              <strong>Pending Approval</strong> tagged under{' '}
              <strong>
                {isPurchase
                  ? 'Equipment Purchase'
                  : isAssignment
                    ? 'Equipment Mobilization'
                    : 'Equipment Maintenance'}
              </strong>
              .
            </p>
          )}

          <div>
            <label className={LABEL_CLASS} htmlFor="exp-dlg-note">
              Note (optional)
            </label>
            <textarea
              id="exp-dlg-note"
              rows={2}
              maxLength={1000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional narration for the Finance ledger..."
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-brand-navy focus:outline-none focus:ring-1 focus:ring-brand-navy"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-md border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || blockedSettle}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-navy px-4 text-xs font-semibold text-white hover:bg-brand-navy-light disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : null}
              {submitting
                ? 'Posting...'
                : isSettle
                  ? 'Confirm Paid'
                  : expenseStatus === 'paid'
                    ? 'Post Paid Expense'
                    : 'Post Pending Expense'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}