'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Ban,
  CheckCircle2,
  Edit3,
  FileSpreadsheet,
  FileText,
  Globe,
  Link2,
  Loader2,
  Plus,
  Printer,
  Receipt,
  Search,
  Send,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import {
  convertQuotationToInvoiceAction,
  deleteDraftInvoiceAction,
  deleteDraftQuotationAction,
  generatePaymentReceiptAction,
  issueInvoiceAction,
  linkTransactionToInvoiceAction,
  recordInvoicePaymentAction,
  updateQuotationStatusAction,
  voidInvoiceAction,
  voidPaymentReceiptAction,
} from '@/features/documents/actions';
import {
  DocumentEditorModal,
  type EditorProjectOption,
  type QuotePrefill,
} from '@/features/documents/components/document-editor-modal';
import {
  invoiceStatusBadgeClass,
  quotationStatusBadgeClass,
  receiptStatusBadgeClass,
} from '@/lib/document-utils';
import {
  INVOICE_STATUS_LABELS,
  QUOTATION_STATUS_LABELS,
  RECEIPT_STATUS_LABELS,
  type CompanyBillingSettingsRow,
  type InvoiceStatus,
  type InvoiceView,
  type PaymentReceiptView,
  type QuotationStatus,
  type QuotationView,
} from '@/types/documents';
import { PAYMENT_METHOD_LABELS, type PaymentMethod } from '@/types/finance';

export interface SettledIncomeOption {
  id: string;
  txCode: string;
  title: string;
  counterparty: string | null;
  amountNgn: number;
  allocatedNgn: number;
  availableNgn: number;
  paymentMethod: PaymentMethod | null;
  paymentReference: string | null;
  paidDate: string;
  projectId: string | null;
  projectCode: string | null;
  hasActiveReceipt: boolean;
}

export interface WebsiteQuoteRequestItem {
  id: string;
  clientName: string;
  companyName: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  status: string;
  createdAt: string;
}

export type WorkbenchTab = 'invoices' | 'quotations' | 'receipts' | 'requests';

interface DocumentsWorkbenchProps {
  initialTab: WorkbenchTab;
  defaultProjectId: string;
  settings: CompanyBillingSettingsRow | null;
  invoices: InvoiceView[];
  quotations: QuotationView[];
  receipts: PaymentReceiptView[];
  settledIncome: SettledIncomeOption[];
  websiteRequests: WebsiteQuoteRequestItem[];
  projects: EditorProjectOption[];
  isCeo: boolean;
  canManageInvoices: boolean;
  canManageQuotes: boolean;
  canManageReceipts: boolean;
  canRecordPayments: boolean;
  currentUserName: string;
}

const INPUT_CLASS =
  'h-9 w-full rounded-md border border-border bg-white px-2.5 text-sm text-brand-navy placeholder:text-muted-foreground/70 focus:border-brand-navy focus:outline-none focus:ring-2 focus:ring-brand-navy/15';

const LABEL_CLASS = 'block text-xs font-semibold text-brand-navy mb-1';

function todayWatIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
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

// --- Sub-modals (defined outside parent component for clean React 19 state) ---

