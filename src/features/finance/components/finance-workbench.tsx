'use client';

import { useState, useSyncExternalStore, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  ExternalLink,
  FolderKanban,
  History,
  Loader2,
  Plus,
  Receipt,
  Search,
  ShieldCheck,
  Tag,
  Trash2,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  createTransactionAction,
  deleteDraftTransactionAction,
  disburseExpenseRequestAction,
  reviewExpenseRequestAction,
  transitionTransactionAction,
} from '@/features/finance/actions';
import {
  ReceiptUploadButton,
  uploadAndRegisterFinanceReceipt,
} from '@/features/finance/components/receipt-upload-button';
import { formatNigeriaDate, formatNigeriaDateTime, getNigeriaTodayIso } from '@/lib/datetime';
import {
  FINANCE_LEDGER_KEYS,
  formatNgn,
  hasAnyKey,
  reqStatusBadgeClass,
  resolveSourceModule,
  resolveSourceModuleLabel,
  resolveTransactionSourceHref,
  sourceModuleBadgeClass,
  txStatusBadgeClass,
  type FinanceHistoryView,
} from '@/lib/finance-utils';
import { cn } from '@/lib/utils';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
} from '@/lib/validations/finance';
import {
  EXPENSE_REQUEST_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  TRANSACTION_SOURCE_MODULE_LABELS,
  TRANSACTION_STATUS_LABELS,
  type ExpenseRequestView,
  type FinancialTransactionView,
  type PaymentMethod,
  type TransactionDirection,
  type TransactionSourceModule,
} from '@/types/finance';
import type { UserRole } from '@/types/roles';
import type { DepartmentRow } from '@/types/staff';

interface ProjectOption {
  id: string;
  project_code: string;
  name: string;
  budget_ngn: number | string;
  status: string;
}

const PAYMENT_METHODS = Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[];
const SOURCE_MODULES = Object.keys(
  TRANSACTION_SOURCE_MODULE_LABELS
) as TransactionSourceModule[];

const noopSubscribe = () => () => {};
function useTodayIso(): string {
  return useSyncExternalStore(
    noopSubscribe,
    () => getNigeriaTodayIso(),
    () => ''
  );
}

type TabKey = 'ledger' | 'requests' | 'budgets';
type TxFilter = 'all' | 'income' | 'expense' | 'pending' | 'approved' | 'authorised' | 'paid' | 'voided';
type ReqFilter = 'all' | 'submitted' | 'approved' | 'paid' | 'returned' | 'rejected';