function RecordPaymentModal({
  invoice,
  canGenerateReceipt,
  onClose,
  onDone,
}: {
  invoice: InvoiceView;
  canGenerateReceipt: boolean;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const balance = Number(invoice.balance_due_ngn ?? 0);
  const [amountInput, setAmountInput] = useState(String(balance));
  const [method, setMethod] = useState<PaymentMethod>('bank_transfer');
  const [reference, setReference] = useState('');
  const [paidDate, setPaidDate] = useState(todayWatIso());
  const [note, setNote] = useState('');
  const [issueReceipt, setIssueReceipt] = useState(canGenerateReceipt);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const amountNgn = Number(amountInput);
    if (!Number.isFinite(amountNgn) || amountNgn <= 0) {
      setError('Enter a valid amount greater than zero.');
      return;
    }
    if (amountNgn > balance + 0.001) {
      setError(`Amount cannot exceed balance due (${formatMoney(balance, invoice.currency)}).`);
      return;
    }

    startTransition(async () => {
      const res = await recordInvoicePaymentAction({
        invoiceId: invoice.id,
        amountNgn,
        paymentMethod: method,
        paymentReference: reference,
        paidDate,
        note,
        issueReceipt: canGenerateReceipt && issueReceipt,
      });
      if (!res.ok || !res.data) {
        setError(res.error ?? 'Could not record payment.');
        return;
      }
      const rcpNote = res.data.receiptCode ? ` and receipt ${res.data.receiptCode}` : '';
      onDone(`Recorded ${res.data.txCode}${rcpNote} for ${invoice.invoice_code}.`);
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-brand-navy/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Record Invoice Payment"
    >
      <div className="w-full max-w-lg rounded-xl border border-border bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-border px-5 py-4">
          <div>
            <h3 className="text-base font-bold text-brand-navy">
              Record New Payment
            </h3>
            <p className="text-xs text-muted-foreground">
              {invoice.invoice_code} &bull; Balance Due:{' '}
              <span className="font-semibold text-brand-navy">
                {formatMoney(balance, invoice.currency)}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            aria-label="Close modal"
            className="rounded p-1 text-muted-foreground hover:bg-secondary"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error ? (
            <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          ) : null}

          <p className="rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
            This creates a <strong>new</strong> settled INCOME transaction in Finance. If the
            payment is already logged in Finance, cancel and use{' '}
            <strong>Link Existing Payment</strong> instead to avoid double-counting.
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="pay-amount" className={LABEL_CLASS}>
                Amount ({invoice.currency})
              </label>
              <input
                id="pay-amount"
                type="number"
                required
                step="0.01"
                min="0.01"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="pay-date" className={LABEL_CLASS}>
                Payment Date (WAT)
              </label>
              <input
                id="pay-date"
                type="date"
                required
                value={paidDate}
                onChange={(e) => setPaidDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="pay-method" className={LABEL_CLASS}>
                Payment Method
              </label>
              <select
                id="pay-method"
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className={INPUT_CLASS}
              >
                {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABELS[m]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pay-ref" className={LABEL_CLASS}>
                Transfer Reference / ID
              </label>
              <input
                id="pay-ref"
                type="text"
                maxLength={120}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="e.g. NIP reference"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label htmlFor="pay-note" className={LABEL_CLASS}>
              Note (Optional)
            </label>
            <input
              id="pay-note"
              type="text"
              maxLength={1000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. 50% mobilization payment"
              className={INPUT_CLASS}
            />
          </div>

          {canGenerateReceipt ? (
            <label className="flex items-center gap-2 text-xs text-brand-navy">
              <input
                type="checkbox"
                checked={issueReceipt}
                onChange={(e) => setIssueReceipt(e.target.checked)}
                className="size-4 rounded border-border"
              />
              Automatically generate official Payment Receipt
            </label>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="h-9 rounded-md border border-border bg-white px-4 text-sm font-medium text-brand-navy"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {isPending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              Save Payment
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function LinkPaymentModal({
  invoice,
  candidates,
  onClose,
  onDone,
}: {
  invoice: InvoiceView;
  candidates: SettledIncomeOption[];
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const sorted = useMemo(() => {
    return [...candidates].sort((a, b) => {
      const aMatch = invoice.project_id && a.projectId === invoice.project_id ? 1 : 0;
      const bMatch = invoice.project_id && b.projectId === invoice.project_id ? 1 : 0;
      return bMatch - aMatch;
    });
  }, [candidates, invoice.project_id]);

  const balance = Number(invoice.balance_due_ngn ?? 0);
  const firstId = sorted[0]?.id ?? '';
  const [selectedTxId, setSelectedTxId] = useState(firstId);
  const selectedTx = sorted.find((t) => t.id === selectedTxId) ?? null;
  const [amountInput, setAmountInput] = useState(
    sorted[0] ? String(Math.min(sorted[0].availableNgn, balance)) : ''
  );
  const [issueReceipt, setIssueReceipt] = useState(true);
  const [error, setError] = useState<string | null>(null);

  function handleSelectTx(nextId: string) {
    setSelectedTxId(nextId);
    const found = sorted.find((t) => t.id === nextId);
    if (found) {
      setAmountInput(String(Math.min(found.availableNgn, balance)));
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (!selectedTx) {
      setError('Select an existing settled income transaction.');
      return;
    }
    const alloc = Number(amountInput);
    if (!Number.isFinite(alloc) || alloc <= 0) {
      setError('Allocation must be greater than zero.');
      return;
    }
    if (alloc > selectedTx.availableNgn + 0.001) {
      setError(
        `Amount exceeds unallocated transaction balance (${formatMoney(selectedTx.availableNgn, invoice.currency)}).`
      );
      return;
    }
    if (alloc > balance + 0.001) {
      setError(
        `Amount exceeds invoice balance due (${formatMoney(balance, invoice.currency)}).`
      );
      return;
    }

    startTransition(async () => {
      const res = await linkTransactionToInvoiceAction({
        invoiceId: invoice.id,
        transactionId: selectedTx.id,
        amountNgn: alloc,
        issueReceipt,
      });
      if (!res.ok || !res.data) {
        setError(res.error ?? 'Could not link transaction.');
        return;
      }
      const rcpNote = res.data.receiptCode ? ` and receipt ${res.data.receiptCode}` : '';
      onDone(
        `Linked ${res.data.txCode} (${formatMoney(res.data.allocatedNgn, invoice.currency)})${rcpNote} to ${invoice.invoice_code} — zero double-counting.`
      );
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-brand-navy/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Link Existing Finance Transaction"
    >
      <div className="w-full max-w-lg rounded-xl border border-border bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-border px-5 py-4">
          <div>
            <h3 className="text-base font-bold text-brand-navy">
              Link Existing Income Payment (CEO)
            </h3>
            <p className="text-xs text-muted-foreground">
              {invoice.invoice_code} &bull; Balance Due:{' '}
              <span className="font-semibold text-brand-navy">
                {formatMoney(balance, invoice.currency)}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            aria-label="Close modal"
            className="rounded p-1 text-muted-foreground hover:bg-secondary"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error ? (
            <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          ) : null}

          {sorted.length === 0 ? (
            <p className="rounded-md bg-secondary/50 px-3 py-4 text-center text-xs text-muted-foreground">
              No unallocated settled INCOME transactions are available in Finance right now.
            </p>
          ) : (
            <>
              <div>
                <label htmlFor="link-tx" className={LABEL_CLASS}>
                  Select Settled Income Transaction
                </label>
                <select
                  id="link-tx"
                  value={selectedTxId}
                  onChange={(e) => handleSelectTx(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {sorted.map((tx) => {
                    const sameProject =
                      invoice.project_id && tx.projectId === invoice.project_id;
                    return (
                      <option key={tx.id} value={tx.id}>
                        {sameProject ? '[Same Project] ' : ''}
                        {tx.txCode} — {formatMoney(tx.availableNgn, invoice.currency)} avail (
                        {tx.title})
                      </option>
                    );
                  })}
                </select>
                {selectedTx ? (
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    Payer: <strong className="text-brand-navy">{selectedTx.counterparty ?? '—'}</strong>{' '}
                    &bull; Date: {formatWatDate(selectedTx.paidDate)} &bull; Ref:{' '}
                    {selectedTx.paymentReference ?? '—'}
                  </p>
                ) : null}
              </div>

              <div>
                <label htmlFor="link-alloc" className={LABEL_CLASS}>
                  Amount to Allocate ({invoice.currency})
                </label>
                <input
                  id="link-alloc"
                  type="number"
                  required
                  step="0.01"
                  min="0.01"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-brand-navy">
                <input
                  type="checkbox"
                  checked={issueReceipt}
                  onChange={(e) => setIssueReceipt(e.target.checked)}
                  className="size-4 rounded border-border"
                />
                Generate Payment Receipt automatically (if none exists)
              </label>
            </>
          )}

          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="h-9 rounded-md border border-border bg-white px-4 text-sm font-medium text-brand-navy"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending || sorted.length === 0}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-navy px-4 text-sm font-semibold text-white hover:bg-brand-navy-light disabled:opacity-60"
            >
              {isPending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              Link Payment
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function GenerateReceiptModal({
  tx,
  invoices,
  currency,
  onClose,
  onDone,
}: {
  tx: SettledIncomeOption;
  invoices: InvoiceView[];
  currency: string;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [invoiceId, setInvoiceId] = useState('');
  const [receivedFor, setReceivedFor] = useState(tx.title);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await generatePaymentReceiptAction({
        transactionId: tx.id,
        invoiceId,
        receivedFor,
        notes,
      });
      if (!res.ok || !res.data) {
        setError(res.error ?? 'Could not generate receipt.');
        return;
      }
      onDone(`Generated payment receipt ${res.data.receipt_code} from ${tx.txCode}.`);
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-brand-navy/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Generate Payment Receipt"
    >
      <div className="w-full max-w-md rounded-xl border border-border bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-border px-5 py-4">
          <div>
            <h3 className="text-base font-bold text-brand-navy">
              Generate Payment Receipt
            </h3>
            <p className="text-xs text-muted-foreground">
              {tx.txCode} &bull; {formatMoney(tx.amountNgn, currency)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            aria-label="Close modal"
            className="rounded p-1 text-muted-foreground hover:bg-secondary"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error ? (
            <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          ) : null}

          <div>
            <label htmlFor="rcp-inv" className={LABEL_CLASS}>
              Related Invoice (Optional)
            </label>
            <select
              id="rcp-inv"
              value={invoiceId}
              onChange={(e) => setInvoiceId(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">— Standalone receipt —</option>
              {invoices
                .filter((i) => i.status !== 'draft' && i.status !== 'voided')
                .map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.invoice_code} — {i.client_name}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label htmlFor="rcp-for" className={LABEL_CLASS}>
              Being Payment For
            </label>
            <input
              id="rcp-for"
              type="text"
              maxLength={240}
              value={receivedFor}
              onChange={(e) => setReceivedFor(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label htmlFor="rcp-notes" className={LABEL_CLASS}>
              Notes (Optional)
            </label>
            <input
              id="rcp-notes"
              type="text"
              maxLength={1000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="h-9 rounded-md border border-border bg-white px-4 text-sm font-medium text-brand-navy"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-navy px-4 text-sm font-semibold text-white hover:bg-brand-navy-light disabled:opacity-60"
            >
              {isPending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              Issue Receipt
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function VoidDocModal({
  target,
  onClose,
  onDone,
}: {
  target: { kind: 'invoice' | 'receipt'; id: string; code: string };
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (reason.trim().length < 3) {
      setError('Enter a reason (at least 3 characters).');
      return;
    }
    startTransition(async () => {
      const res =
        target.kind === 'invoice'
          ? await voidInvoiceAction({ id: target.id, reason })
          : await voidPaymentReceiptAction({ id: target.id, reason });
      if (!res.ok) {
        setError(res.error ?? 'Could not void document.');
        return;
      }
      onDone(`Voided ${target.code}.`);
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-brand-navy/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Void ${target.code}`}
    >
      <div className="w-full max-w-md rounded-xl border border-border bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-border px-5 py-4">
          <h3 className="text-base font-bold text-red-700">
            Void {target.kind === 'invoice' ? 'Invoice' : 'Receipt'} — {target.code}
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            aria-label="Close modal"
            className="rounded p-1 text-muted-foreground hover:bg-secondary"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error ? (
            <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          ) : null}
          <div>
            <label htmlFor="void-reason" className={LABEL_CLASS}>
              Reason for Voiding (Audit Log)
            </label>
            <input
              id="void-reason"
              type="text"
              required
              minLength={3}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Issued in error / superseded by revised scope"
              className={INPUT_CLASS}
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="h-9 rounded-md border border-border bg-white px-4 text-sm font-medium text-brand-navy"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
            >
              {isPending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              Confirm Void
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// --- Main Workbench ---

type EditorState =
  | {
      key: string;
      kind: 'invoice';
      existingInvoice?: InvoiceView | null;
    }
  | {
      key: string;
      kind: 'quotation';
      existingQuotation?: QuotationView | null;
      prefillQuote?: QuotePrefill | null;
    };

export function DocumentsWorkbench({
  initialTab,
  defaultProjectId,
  settings,
  invoices,
  quotations,
  receipts,
  settledIncome,
  websiteRequests,
  projects,
  isCeo,
  canManageInvoices,
  canManageQuotes,
  canManageReceipts,
  canRecordPayments,
  currentUserName,
}: DocumentsWorkbenchProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [tab, setTab] = useState<WorkbenchTab>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState<'all' | InvoiceStatus>('all');
  const [quoteStatusFilter, setQuoteStatusFilter] = useState<'all' | QuotationStatus>('all');

  const [banner, setBanner] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [editorState, setEditorState] = useState<EditorState | null>(null);
  const [editorSeq, setEditorSeq] = useState(1);

  const [payModalInvoice, setPayModalInvoice] = useState<InvoiceView | null>(null);
  const [linkModalInvoice, setLinkModalInvoice] = useState<InvoiceView | null>(null);
  const [receiptModalTx, setReceiptModalTx] = useState<SettledIncomeOption | null>(null);
  const [voidModalTarget, setVoidModalTarget] = useState<{
    kind: 'invoice' | 'receipt';
    id: string;
    code: string;
  } | null>(null);

  const currency = settings?.default_currency || 'NGN';

  const kpis = useMemo(() => {
    let draftCount = 0;
    let issuedTotal = 0;
    let collectedTotal = 0;
    let balanceDueTotal = 0;

    for (const inv of invoices) {
      if (inv.status === 'draft') draftCount += 1;
      if (inv.status === 'issued' || inv.status === 'partially_paid' || inv.status === 'paid') {
        issuedTotal += Number(inv.total_ngn ?? 0);
        collectedTotal += Number(inv.amount_paid_ngn ?? 0);
        balanceDueTotal += Number(inv.balance_due_ngn ?? 0);
      }
    }
    return { draftCount, issuedTotal, collectedTotal, balanceDueTotal };
  }, [invoices]);

  const unallocatedIncome = useMemo(
    () => settledIncome.filter((tx) => tx.availableNgn > 0.009),
    [settledIncome]
  );

  const unreceiptedIncome = useMemo(
    () => settledIncome.filter((tx) => !tx.hasActiveReceipt),
    [settledIncome]
  );

  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (invoiceStatusFilter !== 'all' && inv.status !== invoiceStatusFilter) return false;
      if (!q) return true;
      return (
        inv.invoice_code.toLowerCase().includes(q) ||
        inv.title.toLowerCase().includes(q) ||
        inv.client_name.toLowerCase().includes(q) ||
        (inv.projectName ?? '').toLowerCase().includes(q) ||
        (inv.projectCode ?? '').toLowerCase().includes(q)
      );
    });
  }, [invoices, invoiceStatusFilter, searchQuery]);

  const filteredQuotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return quotations.filter((quo) => {
      if (quoteStatusFilter !== 'all' && quo.status !== quoteStatusFilter) return false;
      if (!q) return true;
      return (
        quo.quote_code.toLowerCase().includes(q) ||
        quo.title.toLowerCase().includes(q) ||
        quo.client_name.toLowerCase().includes(q) ||
        (quo.projectName ?? '').toLowerCase().includes(q)
      );
    });
  }, [quotations, quoteStatusFilter, searchQuery]);

  const filteredReceipts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return receipts;
    return receipts.filter(
      (rcp) =>
        rcp.receipt_code.toLowerCase().includes(q) ||
        rcp.payer_name.toLowerCase().includes(q) ||
        rcp.received_for.toLowerCase().includes(q) ||
        (rcp.txCode ?? '').toLowerCase().includes(q) ||
        (rcp.invoiceCode ?? '').toLowerCase().includes(q)
    );
  }, [receipts, searchQuery]);

  function openNewInvoice() {
    const seq = editorSeq;
    setEditorSeq(seq + 1);
    setEditorState({ key: `inv-new-${seq}`, kind: 'invoice', existingInvoice: null });
  }

  function openEditInvoice(inv: InvoiceView) {
    const seq = editorSeq;
    setEditorSeq(seq + 1);
    setEditorState({ key: `inv-edit-${inv.id}-${seq}`, kind: 'invoice', existingInvoice: inv });
  }

  function openNewQuotation(prefill?: QuotePrefill) {
    const seq = editorSeq;
    setEditorSeq(seq + 1);
    setEditorState({
      key: `quo-new-${seq}`,
      kind: 'quotation',
      existingQuotation: null,
      prefillQuote: prefill ?? null,
    });
  }

  function openEditQuotation(quo: QuotationView) {
    const seq = editorSeq;
    setEditorSeq(seq + 1);
    setEditorState({
      key: `quo-edit-${quo.id}-${seq}`,
      kind: 'quotation',
      existingQuotation: quo,
    });
  }

  function runIssueInvoice(inv: InvoiceView) {
    if (!window.confirm(`Formally issue ${inv.invoice_code} (${formatMoney(inv.total_ngn, inv.currency)})? This locks the header, bank details, and line items.`)) {
      return;
    }
    setBanner(null);
    startTransition(async () => {
      const res = await issueInvoiceAction({ id: inv.id });
      if (!res.ok) {
        setBanner({ kind: 'error', text: res.error ?? 'Could not issue invoice.' });
        return;
      }
      setBanner({
        kind: 'success',
        text: `Invoice ${inv.invoice_code} formally issued by CEO and locked.`,
      });
      router.refresh();
    });
  }

  function runDeleteDraftInvoice(inv: InvoiceView) {
    if (!window.confirm(`Delete draft invoice ${inv.invoice_code}?`)) return;
    setBanner(null);
    startTransition(async () => {
      const res = await deleteDraftInvoiceAction({ id: inv.id });
      if (!res.ok) {
        setBanner({ kind: 'error', text: res.error ?? 'Could not delete draft invoice.' });
        return;
      }
      setBanner({ kind: 'success', text: `Deleted draft ${inv.invoice_code}.` });
      router.refresh();
    });
  }

  function runDeleteDraftQuotation(quo: QuotationView) {
    if (!window.confirm(`Delete draft quotation ${quo.quote_code}?`)) return;
    setBanner(null);
    startTransition(async () => {
      const res = await deleteDraftQuotationAction({ id: quo.id });
      if (!res.ok) {
        setBanner({ kind: 'error', text: res.error ?? 'Could not delete draft quotation.' });
        return;
      }
      setBanner({ kind: 'success', text: `Deleted draft ${quo.quote_code}.` });
      router.refresh();
    });
  }

  function runQuoteStatus(quo: QuotationView, status: Exclude<QuotationStatus, 'draft' | 'converted'>) {
    setBanner(null);
    startTransition(async () => {
      const res = await updateQuotationStatusAction({ quotationId: quo.id, status });
      if (!res.ok) {
        setBanner({ kind: 'error', text: res.error ?? 'Could not update quotation status.' });
        return;
      }
      setBanner({
        kind: 'success',
        text: `${quo.quote_code} updated to ${QUOTATION_STATUS_LABELS[status]}.`,
      });
      router.refresh();
    });
  }

  function runConvertQuote(quo: QuotationView) {
    if (!window.confirm(`Convert ${quo.quote_code} into a Draft Invoice? (CEO will still need to issue the invoice.)`)) {
      return;
    }
    setBanner(null);
    startTransition(async () => {
      const res = await convertQuotationToInvoiceAction({ id: quo.id });
      if (!res.ok || !res.data) {
        setBanner({ kind: 'error', text: res.error ?? 'Could not convert quotation.' });
        return;
      }
      setBanner({
        kind: 'success',
        text: `Converted ${quo.quote_code} to Draft Invoice ${res.data.code}.`,
      });
      setTab('invoices');
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-brand-navy bg-brand-navy text-white">
          <CardContent className="pt-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-white/75">
              Issued Invoices Total
            </p>
            <p className="mt-2 text-2xl font-bold tabular-nums">
              {formatMoney(kpis.issuedTotal, currency)}
            </p>
            <p className="mt-1 text-xs text-white/70">
              {kpis.draftCount} draft(s) pending CEO issue
            </p>
          </CardContent>
        </Card>
        <Card className="border-border bg-white">
          <CardContent className="pt-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Collected on Invoices
            </p>
            <p className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">
              {formatMoney(kpis.collectedTotal, currency)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Linked to settled Finance entries
            </p>
          </CardContent>
        </Card>
        <Card className="border-border bg-white">
          <CardContent className="pt-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Balance Due (Clients)
            </p>
            <p className="mt-2 text-2xl font-bold text-amber-700 tabular-nums">
              {formatMoney(kpis.balanceDueTotal, currency)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Across issued &amp; partial invoices
            </p>
          </CardContent>
        </Card>
        <Card className="border-border bg-white">
          <CardContent className="pt-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Unlinked / Unreceipted
            </p>
            <p className="mt-2 text-2xl font-bold text-brand-navy tabular-nums">
              {unallocatedIncome.length} / {unreceiptedIncome.length}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Settled income tx awaiting link / receipt
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Feedback Banner */}
      {banner ? (
        <div
          role={banner.kind === 'error' ? 'alert' : 'status'}
          className={`flex items-start justify-between gap-3 rounded-md border px-4 py-3 text-sm ${
            banner.kind === 'error'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          <div className="flex items-start gap-2">
            {banner.kind === 'error' ? (
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Dismiss notification"
            className="rounded p-0.5 hover:bg-black/5"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Tabs + Primary Actions */}
      <div className="flex flex-col justify-between gap-3 border-b border-border pb-3 lg:flex-row lg:items-center">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'invoices', label: `Invoices (${invoices.length})`, icon: FileText },
              { id: 'quotations', label: `Quotations (${quotations.length})`, icon: FileSpreadsheet },
              { id: 'receipts', label: `Receipts (${receipts.length})`, icon: Receipt },
              { id: 'requests', label: `Website Requests (${websiteRequests.length})`, icon: Globe },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-brand-navy bg-brand-navy text-white'
                    : 'border-border bg-white text-brand-navy hover:bg-secondary/50'
                }`}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageQuotes ? (
            <button
              type="button"
              onClick={() => openNewQuotation()}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-brand-navy/30 bg-white px-3 text-xs font-semibold text-brand-navy hover:bg-secondary/50"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              New Quotation
            </button>
          ) : null}
          {canManageInvoices ? (
            <button
              type="button"
              onClick={openNewInvoice}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-navy px-3 text-xs font-semibold text-white hover:bg-brand-navy-light"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              New Invoice Draft
            </button>
          ) : null}
        </div>
      </div>

      {/* Search & Status Filter (Tabs 1–3) */}
      {tab !== 'requests' ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search
              className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search code, client, title, project..."
              className={`${INPUT_CLASS} pl-8`}
            />
          </div>

          {tab === 'invoices' ? (
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'draft', 'issued', 'partially_paid', 'paid', 'voided'] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setInvoiceStatusFilter(st)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                      invoiceStatusFilter === st
                        ? 'border-brand-navy bg-brand-navy text-white'
                        : 'border-border bg-white text-muted-foreground hover:text-brand-navy'
                    }`}
                  >
                    {st === 'all' ? 'All' : INVOICE_STATUS_LABELS[st].split(' (')[0]}
                  </button>
                )
              )}
            </div>
          ) : null}

          {tab === 'quotations' ? (
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'draft', 'sent', 'accepted', 'converted', 'declined', 'cancelled'] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setQuoteStatusFilter(st)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                      quoteStatusFilter === st
                        ? 'border-brand-navy bg-brand-navy text-white'
                        : 'border-border bg-white text-muted-foreground hover:text-brand-navy'
                    }`}
                  >
                    {st === 'all' ? 'All' : QUOTATION_STATUS_LABELS[st]}
                  </button>
                )
              )}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* TAB 1: INVOICES */}
      {tab === 'invoices' ? (
        <div className="space-y-3">
          {filteredInvoices.length === 0 ? (
            <Card className="border-border bg-white">
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No invoices match your filter yet. Create a draft invoice or convert a
                quotation to get started.
              </CardContent>
            </Card>
          ) : (
            filteredInvoices.map((inv) => {
              const paidNum = Number(inv.amount_paid_ngn ?? 0);
              const balNum = Number(inv.balance_due_ngn ?? 0);
              const isDraft = inv.status === 'draft';
              const isCollectible =
                inv.status === 'issued' || inv.status === 'partially_paid';

              return (
                <Card key={inv.id} className="border-border bg-white">
                  <CardContent className="space-y-3 pt-5">
                    <div className="flex flex-col justify-between gap-3 md:flex-row md:items-start">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-brand-navy">
                            {inv.invoice_code}
                          </span>
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${invoiceStatusBadgeClass(
                              inv.status
                            )}`}
                          >
                            {INVOICE_STATUS_LABELS[inv.status]}
                          </span>
                          {inv.projectCode ? (
                            <span className="rounded bg-secondary px-2 py-0.5 text-[11px] font-medium text-brand-navy">
                              {inv.projectCode} — {inv.projectName}
                            </span>
                          ) : null}
                        </div>
                        <p className="text-sm font-bold text-brand-navy">{inv.title}</p>
                        <p className="text-xs text-muted-foreground">
                          Client:{' '}
                          <span className="font-semibold text-brand-navy">
                            {inv.client_name}
                          </span>
                          {inv.client_company ? ` (${inv.client_company})` : ''} &bull; Issue:{' '}
                          {formatWatDate(inv.issue_date)}
                          {inv.due_date ? ` &bull; Due: ${formatWatDate(inv.due_date)}` : ''}
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-3 text-right text-xs">
                        <div className="rounded bg-secondary/40 px-2.5 py-1.5">
                          <p className="text-[10px] text-muted-foreground">Total</p>
                          <p className="font-bold text-brand-navy tabular-nums">
                            {formatMoney(inv.total_ngn, inv.currency)}
                          </p>
                        </div>
                        <div className="rounded bg-emerald-50 px-2.5 py-1.5">
                          <p className="text-[10px] text-emerald-700">Paid</p>
                          <p className="font-bold text-emerald-800 tabular-nums">
                            {formatMoney(paidNum, inv.currency)}
                          </p>
                        </div>
                        <div className="rounded bg-amber-50 px-2.5 py-1.5">
                          <p className="text-[10px] text-amber-800">Balance</p>
                          <p className="font-bold text-amber-900 tabular-nums">
                            {formatMoney(balNum, inv.currency)}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Linked payments mini-list */}
                    {inv.payments.length > 0 ? (
                      <div className="rounded-md border border-border/80 bg-secondary/20 px-3 py-2 text-xs">
                        <p className="mb-1 font-semibold text-brand-navy">
                          Linked Payments ({inv.payments.length})
                        </p>
                        <div className="space-y-1">
                          {inv.payments.map((pay) => (
                            <div
                              key={pay.id}
                              className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground"
                            >
                              <span>
                                <strong className="font-mono text-brand-navy">
                                  {pay.txCode ?? 'TXN'}
                                </strong>{' '}
                                &bull; {formatMoney(pay.amount_ngn, inv.currency)}
                                {pay.txDate ? ` &bull; ${formatWatDate(pay.txDate)}` : ''}
                                {pay.paymentReference ? ` &bull; Ref: ${pay.paymentReference}` : ''}
                              </span>
                              {pay.receiptId && pay.receiptCode ? (
                                <Link
                                  href={`/portal/invoices/${pay.receiptId}/print?type=receipt`}
                                  className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                                >
                                  <Receipt className="size-3" aria-hidden="true" />
                                  {pay.receiptCode}
                                </Link>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {inv.status === 'voided' && inv.void_reason ? (
                      <p className="text-xs text-red-700">
                        <strong>Void reason:</strong> {inv.void_reason}
                      </p>
                    ) : null}

                    {/* Action Row */}
                    <div className="flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
                      <Link
                        href={`/portal/invoices/${inv.id}/print?type=invoice`}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-white px-2.5 text-xs font-semibold text-brand-navy hover:bg-secondary/50"
                      >
                        <Printer className="size-3.5" aria-hidden="true" />
                        Print / PDF
                      </Link>

                      {isDraft && canManageInvoices ? (
                        <button
                          type="button"
                          onClick={() => openEditInvoice(inv)}
                          disabled={isPending}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-white px-2.5 text-xs font-semibold text-brand-navy hover:bg-secondary/50"
                        >
                          <Edit3 className="size-3.5" aria-hidden="true" />
                          Edit Draft
                        </button>
                      ) : null}

                      {isDraft && isCeo ? (
                        <button
                          type="button"
                          onClick={() => runIssueInvoice(inv)}
                          disabled={isPending}
                          className="inline-flex h-8 items-center gap-1 rounded-md bg-brand-navy px-2.5 text-xs font-semibold text-white hover:bg-brand-navy-light disabled:opacity-60"
                        >
                          <Send className="size-3.5" aria-hidden="true" />
                          Issue Invoice (CEO)
                        </button>
                      ) : null}

                      {isDraft && canManageInvoices ? (
                        <button
                          type="button"
                          onClick={() => runDeleteDraftInvoice(inv)}
                          disabled={isPending}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                          Delete
                        </button>
                      ) : null}

                      {isCollectible && canRecordPayments ? (
                        <button
                          type="button"
                          onClick={() => setPayModalInvoice(inv)}
                          disabled={isPending}
                          className="inline-flex h-8 items-center gap-1 rounded-md bg-emerald-700 px-2.5 text-xs font-semibold text-white hover:bg-emerald-800"
                        >
                          <Wallet className="size-3.5" aria-hidden="true" />
                          Record Payment
                        </button>
                      ) : null}

                      {isCollectible && isCeo ? (
                        <button
                          type="button"
                          onClick={() => setLinkModalInvoice(inv)}
                          disabled={isPending}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-brand-navy/30 bg-brand-gold-soft/40 px-2.5 text-xs font-semibold text-brand-navy hover:bg-brand-gold-soft"
                        >
                          <Link2 className="size-3.5" aria-hidden="true" />
                          Link Existing Payment
                        </button>
                      ) : null}

                      {isCeo && inv.status !== 'voided' && !isDraft ? (
                        <button
                          type="button"
                          onClick={() =>
                            setVoidModalTarget({
                              kind: 'invoice',
                              id: inv.id,
                              code: inv.invoice_code,
                            })
                          }
                          disabled={isPending || paidNum > 0}
                          title={
                            paidNum > 0
                              ? 'Void linked Finance transaction(s) first before voiding this invoice.'
                              : 'Void invoice'
                          }
                          className="ml-auto inline-flex h-8 items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40"
                        >
                          <Ban className="size-3.5" aria-hidden="true" />
                          Void
                        </button>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      ) : null}

      {/* TAB 2: QUOTATIONS */}
      {tab === 'quotations' ? (
        <div className="space-y-3">
          {filteredQuotes.length === 0 ? (
            <Card className="border-border bg-white">
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No quotations yet. Create a quotation or convert a website quote request.
              </CardContent>
            </Card>
          ) : (
            filteredQuotes.map((quo) => {
              const isDraft = quo.status === 'draft';
              const canConvert =
                canManageInvoices &&
                quo.status !== 'converted' &&
                quo.status !== 'cancelled' &&
                quo.status !== 'declined';

              return (
                <Card key={quo.id} className="border-border bg-white">
                  <CardContent className="space-y-3 pt-5">
                    <div className="flex flex-col justify-between gap-3 md:flex-row md:items-start">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-brand-navy">
                            {quo.quote_code}
                          </span>
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${quotationStatusBadgeClass(
                              quo.status
                            )}`}
                          >
                            {QUOTATION_STATUS_LABELS[quo.status]}
                          </span>
                          {quo.projectCode ? (
                            <span className="rounded bg-secondary px-2 py-0.5 text-[11px] font-medium text-brand-navy">
                              {quo.projectCode}
                            </span>
                          ) : null}
                        </div>
                        <p className="text-sm font-bold text-brand-navy">{quo.title}</p>
                        <p className="text-xs text-muted-foreground">
                          Client:{' '}
                          <span className="font-semibold text-brand-navy">
                            {quo.client_name}
                          </span>{' '}
                          &bull; Issued: {formatWatDate(quo.issue_date)}
                          {quo.valid_until
                            ? ` &bull; Valid until: ${formatWatDate(quo.valid_until)}`
                            : ''}
                        </p>
                      </div>

                      <div className="rounded bg-secondary/40 px-3 py-2 text-right">
                        <p className="text-[10px] text-muted-foreground">Quoted Total</p>
                        <p className="text-sm font-bold text-brand-navy tabular-nums">
                          {formatMoney(quo.total_ngn, quo.currency)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
                      <Link
                        href={`/portal/invoices/${quo.id}/print?type=quotation`}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-white px-2.5 text-xs font-semibold text-brand-navy hover:bg-secondary/50"
                      >
                        <Printer className="size-3.5" aria-hidden="true" />
                        Print / PDF
                      </Link>

                      {isDraft && canManageQuotes ? (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditQuotation(quo)}
                            disabled={isPending}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-white px-2.5 text-xs font-semibold text-brand-navy hover:bg-secondary/50"
                          >
                            <Edit3 className="size-3.5" aria-hidden="true" />
                            Edit Draft
                          </button>
                          <button
                            type="button"
                            onClick={() => runQuoteStatus(quo, 'sent')}
                            disabled={isPending}
                            className="inline-flex h-8 items-center gap-1 rounded-md bg-sky-700 px-2.5 text-xs font-semibold text-white hover:bg-sky-800"
                          >
                            <Send className="size-3.5" aria-hidden="true" />
                            Mark Sent
                          </button>
                          <button
                            type="button"
                            onClick={() => runDeleteDraftQuotation(quo)}
                            disabled={isPending}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                            Delete
                          </button>
                        </>
                      ) : null}

                      {quo.status === 'sent' && canManageQuotes ? (
                        <>
                          <button
                            type="button"
                            onClick={() => runQuoteStatus(quo, 'accepted')}
                            disabled={isPending}
                            className="inline-flex h-8 items-center gap-1 rounded-md bg-emerald-700 px-2.5 text-xs font-semibold text-white hover:bg-emerald-800"
                          >
                            Mark Accepted
                          </button>
                          <button
                            type="button"
                            onClick={() => runQuoteStatus(quo, 'declined')}
                            disabled={isPending}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                          >
                            Declined
                          </button>
                        </>
                      ) : null}

                      {canConvert ? (
                        <button
                          type="button"
                          onClick={() => runConvertQuote(quo)}
                          disabled={isPending}
                          className="ml-auto inline-flex h-8 items-center gap-1 rounded-md bg-brand-navy px-2.5 text-xs font-semibold text-white hover:bg-brand-navy-light"
                        >
                          Convert to Invoice Draft
                          <ArrowRight className="size-3.5" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      ) : null}

      {/* TAB 3: RECEIPTS */}
      {tab === 'receipts' ? (
        <div className="space-y-6">
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-brand-navy">
              Issued Payment Receipts ({filteredReceipts.length})
            </h3>
            {filteredReceipts.length === 0 ? (
              <Card className="border-border bg-white">
                <CardContent className="py-8 text-center text-sm text-muted-foreground">
                  No payment receipts issued yet. Receipts are strictly tied to settled
                  INCOME transactions.
                </CardContent>
              </Card>
            ) : (
              filteredReceipts.map((rcp) => (
                <Card key={rcp.id} className="border-border bg-white">
                  <CardContent className="flex flex-col justify-between gap-3 pt-5 md:flex-row md:items-center">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-brand-navy">
                          {rcp.receipt_code}
                        </span>
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${receiptStatusBadgeClass(
                            rcp.status
                          )}`}
                        >
                          {RECEIPT_STATUS_LABELS[rcp.status]}
                        </span>
                        {rcp.txCode ? (
                          <span className="rounded bg-secondary px-2 py-0.5 font-mono text-[11px] text-brand-navy">
                            {rcp.txCode}
                          </span>
                        ) : null}
                        {rcp.invoiceCode ? (
                          <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-[11px] text-indigo-800">
                            {rcp.invoiceCode}
                          </span>
                        ) : null}
                      </div>
                      <p className="text-sm font-semibold text-brand-navy">
                        {rcp.payer_name} — {rcp.received_for}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatWatDate(rcp.payment_date)} &bull;{' '}
                        {PAYMENT_METHOD_LABELS[rcp.payment_method] ?? rcp.payment_method}
                        {rcp.payment_reference ? ` &bull; Ref: ${rcp.payment_reference}` : ''}
                      </p>
                      {rcp.status === 'voided' && rcp.void_reason ? (
                        <p className="text-xs text-red-700">
                          <strong>Void reason:</strong> {rcp.void_reason}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <p className="mr-2 text-sm font-bold text-emerald-700 tabular-nums">
                        {formatMoney(rcp.amount_ngn, rcp.currency)}
                      </p>
                      <Link
                        href={`/portal/invoices/${rcp.id}/print?type=receipt`}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-white px-2.5 text-xs font-semibold text-brand-navy hover:bg-secondary/50"
                      >
                        <Printer className="size-3.5" aria-hidden="true" />
                        Print / PDF
                      </Link>
                      {isCeo && rcp.status === 'issued' ? (
                        <button
                          type="button"
                          onClick={() =>
                            setVoidModalTarget({
                              kind: 'receipt',
                              id: rcp.id,
                              code: rcp.receipt_code,
                            })
                          }
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                        >
                          <Ban className="size-3.5" aria-hidden="true" />
                          Void
                        </button>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>

          {canManageReceipts ? (
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-brand-navy">
                Unreceipted Settled Income Payments ({unreceiptedIncome.length})
              </h3>
              {unreceiptedIncome.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Every settled income transaction visible to your account already has an active
                  receipt.
                </p>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {unreceiptedIncome.map((tx) => (
                    <Card key={tx.id} className="border-brand-gold/40 bg-brand-gold-soft/20">
                      <CardContent className="flex items-center justify-between gap-3 pt-4">
                        <div className="space-y-0.5 text-xs">
                          <p className="font-mono font-bold text-brand-navy">{tx.txCode}</p>
                          <p className="font-semibold text-brand-navy">{tx.title}</p>
                          <p className="text-muted-foreground">
                            {tx.counterparty ?? '—'} &bull; {formatWatDate(tx.paidDate)}
                          </p>
                        </div>
                        <div className="text-right space-y-1.5">
                          <p className="text-xs font-bold text-emerald-700 tabular-nums">
                            {formatMoney(tx.amountNgn, currency)}
                          </p>
                          <button
                            type="button"
                            onClick={() => setReceiptModalTx(tx)}
                            className="inline-flex h-8 items-center gap-1 rounded-md bg-brand-navy px-2.5 text-xs font-semibold text-white hover:bg-brand-navy-light"
                          >
                            <Receipt className="size-3.5" aria-hidden="true" />
                            Generate Receipt
                          </button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* TAB 4: WEBSITE QUOTE REQUESTS */}
      {tab === 'requests' ? (
        <div className="space-y-3">
          {websiteRequests.length === 0 ? (
            <Card className="border-border bg-white">
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No website quotation requests found.
              </CardContent>
            </Card>
          ) : (
            websiteRequests.map((req) => (
              <Card key={req.id} className="border-border bg-white">
                <CardContent className="flex flex-col justify-between gap-3 pt-5 md:flex-row md:items-start">
                  <div className="space-y-1 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-brand-navy">
                        {req.clientName || 'Prospective Client'}
                      </span>
                      {req.companyName ? (
                        <span className="text-muted-foreground">({req.companyName})</span>
                      ) : null}
                      <span className="rounded-full border border-border bg-secondary px-2 py-0.5 text-[11px] font-semibold uppercase text-brand-navy">
                        {req.status || 'new'}
                      </span>
                    </div>
                    {req.subject ? (
                      <p className="font-semibold text-brand-navy">{req.subject}</p>
                    ) : null}
                    {req.message ? (
                      <p className="max-w-2xl text-muted-foreground">{req.message}</p>
                    ) : null}
                    <p className="text-muted-foreground">
                      {[req.email, req.phone, formatWatDate(req.createdAt)]
                        .filter(Boolean)
                        .join(' • ')}
                    </p>
                  </div>
                  {canManageQuotes ? (
                    <button
                      type="button"
                      onClick={() =>
                        openNewQuotation({
                          title: req.subject || `Quotation for ${req.clientName || 'Client'}`,
                          clientName: req.clientName,
                          clientCompany: req.companyName,
                          clientEmail: req.email,
                          clientPhone: req.phone,
                          clientAddress: '',
                          projectId: '',
                          quotationRequestId: req.id,
                          notes: req.message,
                        })
                      }
                      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md bg-brand-navy px-3 text-xs font-semibold text-white hover:bg-brand-navy-light"
                    >
                      <FileSpreadsheet className="size-3.5" aria-hidden="true" />
                      Create Quote Draft
                    </button>
                  ) : null}
                </CardContent>
              </Card>
            ))
          )}
        </div>
      ) : null}

      {/* Modals */}
      {editorState ? (
        <DocumentEditorModal
          key={editorState.key}
          kind={editorState.kind}
          settings={settings}
          projects={projects}
          existingInvoice={
            editorState.kind === 'invoice' ? editorState.existingInvoice : null
          }
          existingQuotation={
            editorState.kind === 'quotation' ? editorState.existingQuotation : null
          }
          prefillQuote={
            editorState.kind === 'quotation' ? editorState.prefillQuote : null
          }
          defaultProjectId={defaultProjectId}
          defaultSignatoryName={currentUserName}
          onClose={() => setEditorState(null)}
          onSaved={(saved) => {
            setEditorState(null);
            setTab(saved.kind === 'invoice' ? 'invoices' : 'quotations');
            setBanner({
              kind: 'success',
              text: `Saved ${saved.kind === 'invoice' ? 'Invoice' : 'Quotation'} Draft ${saved.code}.`,
            });
            router.refresh();
          }}
        />
      ) : null}

      {payModalInvoice ? (
        <RecordPaymentModal
          key={payModalInvoice.id}
          invoice={payModalInvoice}
          canGenerateReceipt={canManageReceipts}
          onClose={() => setPayModalInvoice(null)}
          onDone={(msg) => {
            setPayModalInvoice(null);
            setBanner({ kind: 'success', text: msg });
            router.refresh();
          }}
        />
      ) : null}

      {linkModalInvoice ? (
        <LinkPaymentModal
          key={linkModalInvoice.id}
          invoice={linkModalInvoice}
          candidates={unallocatedIncome}
          onClose={() => setLinkModalInvoice(null)}
          onDone={(msg) => {
            setLinkModalInvoice(null);
            setBanner({ kind: 'success', text: msg });
            router.refresh();
          }}
        />
      ) : null}

      {receiptModalTx ? (
        <GenerateReceiptModal
          key={receiptModalTx.id}
          tx={receiptModalTx}
          invoices={invoices}
          currency={currency}
          onClose={() => setReceiptModalTx(null)}
          onDone={(msg) => {
            setReceiptModalTx(null);
            setBanner({ kind: 'success', text: msg });
            router.refresh();
          }}
        />
      ) : null}

      {voidModalTarget ? (
        <VoidDocModal
          key={`${voidModalTarget.kind}-${voidModalTarget.id}`}
          target={voidModalTarget}
          onClose={() => setVoidModalTarget(null)}
          onDone={(msg) => {
            setVoidModalTarget(null);
            setBanner({ kind: 'success', text: msg });
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}