export function FinanceWorkbench({
  viewerRole,
  permissions,
  transactions,
  expenseRequests,
  history,
  projects,
  assignments = [],
  equipmentAssets = [],
  departments,
  setupRequired,
  initialProjectId = '',
  initialTab,
  initialSearch = '',
  initialSourceFilter = 'all',
}: {
  viewerRole: UserRole;
  permissions: Record<string, boolean>;
  transactions: FinancialTransactionView[];
  expenseRequests: ExpenseRequestView[];
  history: FinanceHistoryView[];
  projects: ProjectOption[];
  assignments?: { id: string; title: string }[];
  equipmentAssets?: { id: string; asset_code: string; name: string }[];
  departments: DepartmentRow[];
  setupRequired: boolean;
  initialProjectId?: string;
  initialTab?: TabKey;
  initialSearch?: string;
  initialSourceFilter?: string;
}) {
  const router = useRouter();
  const todayIso = useTodayIso();
  const isCeo = viewerRole === 'CEO';
  const can = (key: string) => isCeo || Boolean(permissions[key]);

  const canViewLedger = isCeo || hasAnyKey(permissions, FINANCE_LEDGER_KEYS);
  const canViewBalances =
    isCeo ||
    can('finance.view_dashboard') ||
    can('finance.view_transactions') ||
    can('finance.calculate') ||
    can('finance.view_reports');
  const canPrepareTx = can('finance.prepare_transaction');
  const canRecordExpenses = can('finance.record_expenses');
  const canRecordTx = can('finance.record_transaction');
  const canManageTx = can('finance.manage_transactions');
  const canApprovePay = can('finance.approve_payments');
  const canAuthorisePay = can('finance.authorise_payments');
  const canReleaseMoney = can('finance.release_money');
  const canApproveExpReq = can('finance.approve_expense_requests');
  const canCreateAnyTx =
    canPrepareTx || canRecordExpenses || canRecordTx || canReleaseMoney;

  const defaultTab: TabKey =
    initialTab && (initialTab !== 'ledger' || canViewLedger) && (initialTab !== 'budgets' || canViewBalances)
      ? initialTab
      : canViewLedger
        ? 'ledger'
        : 'requests';

  const [tab, setTab] = useState<TabKey>(defaultTab);
  const [projectFilter, setProjectFilter] = useState(initialProjectId);
  const [search, setSearch] = useState(initialSearch);
  const [tagFilter, setTagFilter] = useState<'all' | TransactionSourceModule>(
    initialSourceFilter &&
      initialSourceFilter !== 'all' &&
      Object.prototype.hasOwnProperty.call(
        TRANSACTION_SOURCE_MODULE_LABELS,
        initialSourceFilter
      )
      ? (initialSourceFilter as TransactionSourceModule)
      : 'all'
  );
  const [txFilter, setTxFilter] = useState<TxFilter>('all');
  const [reqFilter, setReqFilter] = useState<ReqFilter>('all');
  const [createOpen, setCreateOpen] = useState(false);

  // Create transaction state
  const [direction, setDirection] = useState<TransactionDirection>(
    canRecordExpenses && !canPrepareTx && !canRecordTx && !canReleaseMoney
      ? 'expense'
      : 'expense'
  );
  const [mode, setMode] = useState<'draft' | 'pending_approval' | 'record_settled'>('pending_approval');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [amountNgn, setAmountNgn] = useState('');
  const [txDate, setTxDate] = useState('');
  const [counterparty, setCounterparty] = useState('');
  const [txProjectId, setTxProjectId] = useState(initialProjectId);
  const [txAssignmentId, setTxAssignmentId] = useState('');
  const [txEquipmentId, setTxEquipmentId] = useState('');
  const [txDeptId, setTxDeptId] = useState('');
  const [description, setDescription] = useState('');
  const [txPayMethod, setTxPayMethod] = useState<PaymentMethod>('bank_transfer');
  const [txPayRef, setTxPayRef] = useState('');
  const [txPayNote, setTxPayNote] = useState('');
  const [txReceiptFile, setTxReceiptFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  // Row action panel state
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openHistoryId, setOpenHistoryId] = useState<string | null>(null);

  const [txPanel, setTxPanel] = useState<{
    id: string;
    kind: 'release_payment' | 'void';
  } | null>(null);
  const [panelMethod, setPanelMethod] = useState<PaymentMethod>('bank_transfer');
  const [panelRef, setPanelRef] = useState('');
  const [panelDate, setPanelDate] = useState('');
  const [panelNote, setPanelNote] = useState('');

  const [reqPanel, setReqPanel] = useState<{
    id: string;
    kind: 'review' | 'disburse';
    defaultAmount: string;
  } | null>(null);
  const [reqDecision, setReqDecision] = useState<'approve' | 'return' | 'reject'>('approve');
  const [reqApprovedAmount, setReqApprovedAmount] = useState('');
  const [reqNote, setReqNote] = useState('');

  const historyMap = new Map<string, FinanceHistoryView[]>();
  for (const h of history) {
    const key = `${h.entity_type}:${h.entity_id}`;
    const list = historyMap.get(key) ?? [];
    list.push(h);
    historyMap.set(key, list);
  }

  // Scoped metrics (only shown when user has balance/dashboard/ledger/reports/calculate perm)
  const scopedTx = projectFilter
    ? transactions.filter((t) => t.project_id === projectFilter)
    : transactions;
  const scopedReq = projectFilter
    ? expenseRequests.filter((r) => r.project_id === projectFilter)
    : expenseRequests;

  const settledIncome = scopedTx
    .filter((t) => t.direction === 'income' && t.status === 'paid')
    .reduce((sum, t) => sum + Number(t.amount_ngn || 0), 0);
  const paidExpenses = scopedTx
    .filter((t) => t.direction === 'expense' && t.status === 'paid')
    .reduce((sum, t) => sum + Number(t.amount_ngn || 0), 0);
  const netCash = settledIncome - paidExpenses;

  const committedTx = scopedTx
    .filter(
      (t) =>
        t.direction === 'expense' &&
        (t.status === 'approved' || t.status === 'authorised')
    )
    .reduce((sum, t) => sum + Number(t.amount_ngn || 0), 0);
  const committedReq = scopedReq
    .filter((r) => r.status === 'approved' && !r.linked_transaction_id)
    .reduce((sum, r) => sum + Number(r.approved_amount_ngn ?? r.amount_ngn ?? 0), 0);
  const totalCommitted = committedTx + committedReq;
  const pendingReqCount = scopedReq.filter((r) => r.status === 'submitted').length;
  const pendingReqAmount = scopedReq
    .filter((r) => r.status === 'submitted')
    .reduce((sum, r) => sum + Number(r.amount_ngn || 0), 0);

  const filteredTx = scopedTx.filter((item) => {
    if (txFilter === 'income' && item.direction !== 'income') return false;
    if (txFilter === 'expense' && item.direction !== 'expense') return false;
    if (txFilter === 'pending' && item.status !== 'pending_approval') return false;
    if (txFilter === 'approved' && item.status !== 'approved') return false;
    if (txFilter === 'authorised' && item.status !== 'authorised') return false;
    if (txFilter === 'paid' && item.status !== 'paid') return false;
    if (txFilter === 'voided' && item.status !== 'voided') return false;
    if (tagFilter !== 'all') {
      if (resolveSourceModule(item.source_module, item.direction) !== tagFilter) {
        return false;
      }
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const sourceLabel = resolveSourceModuleLabel(
        item.source_module,
        item.direction
      ).toLowerCase();
      const match =
        item.tx_code.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        sourceLabel.includes(q) ||
        (item.source_ref_code?.toLowerCase().includes(q) ?? false) ||
        (item.assignmentTitle?.toLowerCase().includes(q) ?? false) ||
        (item.equipmentCode?.toLowerCase().includes(q) ?? false) ||
        (item.equipmentName?.toLowerCase().includes(q) ?? false) ||
        (item.counterparty?.toLowerCase().includes(q) ?? false) ||
        (item.projectName?.toLowerCase().includes(q) ?? false) ||
        (item.payment_reference?.toLowerCase().includes(q) ?? false);
      if (!match) return false;
    }
    return true;
  });

  const filteredReq = scopedReq.filter((item) => {
    if (reqFilter !== 'all' && item.status !== reqFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const match =
        item.request_code.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.requesterName.toLowerCase().includes(q) ||
        (item.projectName?.toLowerCase().includes(q) ?? false) ||
        (item.payee_name?.toLowerCase().includes(q) ?? false);
      if (!match) return false;
    }
    return true;
  });

  const canRecordSettledNow =
    direction === 'expense'
      ? canReleaseMoney
      : canRecordTx || canReleaseMoney;

  const categories =
    direction === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  function handleDirectionChange(next: TransactionDirection) {
    setDirection(next);
    setCategory(
      next === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]
    );
    if (mode === 'record_settled') {
      const allowed = next === 'expense' ? canReleaseMoney : canRecordTx || canReleaseMoney;
      if (!allowed) setMode('pending_approval');
    }
  }

  async function handleCreateTransaction(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const effectiveDate = txDate || todayIso;
    const numericAmount = Number(amountNgn.replace(/,/g, '').trim());
    if (!effectiveDate) {
      toast.error('Select a transaction date.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      toast.error('Enter a valid amount greater than zero.');
      return;
    }

    setSaving(true);
    const res = await createTransactionAction({
      direction,
      mode,
      title,
      category,
      description,
      amountNgn: numericAmount,
      transactionDate: effectiveDate,
      counterparty,
      projectId: txProjectId,
      assignmentId: txAssignmentId,
      equipmentId: txEquipmentId,
      departmentId: txDeptId,
      paymentMethod: mode === 'record_settled' ? txPayMethod : undefined,
      paymentReference: mode === 'record_settled' ? txPayRef : undefined,
      paymentNote: mode === 'record_settled' ? txPayNote : undefined,
    });

    if (!res.ok || !res.data) {
      setSaving(false);
      toast.error(res.error ?? 'Could not save transaction.');
      return;
    }

    if (txReceiptFile) {
      const uploadRes = await uploadAndRegisterFinanceReceipt(
        'transaction',
        res.data.id,
        txReceiptFile
      );
      if (!uploadRes.ok) {
        toast.warning(`Transaction saved, but receipt failed: ${uploadRes.error}`);
      }
    }

    setSaving(false);
    toast.success(
      mode === 'record_settled'
        ? 'Settled transaction recorded in ledger.'
        : mode === 'pending_approval'
          ? 'Transaction submitted for approval.'
          : 'Transaction draft saved.'
    );
    setTitle('');
    setAmountNgn('');
    setCounterparty('');
    setDescription('');
    setTxAssignmentId('');
    setTxEquipmentId('');
    setTxPayRef('');
    setTxPayNote('');
    setTxReceiptFile(null);
    setCreateOpen(false);
    router.refresh();
  }

  async function runTxTransition(
    txId: string,
    action: 'submit' | 'approve' | 'authorise' | 'release_payment' | 'void',
    extra?: {
      note?: string;
      paymentMethod?: PaymentMethod;
      paymentReference?: string;
      paidDate?: string;
    }
  ) {
    setBusyId(txId);
    const res = await transitionTransactionAction({
      transactionId: txId,
      action,
      ...extra,
    });
    setBusyId(null);

    if (!res.ok) {
      toast.error(res.error ?? 'Action failed.');
      return;
    }

    toast.success(
      action === 'submit'
        ? 'Submitted for approval.'
        : action === 'approve'
          ? 'Payment approved (unpaid).'
          : action === 'authorise'
            ? 'Payment authorised and ready for release.'
            : action === 'release_payment'
              ? 'Payment recorded as settled/paid.'
              : 'Transaction voided.'
    );
    setTxPanel(null);
    setPanelNote('');
    setPanelRef('');
    router.refresh();
  }

  async function handleDeleteDraft(txId: string) {
    if (!window.confirm('Delete this draft transaction permanently?')) return;
    setBusyId(txId);
    const res = await deleteDraftTransactionAction({ transactionId: txId });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error ?? 'Could not delete draft.');
      return;
    }
    toast.success('Draft deleted.');
    router.refresh();
  }

  async function handleSubmitReqReview(e: FormEvent) {
    e.preventDefault();
    if (!reqPanel) return;

    const approvedNum =
      reqDecision === 'approve' && reqApprovedAmount.trim() !== ''
        ? Number(reqApprovedAmount.replace(/,/g, '').trim())
        : undefined;

    if (
      reqDecision === 'approve' &&
      approvedNum !== undefined &&
      (!Number.isFinite(approvedNum) || approvedNum <= 0)
    ) {
      toast.error('Enter a valid positive approved amount.');
      return;
    }

    setBusyId(reqPanel.id);
    const res = await reviewExpenseRequestAction({
      requestId: reqPanel.id,
      decision: reqDecision,
      approvedAmountNgn: approvedNum,
      reviewNote: reqNote,
    });
    setBusyId(null);

    if (!res.ok) {
      toast.error(res.error ?? 'Could not review request.');
      return;
    }

    toast.success(
      reqDecision === 'approve'
        ? 'Approved (unpaid). Ready for separate disbursement.'
        : reqDecision === 'return'
          ? 'Returned to requester for correction.'
          : 'Expense request rejected.'
    );
    setReqPanel(null);
    setReqNote('');
    setReqApprovedAmount('');
    router.refresh();
  }

  async function handleSubmitReqDisburse(e: FormEvent) {
    e.preventDefault();
    if (!reqPanel) return;

    setBusyId(reqPanel.id);
    const res = await disburseExpenseRequestAction({
      requestId: reqPanel.id,
      paymentMethod: panelMethod,
      paymentReference: panelRef,
      paidDate: panelDate || todayIso || undefined,
      paymentNote: panelNote,
    });
    setBusyId(null);

    if (!res.ok) {
      toast.error(res.error ?? 'Could not disburse funds.');
      return;
    }

    toast.success('Funds disbursed & linked ledger expense recorded.');
    setReqPanel(null);
    setPanelRef('');
    setPanelNote('');
    router.refresh();
  }

  if (setupRequired) {
    return (
      <Card className="border-amber-300 bg-amber-50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-amber-900">
            <AlertTriangle className="size-5" aria-hidden="true" />
            Phase 11 Database Migration Required
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-amber-900">
          Run{' '}
          <code className="rounded bg-amber-100 px-1.5 py-0.5 text-xs">
            supabase/migrations/20261229000011_phase11_finance.sql
          </code>{' '}
          in your Supabase SQL Editor, then refresh this page.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Row: shown only when user has ledger/dashboard/calculate/reports permission */}
      {canViewBalances ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label="Settled Income"
            value={formatNgn(settledIncome)}
            note="Received / marked paid only"
            icon={ArrowDownLeft}
            badge="Live"
            tone="navy"
          />
          <KpiCard
            label="Paid Outflows"
            value={formatNgn(paidExpenses)}
            note="Actual disbursed expenses"
            icon={ArrowUpRight}
            badge="Live"
          />
          <KpiCard
            label="Net Cash Position"
            value={formatNgn(netCash)}
            note="Settled income minus paid outflows"
            icon={Wallet}
            badge="Live"
            tone={netCash < 0 ? 'gold' : 'default'}
          />
          <KpiCard
            label="Committed / Pending"
            value={formatNgn(totalCommitted)}
            note={`${pendingReqCount} awaiting approval (${formatNgn(pendingReqAmount)})`}
            icon={Clock}
            badge={pendingReqCount > 0 ? 'Action' : 'Live'}
            tone={pendingReqCount > 0 ? 'gold' : 'default'}
          />
        </div>
      ) : (
        <Card className="border-amber-200 bg-amber-50/60">
          <CardContent className="flex items-center gap-3 p-4 text-xs text-amber-900">
            <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
            <span>
              Limited Finance scope: your account has permission to review{' '}
              <strong>Expense Requests</strong> only. Ledger balances, revenue, and
              project budgets remain locked by the CEO.
            </span>
          </CardContent>
        </Card>
      )}

      {/* Navigation Tabs + Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {canViewLedger ? (
            <button
              type="button"
              onClick={() => setTab('ledger')}
              className={cn(
                'inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition-colors',
                tab === 'ledger'
                  ? 'border-brand-navy bg-brand-navy text-white'
                  : 'border-border bg-white text-brand-navy hover:bg-secondary'
              )}
            >
              <Wallet className="size-3.5" aria-hidden="true" />
              Ledger ({scopedTx.length})
            </button>
          ) : null}
          {canViewLedger || canApproveExpReq ? (
            <button
              type="button"
              onClick={() => setTab('requests')}
              className={cn(
                'inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition-colors',
                tab === 'requests'
                  ? 'border-brand-navy bg-brand-navy text-white'
                  : 'border-border bg-white text-brand-navy hover:bg-secondary'
              )}
            >
              <Receipt className="size-3.5" aria-hidden="true" />
              Expense Requests ({scopedReq.length})
              {pendingReqCount > 0 ? (
                <span className="rounded bg-brand-gold px-1.5 py-0.5 text-[10px] font-bold text-brand-navy">
                  {pendingReqCount}
                </span>
              ) : null}
            </button>
          ) : null}
          {canViewBalances ? (
            <button
              type="button"
              onClick={() => setTab('budgets')}
              className={cn(
                'inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition-colors',
                tab === 'budgets'
                  ? 'border-brand-navy bg-brand-navy text-white'
                  : 'border-border bg-white text-brand-navy hover:bg-secondary'
              )}
            >
              <FolderKanban className="size-3.5" aria-hidden="true" />
              Project Budgets ({projects.length})
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by project"
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-white px-2.5 text-xs text-brand-navy"
          >
            <option value="">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {`${p.project_code} - ${p.name}`}
              </option>
            ))}
          </select>

          {canCreateAnyTx && tab === 'ledger' ? (
            <button
              type="button"
              onClick={() => setCreateOpen((v) => !v)}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-navy px-3.5 text-xs font-semibold text-white hover:bg-brand-navy-light"
            >
              {createOpen ? (
                <>
                  <X className="size-3.5" aria-hidden="true" />
                  Close
                </>
              ) : (
                <>
                  <Plus className="size-3.5" aria-hidden="true" />
                  New Transaction
                </>
              )}
            </button>
          ) : null}
        </div>
      </div>

      {/* Create Transaction Form */}
      {createOpen && canCreateAnyTx && tab === 'ledger' ? (
        <Card className="border-brand-navy/20 bg-white">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Record Financial Entry</CardTitle>
            <p className="text-xs text-muted-foreground">
              Approval, authorisation, and release of money are tracked as separate
              audited stages. Only settled entries affect net cash position.
            </p>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateTransaction} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5">
                  <label htmlFor="tx-dir" className="text-xs font-medium text-muted-foreground">
                    Direction
                  </label>
                  <select
                    id="tx-dir"
                    value={direction}
                    onChange={(e) => handleDirectionChange(e.target.value as TransactionDirection)}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  >
                    <option value="expense">Expense / Outflow</option>
                    <option value="income">Income / Inflow</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="tx-mode" className="text-xs font-medium text-muted-foreground">
                    Entry Stage
                  </label>
                  <select
                    id="tx-mode"
                    value={mode}
                    onChange={(e) =>
                      setMode(e.target.value as 'draft' | 'pending_approval' | 'record_settled')
                    }
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  >
                    <option value="draft">Save as Draft</option>
                    <option value="pending_approval">Submit for Approval</option>
                    {canRecordSettledNow ? (
                      <option value="record_settled">
                        {direction === 'income'
                          ? 'Record Received / Settled'
                          : 'Release Money / Record Paid'}
                      </option>
                    ) : null}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="tx-amount" className="text-xs font-medium text-muted-foreground">
                    Amount (NGN) *
                  </label>
                  <input
                    id="tx-amount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={amountNgn}
                    onChange={(e) => setAmountNgn(e.target.value)}
                    placeholder="250000"
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="tx-date" className="text-xs font-medium text-muted-foreground">
                    Transaction Date (WAT)
                  </label>
                  <input
                    id="tx-date"
                    type="date"
                    value={txDate || todayIso}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="tx-title" className="text-xs font-medium text-muted-foreground">
                    Title / Purpose *
                  </label>
                  <input
                    id="tx-title"
                    type="text"
                    required
                    minLength={3}
                    maxLength={160}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Steel beam fabrication tranche 1"
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="tx-cat" className="text-xs font-medium text-muted-foreground">
                    Category
                  </label>
                  <select
                    id="tx-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="tx-counterparty" className="text-xs font-medium text-muted-foreground">
                    {direction === 'income' ? 'Payer / Client' : 'Payee / Vendor'}
                  </label>
                  <input
                    id="tx-counterparty"
                    type="text"
                    maxLength={160}
                    value={counterparty}
                    onChange={(e) => setCounterparty(e.target.value)}
                    placeholder="Optional counterparty name"
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="tx-project" className="text-xs font-medium text-muted-foreground">
                    Linked Project (optional)
                  </label>
                  <select
                    id="tx-project"
                    value={txProjectId}
                    onChange={(e) => setTxProjectId(e.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  >
                    <option value="">Company Overhead / Unlinked</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {`${p.project_code} - ${p.name}`}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="tx-dept" className="text-xs font-medium text-muted-foreground">
                    Department (optional)
                  </label>
                  <select
                    id="tx-dept"
                    value={txDeptId}
                    onChange={(e) => setTxDeptId(e.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  >
                    <option value="">Unassigned</option>
                    {departments
                      .filter((d) => d.is_active !== false)
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="tx-assignment" className="text-xs font-medium text-muted-foreground">
                    Linked Assignment (optional)
                  </label>
                  <select
                    id="tx-assignment"
                    value={txAssignmentId}
                    onChange={(e) => setTxAssignmentId(e.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  >
                    <option value="">None</option>
                    {assignments.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="tx-equipment" className="text-xs font-medium text-muted-foreground">
                    Linked Equipment (optional)
                  </label>
                  <select
                    id="tx-equipment"
                    value={txEquipmentId}
                    onChange={(e) => setTxEquipmentId(e.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  >
                    <option value="">None</option>
                    {equipmentAssets.map((eq) => (
                      <option key={eq.id} value={eq.id}>
                        {eq.asset_code} — {eq.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5 sm:col-span-2 lg:col-span-4">
                  <label htmlFor="tx-receipt" className="text-xs font-medium text-muted-foreground">
                    Receipt / Invoice Proof (JPG, PNG, WEBP, HEIC, PDF — max 10 MB)
                  </label>
                  <input
                    id="tx-receipt"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/heic,application/pdf,.jpg,.jpeg,.png,.webp,.heic,.pdf"
                    onChange={(e) => setTxReceiptFile(e.target.files?.[0] ?? null)}
                    className="h-10 w-full rounded-md border border-input bg-white px-2 py-2 text-xs text-brand-navy"
                  />
                </div>
              </div>

              {mode === 'record_settled' ? (
                <div className="grid gap-4 rounded-md border border-emerald-200 bg-emerald-50/50 p-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <label htmlFor="tx-pay-method" className="text-xs font-medium text-emerald-900">
                      Payment Method *
                    </label>
                    <select
                      id="tx-pay-method"
                      value={txPayMethod}
                      onChange={(e) => setTxPayMethod(e.target.value as PaymentMethod)}
                      className="h-9 w-full rounded-md border border-emerald-300 bg-white px-2.5 text-xs text-brand-navy"
                    >
                      {PAYMENT_METHODS.map((pm) => (
                        <option key={pm} value={pm}>
                          {PAYMENT_METHOD_LABELS[pm]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="tx-pay-ref" className="text-xs font-medium text-emerald-900">
                      Reference / Transfer ID
                    </label>
                    <input
                      id="tx-pay-ref"
                      type="text"
                      maxLength={120}
                      value={txPayRef}
                      onChange={(e) => setTxPayRef(e.target.value)}
                      placeholder="e.g. NIP-20261229-001"
                      className="h-9 w-full rounded-md border border-emerald-300 bg-white px-2.5 text-xs text-brand-navy"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="tx-pay-note" className="text-xs font-medium text-emerald-900">
                      Settlement Note
                    </label>
                    <input
                      id="tx-pay-note"
                      type="text"
                      maxLength={1000}
                      value={txPayNote}
                      onChange={(e) => setTxPayNote(e.target.value)}
                      placeholder="Bank / teller confirmation note"
                      className="h-9 w-full rounded-md border border-emerald-300 bg-white px-2.5 text-xs text-brand-navy"
                    />
                  </div>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <label htmlFor="tx-desc" className="text-xs font-medium text-muted-foreground">
                  Notes / Breakdown (optional)
                </label>
                <textarea
                  id="tx-desc"
                  rows={2}
                  maxLength={2500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional line details or justification..."
                  className="w-full rounded-md border border-input bg-white px-3 py-2 text-sm text-brand-navy"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="h-9 rounded-md border border-border bg-white px-4 text-xs font-medium text-brand-navy hover:bg-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-navy px-4 text-xs font-semibold text-white hover:bg-brand-navy-light disabled:opacity-50"
                >
                  {saving ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : null}
                  {saving ? 'Saving...' : 'Save Entry'}
                </button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Search Bar (for Ledger & Requests) */}
      {tab !== 'budgets' ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {tab === 'ledger'
              ? (
                  [
                    ['all', 'All'],
                    ['income', 'Income'],
                    ['expense', 'Expenses'],
                    ['pending', 'Pending Approval'],
                    ['approved', 'Approved'],
                    ['authorised', 'Authorised'],
                    ['paid', 'Paid'],
                    ['voided', 'Voided'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTxFilter(key)}
                    className={cn(
                      'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                      txFilter === key
                        ? 'border-brand-navy bg-brand-navy text-white'
                        : 'border-border bg-white text-brand-charcoal hover:bg-secondary'
                    )}
                  >
                    {label}
                  </button>
                ))
              : (
                  [
                    ['all', 'All'],
                    ['submitted', 'Awaiting Approval'],
                    ['approved', 'Approved — Unpaid'],
                    ['paid', 'Paid'],
                    ['returned', 'Returned'],
                    ['rejected', 'Rejected'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setReqFilter(key)}
                    className={cn(
                      'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                      reqFilter === key
                        ? 'border-brand-navy bg-brand-navy text-white'
                        : 'border-border bg-white text-brand-charcoal hover:bg-secondary'
                    )}
                  >
                    {label}
                  </button>
                ))}
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            {tab === 'ledger' ? (
              <select
                aria-label="Filter by parent tag"
                value={tagFilter}
                onChange={(e) =>
                  setTagFilter(e.target.value as 'all' | TransactionSourceModule)
                }
                className="h-9 rounded-md border border-input bg-white px-2.5 text-xs text-brand-navy"
              >
                <option value="all">All Parent Tags</option>
                {SOURCE_MODULES.map((m) => (
                  <option key={m} value={m}>
                    {TRANSACTION_SOURCE_MODULE_LABELS[m]}
                  </option>
                ))}
              </select>
            ) : null}
            <div className="relative w-full sm:w-72">
              <Search
                className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search code, tag, ref, payee, project..."
                className="h-9 w-full rounded-md border border-input bg-white pr-3 pl-9 text-xs text-brand-navy"
              />
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB: LEDGER */}
      {tab === 'ledger' && canViewLedger ? (
        filteredTx.length === 0 ? (
          <EmptyState
            icon={<Wallet className="size-6" aria-hidden="true" />}
            title="No financial entries match"
            description="Record income or expenses using New Transaction, or adjust your active filters."
          />
        ) : (
          <div className="space-y-3">
            {filteredTx.map((tx) => {
              const rowHistory = historyMap.get(`transaction:${tx.id}`) ?? [];
              const isBusy = busyId === tx.id;
              const isIncome = tx.direction === 'income';
              const showPayPanel =
                txPanel?.id === tx.id && txPanel.kind === 'release_payment';
              const showVoidPanel = txPanel?.id === tx.id && txPanel.kind === 'void';
              const sourceLabel = resolveSourceModuleLabel(tx.source_module, tx.direction);
              const sourceHref = resolveTransactionSourceHref(tx);
              const sourceClass = sourceModuleBadgeClass(tx.source_module, tx.direction);
              const sourceText =
                tx.source_ref_code && tx.source_ref_code !== tx.tx_code
                  ? `${sourceLabel} · ${tx.source_ref_code}`
                  : sourceLabel;

              return (
                <Card key={tx.id} className="border-border">
                  <CardContent className="space-y-3 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px] font-semibold text-brand-navy">
                            {tx.tx_code}
                          </span>
                          <Badge
                            variant="outline"
                            className={cn(
                              'text-[10px] font-semibold uppercase',
                              isIncome
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'border-slate-200 bg-slate-50 text-slate-700'
                            )}
                          >
                            {isIncome ? 'Income' : 'Expense'}
                          </Badge>
                          <Badge
                            variant="outline"
                            className={cn('text-[11px] font-semibold', txStatusBadgeClass(tx.status))}
                          >
                            {TRANSACTION_STATUS_LABELS[tx.status]}
                          </Badge>
                          {sourceHref ? (
                            <Link
                              href={sourceHref}
                              title={`Open parent module (${sourceLabel})`}
                              className={cn(
                                'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-opacity hover:opacity-80',
                                sourceClass
                              )}
                            >
                              <Tag className="size-2.5" aria-hidden="true" />
                              {sourceText}
                            </Link>
                          ) : (
                            <Badge
                              variant="outline"
                              className={cn(
                                'inline-flex items-center gap-1 text-[10px] font-semibold',
                                sourceClass
                              )}
                            >
                              <Tag className="size-2.5" aria-hidden="true" />
                              {sourceText}
                            </Badge>
                          )}
                          <span className="text-sm font-semibold text-brand-navy">
                            {tx.title}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span>{tx.category}</span>
                          <span>{formatNigeriaDate(tx.transaction_date)}</span>
                          {tx.counterparty ? <span>Party: {tx.counterparty}</span> : null}
                          {tx.payment_method ? (
                            <span>
                              {PAYMENT_METHOD_LABELS[tx.payment_method]}
                              {tx.payment_reference ? ` (${tx.payment_reference})` : ''}
                            </span>
                          ) : null}
                          {tx.projectName && tx.project_id ? (
                            <Link
                              href={`/portal/projects/${tx.project_id}`}
                              className="inline-flex items-center gap-1 rounded bg-secondary/70 px-1.5 py-0.5 font-medium text-brand-navy hover:underline"
                            >
                              <FolderKanban className="size-3 text-brand-gold" aria-hidden="true" />
                              {tx.projectCode} {tx.projectName}
                            </Link>
                          ) : null}
                          {tx.assignment_id && tx.assignmentTitle ? (
                            <Link
                              href={`/portal/assignments/${tx.assignment_id}`}
                              className="inline-flex items-center gap-1 rounded bg-blue-50 px-1.5 py-0.5 font-medium text-blue-800 hover:underline"
                            >
                              <ClipboardList className="size-3" aria-hidden="true" />
                              {tx.assignmentTitle}
                            </Link>
                          ) : null}
                          {tx.equipment_id && (tx.equipmentCode || tx.equipmentName) ? (
                            <Link
                              href="/portal/equipment"
                              className="inline-flex items-center gap-1 rounded bg-purple-50 px-1.5 py-0.5 font-medium text-purple-800 hover:underline"
                            >
                              <Wrench className="size-3" aria-hidden="true" />
                              {tx.equipmentCode ? `${tx.equipmentCode} ` : ''}
                              {tx.equipmentName ?? ''}
                            </Link>
                          ) : null}
                          {tx.departmentName ? <span>{tx.departmentName}</span> : null}
                        </div>

                        {tx.description ? (
                          <p className="text-xs text-brand-charcoal">{tx.description}</p>
                        ) : null}

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                          <span>By: {tx.creatorName}</span>
                          {tx.approverName ? <span>Approved: {tx.approverName}</span> : null}
                          {tx.authoriserName ? <span>Authorised: {tx.authoriserName}</span> : null}
                          {tx.payerName ? (
                            <span>
                              Paid: {tx.payerName}
                              {tx.paid_date ? ` (${formatNigeriaDate(tx.paid_date)})` : ''}
                            </span>
                          ) : null}
                          {tx.void_reason ? (
                            <span className="text-red-700">Void reason: {tx.void_reason}</span>
                          ) : null}
                        </div>
                      </div>

                      <div className="text-right">
                        <p
                          className={cn(
                            'text-base font-extrabold tabular-nums',
                            tx.status === 'voided'
                              ? 'text-muted-foreground line-through'
                              : isIncome
                                ? 'text-emerald-700'
                                : 'text-brand-navy'
                          )}
                        >
                          {isIncome ? '+' : '-'}
                          {formatNgn(tx.amount_ngn)}
                        </p>
                      </div>
                    </div>

                    {/* Action Bar */}
                    <div className="flex flex-wrap items-center gap-2 border-t border-border pt-2.5">
                      {tx.status === 'draft' && (canPrepareTx || canRecordExpenses || canManageTx) ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => runTxTransition(tx.id, 'submit')}
                          className="h-8 rounded-md bg-brand-navy px-3 text-xs font-semibold text-white hover:bg-brand-navy-light disabled:opacity-50"
                        >
                          Submit for Approval
                        </button>
                      ) : null}

                      {tx.status === 'pending_approval' && canApprovePay ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => runTxTransition(tx.id, 'approve')}
                          className="inline-flex h-8 items-center gap-1 rounded-md bg-sky-700 px-3 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-50"
                        >
                          <CheckCircle2 className="size-3.5" aria-hidden="true" />
                          Approve Payment
                        </button>
                      ) : null}

                      {tx.status === 'approved' && !isIncome && canAuthorisePay ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => runTxTransition(tx.id, 'authorise')}
                          className="inline-flex h-8 items-center gap-1 rounded-md bg-indigo-700 px-3 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50"
                        >
                          <ShieldCheck className="size-3.5" aria-hidden="true" />
                          Authorise Payment
                        </button>
                      ) : null}

                      {((tx.status === 'authorised' && !isIncome && canReleaseMoney) ||
                        (tx.status === 'approved' && isIncome && (canRecordTx || canReleaseMoney))) ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setTxPanel({ id: tx.id, kind: 'release_payment' });
                            setPanelMethod(tx.payment_method ?? 'bank_transfer');
                            setPanelRef(tx.payment_reference ?? '');
                            setPanelDate(todayIso);
                            setPanelNote('');
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-md bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                        >
                          <Wallet className="size-3.5" aria-hidden="true" />
                          {isIncome ? 'Mark Income Received' : 'Release Money (Pay)'}
                        </button>
                      ) : null}

                      {tx.receiptSignedUrl ? (
                        <a
                          href={tx.receiptSignedUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-white px-2.5 text-xs font-medium text-brand-navy hover:bg-secondary"
                        >
                          <ExternalLink className="size-3.5" aria-hidden="true" />
                          {tx.receipt_name ? `Receipt: ${tx.receipt_name.slice(0, 22)}` : 'View Receipt'}
                        </a>
                      ) : null}

                      {(canPrepareTx || canRecordExpenses || canRecordTx || canManageTx || canReleaseMoney) &&
                      tx.status !== 'voided' ? (
                        <ReceiptUploadButton
                          entityType="transaction"
                          entityId={tx.id}
                          label={tx.receipt_path ? 'Replace Receipt' : 'Attach Receipt'}
                          onUploaded={() => router.refresh()}
                        />
                      ) : null}

                      {tx.status !== 'voided' &&
                      ((tx.status === 'paid' && isCeo) ||
                        (tx.status !== 'paid' && canManageTx)) ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setTxPanel({ id: tx.id, kind: 'void' });
                            setPanelNote('');
                          }}
                          className="h-8 rounded-md border border-red-200 bg-white px-2.5 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          Void
                        </button>
                      ) : null}

                      {tx.status === 'draft' && isCeo ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDeleteDraft(tx.id)}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                          Delete
                        </button>
                      ) : null}

                      {rowHistory.length > 0 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setOpenHistoryId((cur) => (cur === tx.id ? null : tx.id))
                          }
                          className="ml-auto inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground hover:bg-secondary hover:text-brand-navy"
                        >
                          <History className="size-3.5" aria-hidden="true" />
                          Audit ({rowHistory.length})
                        </button>
                      ) : null}
                    </div>

                    {/* Inline Release Payment Panel */}
                    {showPayPanel ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          runTxTransition(tx.id, 'release_payment', {
                            paymentMethod: panelMethod,
                            paymentReference: panelRef,
                            paidDate: panelDate || todayIso || undefined,
                            note: panelNote,
                          });
                        }}
                        className="grid gap-3 rounded-md border border-emerald-200 bg-emerald-50/50 p-3 sm:grid-cols-4"
                      >
                        <select
                          aria-label="Payment method"
                          value={panelMethod}
                          onChange={(e) => setPanelMethod(e.target.value as PaymentMethod)}
                          className="h-9 rounded-md border border-emerald-300 bg-white px-2.5 text-xs text-brand-navy"
                        >
                          {PAYMENT_METHODS.map((pm) => (
                            <option key={pm} value={pm}>
                              {PAYMENT_METHOD_LABELS[pm]}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={panelRef}
                          onChange={(e) => setPanelRef(e.target.value)}
                          placeholder="Transfer / Receipt Ref"
                          className="h-9 rounded-md border border-emerald-300 bg-white px-2.5 text-xs text-brand-navy"
                        />
                        <input
                          type="date"
                          value={panelDate || todayIso}
                          onChange={(e) => setPanelDate(e.target.value)}
                          className="h-9 rounded-md border border-emerald-300 bg-white px-2.5 text-xs text-brand-navy"
                        />
                        <input
                          type="text"
                          value={panelNote}
                          onChange={(e) => setPanelNote(e.target.value)}
                          placeholder="Payment note (optional)"
                          className="h-9 rounded-md border border-emerald-300 bg-white px-2.5 text-xs text-brand-navy"
                        />
                        <div className="flex justify-end gap-2 sm:col-span-4">
                          <button
                            type="button"
                            onClick={() => setTxPanel(null)}
                            className="h-8 rounded-md border border-border bg-white px-3 text-xs font-medium text-brand-navy"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={isBusy}
                            className="h-8 rounded-md bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                          >
                            {isBusy ? 'Processing...' : 'Confirm Settlement'}
                          </button>
                        </div>
                      </form>
                    ) : null}

                    {/* Inline Void Panel */}
                    {showVoidPanel ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          runTxTransition(tx.id, 'void', { note: panelNote });
                        }}
                        className="flex flex-wrap items-center gap-2 rounded-md border border-red-200 bg-red-50/50 p-3"
                      >
                        <input
                          type="text"
                          required
                          minLength={3}
                          value={panelNote}
                          onChange={(e) => setPanelNote(e.target.value)}
                          placeholder="Reason for voiding this transaction..."
                          className="h-9 min-w-52 flex-1 rounded-md border border-red-300 bg-white px-2.5 text-xs text-brand-navy"
                        />
                        <button
                          type="button"
                          onClick={() => setTxPanel(null)}
                          className="h-8 rounded-md border border-border bg-white px-3 text-xs"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={isBusy}
                          className="h-8 rounded-md bg-red-700 px-3 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-50"
                        >
                          Confirm Void
                        </button>
                      </form>
                    ) : null}

                    {/* Expandable Audit Trail */}
                    {openHistoryId === tx.id ? (
                      <div className="space-y-1 rounded-md border border-border bg-secondary/40 p-2.5 text-[11px]">
                        {rowHistory.map((h) => (
                          <div key={h.id} className="flex flex-wrap items-center justify-between gap-2">
                            <span>
                              <strong className="text-brand-navy">{h.actorName}</strong>{' '}
                              {h.action} ({h.from_status ?? 'new'} {'->'} {h.to_status ?? '-'})
                              {h.note ? ` \u2014 ${h.note}` : ''}
                            </span>
                            <span className="text-muted-foreground">
                              {formatNigeriaDateTime(h.created_at)}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )
      ) : null}

      {/* TAB: EXPENSE REQUESTS */}
      {tab === 'requests' && (canViewLedger || canApproveExpReq) ? (
        filteredReq.length === 0 ? (
          <EmptyState
            icon={<Receipt className="size-6" aria-hidden="true" />}
            title="No expense requests match"
            description="Field petty cash and material requests submitted by Site Supervisors appear here."
          />
        ) : (
          <div className="space-y-3">
            {filteredReq.map((req) => {
              const rowHistory = historyMap.get(`expense_request:${req.id}`) ?? [];
              const isBusy = busyId === req.id;
              const showReviewPanel =
                reqPanel?.id === req.id && reqPanel.kind === 'review';
              const showDisbursePanel =
                reqPanel?.id === req.id && reqPanel.kind === 'disburse';

              return (
                <Card key={req.id} className="border-border">
                  <CardContent className="space-y-3 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px] font-semibold text-brand-navy">
                            {req.request_code}
                          </span>
                          <Badge
                            variant="outline"
                            className={cn('text-[11px] font-semibold', reqStatusBadgeClass(req.status))}
                          >
                            {EXPENSE_REQUEST_STATUS_LABELS[req.status]}
                          </Badge>
                          <span className="text-sm font-semibold text-brand-navy">
                            {req.title}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span>By: <strong className="text-brand-navy">{req.requesterName}</strong></span>
                          <span>{req.category}</span>
                          <span>Needed: {formatNigeriaDate(req.needed_by_date)}</span>
                          {req.projectName && req.project_id ? (
                            <Link
                              href={`/portal/projects/${req.project_id}`}
                              className="inline-flex items-center gap-1 rounded bg-secondary/70 px-1.5 py-0.5 font-medium text-brand-navy hover:underline"
                            >
                              <FolderKanban className="size-3 text-brand-gold" aria-hidden="true" />
                              {req.projectCode} {req.projectName}
                            </Link>
                          ) : null}
                          {req.assignmentTitle ? (
                            <span>Task: {req.assignmentTitle}</span>
                          ) : null}
                        </div>

                        <p className="text-xs text-brand-charcoal">{req.description}</p>

                        {req.payee_name || req.payment_details ? (
                          <p className="text-[11px] text-muted-foreground">
                            Payee: {req.payee_name ?? 'Unspecified'}
                            {req.payment_details ? ` \u2022 ${req.payment_details}` : ''}
                          </p>
                        ) : null}

                        {req.review_note ? (
                          <p className="rounded bg-secondary/50 px-2 py-1 text-[11px] text-brand-charcoal">
                            <strong>Review ({req.reviewerName ?? 'Management'}):</strong>{' '}
                            {req.review_note}
                          </p>
                        ) : null}

                        {req.status === 'paid' ? (
                          <p className="text-[11px] font-medium text-emerald-800">
                            Disbursed by {req.payerName ?? 'Finance'} on{' '}
                            {req.paid_date ? formatNigeriaDate(req.paid_date) : '-'} via{' '}
                            {req.payment_method
                              ? PAYMENT_METHOD_LABELS[req.payment_method]
                              : 'Unknown'}
                            {req.payment_reference ? ` (${req.payment_reference})` : ''}
                          </p>
                        ) : null}
                      </div>

                      <div className="text-right">
                        <p className="text-base font-extrabold tabular-nums text-brand-navy">
                          {formatNgn(req.amount_ngn)}
                        </p>
                        {req.approved_amount_ngn !== null &&
                        Number(req.approved_amount_ngn) !== Number(req.amount_ngn) ? (
                          <p className="text-[11px] font-semibold text-sky-800">
                            Approved: {formatNgn(req.approved_amount_ngn)}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 border-t border-border pt-2.5">
                      {req.status === 'submitted' && canApproveExpReq ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setReqPanel({
                              id: req.id,
                              kind: 'review',
                              defaultAmount: String(req.amount_ngn),
                            });
                            setReqDecision('approve');
                            setReqApprovedAmount(String(req.amount_ngn));
                            setReqNote('');
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-md bg-brand-navy px-3 text-xs font-semibold text-white hover:bg-brand-navy-light disabled:opacity-50"
                        >
                          <CheckCircle2 className="size-3.5" aria-hidden="true" />
                          Review Request
                        </button>
                      ) : null}

                      {req.status === 'approved' && canReleaseMoney ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setReqPanel({
                              id: req.id,
                              kind: 'disburse',
                              defaultAmount: String(req.approved_amount_ngn ?? req.amount_ngn),
                            });
                            setPanelMethod('bank_transfer');
                            setPanelRef('');
                            setPanelDate(todayIso);
                            setPanelNote('');
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-md bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                        >
                          <Wallet className="size-3.5" aria-hidden="true" />
                          Release Money (Disburse)
                        </button>
                      ) : null}

                      {req.receiptSignedUrl ? (
                        <a
                          href={req.receiptSignedUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-white px-2.5 text-xs font-medium text-brand-navy hover:bg-secondary"
                        >
                          <ExternalLink className="size-3.5" aria-hidden="true" />
                          {req.receipt_name ? `Receipt: ${req.receipt_name.slice(0, 22)}` : 'View Receipt'}
                        </a>
                      ) : null}

                      {rowHistory.length > 0 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setOpenHistoryId((cur) => (cur === req.id ? null : req.id))
                          }
                          className="ml-auto inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground hover:bg-secondary hover:text-brand-navy"
                        >
                          <History className="size-3.5" aria-hidden="true" />
                          Audit ({rowHistory.length})
                        </button>
                      ) : null}
                    </div>

                    {/* Inline Review Panel */}
                    {showReviewPanel ? (
                      <form
                        onSubmit={handleSubmitReqReview}
                        className="space-y-3 rounded-md border border-sky-200 bg-sky-50/50 p-3"
                      >
                        <div className="grid gap-3 sm:grid-cols-3">
                          <select
                            aria-label="Review decision"
                            value={reqDecision}
                            onChange={(e) =>
                              setReqDecision(e.target.value as 'approve' | 'return' | 'reject')
                            }
                            className="h-9 rounded-md border border-sky-300 bg-white px-2.5 text-xs text-brand-navy"
                          >
                            <option value="approve">Approve (Unpaid Commitment)</option>
                            <option value="return">Return for Correction</option>
                            <option value="reject">Reject Request</option>
                          </select>

                          {reqDecision === 'approve' ? (
                            <input
                              type="number"
                              min="0.01"
                              step="0.01"
                              value={reqApprovedAmount}
                              onChange={(e) => setReqApprovedAmount(e.target.value)}
                              placeholder="Approved NGN"
                              className="h-9 rounded-md border border-sky-300 bg-white px-2.5 text-xs text-brand-navy"
                            />
                          ) : null}

                          <input
                            type="text"
                            value={reqNote}
                            onChange={(e) => setReqNote(e.target.value)}
                            required={reqDecision !== 'approve'}
                            placeholder={
                              reqDecision === 'approve'
                                ? 'Approval note (optional)'
                                : 'Reason required...'
                            }
                            className={cn(
                              'h-9 rounded-md border border-sky-300 bg-white px-2.5 text-xs text-brand-navy',
                              reqDecision !== 'approve' && 'sm:col-span-2'
                            )}
                          />
                        </div>
                        <p className="text-[11px] text-sky-900">
                          Approving marks this request as an unpaid commitment. Funds are
                          only deducted once disbursed separately with payment proof.
                        </p>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setReqPanel(null)}
                            className="h-8 rounded-md border border-border bg-white px-3 text-xs"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={isBusy}
                            className="h-8 rounded-md bg-brand-navy px-3 text-xs font-semibold text-white hover:bg-brand-navy-light disabled:opacity-50"
                          >
                            {isBusy ? 'Saving...' : 'Confirm Decision'}
                          </button>
                        </div>
                      </form>
                    ) : null}

                    {/* Inline Disburse Panel */}
                    {showDisbursePanel ? (
                      <form
                        onSubmit={handleSubmitReqDisburse}
                        className="grid gap-3 rounded-md border border-emerald-200 bg-emerald-50/50 p-3 sm:grid-cols-4"
                      >
                        <select
                          aria-label="Disbursement method"
                          value={panelMethod}
                          onChange={(e) => setPanelMethod(e.target.value as PaymentMethod)}
                          className="h-9 rounded-md border border-emerald-300 bg-white px-2.5 text-xs text-brand-navy"
                        >
                          {PAYMENT_METHODS.map((pm) => (
                            <option key={pm} value={pm}>
                              {PAYMENT_METHOD_LABELS[pm]}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={panelRef}
                          onChange={(e) => setPanelRef(e.target.value)}
                          placeholder="Transfer / Teller Ref"
                          className="h-9 rounded-md border border-emerald-300 bg-white px-2.5 text-xs text-brand-navy"
                        />
                        <input
                          type="date"
                          value={panelDate || todayIso}
                          onChange={(e) => setPanelDate(e.target.value)}
                          className="h-9 rounded-md border border-emerald-300 bg-white px-2.5 text-xs text-brand-navy"
                        />
                        <input
                          type="text"
                          value={panelNote}
                          onChange={(e) => setPanelNote(e.target.value)}
                          placeholder="Payment note (optional)"
                          className="h-9 rounded-md border border-emerald-300 bg-white px-2.5 text-xs text-brand-navy"
                        />
                        <div className="flex items-center justify-between gap-2 sm:col-span-4">
                          <span className="text-[11px] text-emerald-900">
                            Atomically marks request paid and logs{' '}
                            <strong>{formatNgn(reqPanel.defaultAmount)}</strong> in the ledger.
                          </span>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setReqPanel(null)}
                              className="h-8 rounded-md border border-border bg-white px-3 text-xs"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={isBusy}
                              className="h-8 rounded-md bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                            >
                              {isBusy ? 'Disbursing...' : 'Confirm Disbursement'}
                            </button>
                          </div>
                        </div>
                      </form>
                    ) : null}

                    {openHistoryId === req.id ? (
                      <div className="space-y-1 rounded-md border border-border bg-secondary/40 p-2.5 text-[11px]">
                        {rowHistory.map((h) => (
                          <div key={h.id} className="flex flex-wrap items-center justify-between gap-2">
                            <span>
                              <strong className="text-brand-navy">{h.actorName}</strong>{' '}
                              {h.action} ({h.from_status ?? 'new'} {'->'} {h.to_status ?? '-'})
                              {h.note ? ` \u2014 ${h.note}` : ''}
                            </span>
                            <span className="text-muted-foreground">
                              {formatNigeriaDateTime(h.created_at)}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )
      ) : null}

      {/* TAB: PROJECT BUDGETS */}
      {tab === 'budgets' && canViewBalances ? (
        projects.length === 0 ? (
          <EmptyState
            icon={<FolderKanban className="size-6" aria-hidden="true" />}
            title="No projects available"
            description="Create a project in Projects & Portfolio to track live budget vs. spend."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {projects.map((p) => {
              const budget = Number(p.budget_ngn || 0);
              const pPaid = transactions
                .filter((t) => t.project_id === p.id && t.direction === 'expense' && t.status === 'paid')
                .reduce((s, t) => s + Number(t.amount_ngn || 0), 0);
              const pInc = transactions
                .filter((t) => t.project_id === p.id && t.direction === 'income' && t.status === 'paid')
                .reduce((s, t) => s + Number(t.amount_ngn || 0), 0);
              const pCommitTx = transactions
                .filter(
                  (t) =>
                    t.project_id === p.id &&
                    t.direction === 'expense' &&
                    (t.status === 'approved' || t.status === 'authorised')
                )
                .reduce((s, t) => s + Number(t.amount_ngn || 0), 0);
              const pCommitReq = expenseRequests
                .filter((r) => r.project_id === p.id && r.status === 'approved' && !r.linked_transaction_id)
                .reduce((s, r) => s + Number(r.approved_amount_ngn ?? r.amount_ngn ?? 0), 0);
              const committed = pCommitTx + pCommitReq;
              const balanceDue = budget - pInc;
              const projectNetCash = pInc - pPaid;
              const spendBudgetLeft = budget - pPaid - committed;
              const collectedPct =
                budget > 0 ? Math.min(100, Math.round((pInc / budget) * 100)) : 0;

              return (
                <Card key={p.id} className="border-border">
                  <CardContent className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-[11px] font-semibold text-muted-foreground">
                          {p.project_code}
                        </span>
                        <Link
                          href={`/portal/projects/${p.id}`}
                          className="block text-sm font-bold text-brand-navy hover:underline"
                        >
                          {p.name}
                        </Link>
                      </div>
                      <Badge variant="outline" className="text-[10px] capitalize">
                        {p.status.replace('_', ' ')}
                      </Badge>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-muted-foreground">
                        <span>Client Payment Collected</span>
                        <span className="font-semibold text-brand-navy">{collectedPct}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                        <div
                          className={cn(
                            'h-full rounded-full transition-[width]',
                            balanceDue <= 0 ? 'bg-emerald-600' : collectedPct >= 50 ? 'bg-brand-gold' : 'bg-brand-navy'
                          )}
                          style={{ width: `${collectedPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                      <div className="rounded bg-secondary/40 p-2">
                        <p className="text-[10px] text-muted-foreground">Contract / Budget</p>
                        <p className="font-bold text-brand-navy">{formatNgn(budget)}</p>
                      </div>
                      <div className="rounded bg-secondary/40 p-2">
                        <p className="text-[10px] text-muted-foreground">Income Received</p>
                        <p className="font-bold text-emerald-700">{formatNgn(pInc)}</p>
                      </div>
                      <div className="rounded bg-secondary/40 p-2">
                        <p className="text-[10px] text-muted-foreground">
                          {balanceDue < 0 ? 'Balance (Overpaid)' : 'Balance Due (Client)'}
                        </p>
                        <p
                          className={cn(
                            'font-bold',
                            balanceDue <= 0 ? 'text-emerald-700' : 'text-amber-700'
                          )}
                        >
                          {formatNgn(balanceDue)}
                        </p>
                      </div>
                      <div className="rounded bg-secondary/40 p-2">
                        <p className="text-[10px] text-muted-foreground">Paid Outflows</p>
                        <p className="font-semibold text-brand-navy">{formatNgn(pPaid)}</p>
                      </div>
                      <div className="rounded bg-secondary/40 p-2">
                        <p className="text-[10px] text-muted-foreground">Committed (Unpaid)</p>
                        <p className="font-semibold text-sky-800">{formatNgn(committed)}</p>
                      </div>
                      <div className="rounded bg-secondary/40 p-2">
                        <p className="text-[10px] text-muted-foreground">Project Net Cash</p>
                        <p
                          className={cn(
                            'font-bold',
                            projectNetCash < 0 ? 'text-red-700' : 'text-emerald-700'
                          )}
                        >
                          {formatNgn(projectNetCash)}
                        </p>
                      </div>
                    </div>

                    <p className="text-[11px] text-muted-foreground">
                      Cost budget left (Budget &minus; Paid &minus; Committed):{' '}
                      <span className="font-semibold text-brand-navy">
                        {formatNgn(spendBudgetLeft)}
                      </span>
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )
      ) : null}
    </div>
  );
}