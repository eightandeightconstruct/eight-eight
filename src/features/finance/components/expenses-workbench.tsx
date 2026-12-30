'use client';

import { useState, useSyncExternalStore, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  FolderKanban,
  Loader2,
  Pencil,
  Plus,
  Receipt,
  Wallet,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  cancelExpenseRequestAction,
  createExpenseRequestAction,
  updateExpenseRequestAction,
} from '@/features/finance/actions';
import {
  ReceiptUploadButton,
  uploadAndRegisterFinanceReceipt,
} from '@/features/finance/components/receipt-upload-button';
import { formatNigeriaDate, getNigeriaTodayIso } from '@/lib/datetime';
import { formatNgn, reqStatusBadgeClass } from '@/lib/finance-utils';
import { cn } from '@/lib/utils';
import { EXPENSE_CATEGORIES } from '@/lib/validations/finance';
import {
  EXPENSE_REQUEST_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  type ExpenseRequestView,
} from '@/types/finance';
import type { UserRole } from '@/types/roles';
import type { DepartmentRow } from '@/types/staff';

interface ProjectOption {
  id: string;
  project_code: string;
  name: string;
}

interface AssignmentOption {
  id: string;
  title: string;
  project_id?: string | null;
}

const noopSubscribe = () => () => {};
function useTodayIso(): string {
  return useSyncExternalStore(
    noopSubscribe,
    () => getNigeriaTodayIso(),
    () => ''
  );
}

export function ExpensesWorkbench({
  viewerRole,
  requests,
  projects,
  assignments,
  departments,
  setupRequired,
  initialCreateOpen = false,
  initialProjectId = '',
  initialAssignmentId = '',
}: {
  viewerRole: UserRole;
  requests: ExpenseRequestView[];
  projects: ProjectOption[];
  assignments: AssignmentOption[];
  departments: DepartmentRow[];
  setupRequired: boolean;
  initialCreateOpen?: boolean;
  initialProjectId?: string;
  initialAssignmentId?: string;
}) {
  const router = useRouter();
  const todayIso = useTodayIso();
  const [createOpen, setCreateOpen] = useState(!setupRequired && initialCreateOpen);

  // Create form state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[4]);
  const [amountNgn, setAmountNgn] = useState('');
  const [neededByDate, setNeededByDate] = useState('');
  const [projectId, setProjectId] = useState(initialProjectId);
  const [assignmentId, setAssignmentId] = useState(initialAssignmentId);
  const [departmentId, setDepartmentId] = useState('');
  const [payeeName, setPayeeName] = useState('');
  const [paymentDetails, setPaymentDetails] = useState('');
  const [description, setDescription] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [editAmount, setEditAmount] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editProjectId, setEditProjectId] = useState('');
  const [editAssignmentId, setEditAssignmentId] = useState('');
  const [editDeptId, setEditDeptId] = useState('');
  const [editPayee, setEditPayee] = useState('');
  const [editPayDetails, setEditPayDetails] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const awaitingCount = requests.filter((r) => r.status === 'submitted').length;
  const approvedUnpaidCount = requests.filter((r) => r.status === 'approved').length;
  const paidTotal = requests
    .filter((r) => r.status === 'paid')
    .reduce((s, r) => s + Number(r.approved_amount_ngn ?? r.amount_ngn ?? 0), 0);

  function startEdit(req: ExpenseRequestView) {
    setEditingId(req.id);
    setEditTitle(req.title);
    setEditCategory(req.category);
    setEditAmount(String(req.amount_ngn));
    setEditDate(req.needed_by_date);
    setEditProjectId(req.project_id ?? '');
    setEditAssignmentId(req.assignment_id ?? '');
    setEditDeptId(req.department_id ?? '');
    setEditPayee(req.payee_name ?? '');
    setEditPayDetails(req.payment_details ?? '');
    setEditDesc(req.description);
  }

  async function handleCreate(saveAsDraft: boolean) {
    const effectiveDate = neededByDate || todayIso;
    const numericAmount = Number(amountNgn.replace(/,/g, '').trim());
    if (!effectiveDate) {
      toast.error('Select a needed-by date.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      toast.error('Enter a valid amount greater than zero.');
      return;
    }

    setSaving(true);
    const res = await createExpenseRequestAction({
      title,
      category,
      description,
      amountNgn: numericAmount,
      neededByDate: effectiveDate,
      projectId,
      assignmentId,
      departmentId,
      payeeName,
      paymentDetails,
      saveAsDraft,
    });

    if (!res.ok || !res.data) {
      setSaving(false);
      toast.error(res.error ?? 'Could not save expense request.');
      return;
    }

    if (receiptFile) {
      const up = await uploadAndRegisterFinanceReceipt(
        'expense_request',
        res.data.id,
        receiptFile
      );
      if (!up.ok) {
        toast.warning(`Request saved, but receipt failed: ${up.error}`);
      }
    }

    setSaving(false);
    toast.success(
      saveAsDraft
        ? 'Expense request saved as draft.'
        : 'Expense request submitted for CEO review.'
    );
    setTitle('');
    setAmountNgn('');
    setDescription('');
    setPayeeName('');
    setPaymentDetails('');
    setReceiptFile(null);
    setCreateOpen(false);
    router.refresh();
  }

  async function handleUpdate(e: FormEvent, requestId: string, submitNow: boolean) {
    e.preventDefault();
    const numericAmount = Number(editAmount.replace(/,/g, '').trim());
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      toast.error('Enter a valid positive amount.');
      return;
    }

    setBusyId(requestId);
    const res = await updateExpenseRequestAction({
      requestId,
      title: editTitle,
      category: editCategory,
      description: editDesc,
      amountNgn: numericAmount,
      neededByDate: editDate,
      projectId: editProjectId,
      assignmentId: editAssignmentId,
      departmentId: editDeptId,
      payeeName: editPayee,
      paymentDetails: editPayDetails,
      submitNow,
    });
    setBusyId(null);

    if (!res.ok) {
      toast.error(res.error ?? 'Could not save update.');
      return;
    }

    toast.success(submitNow ? 'Request resubmitted for approval.' : 'Draft updated.');
    setEditingId(null);
    router.refresh();
  }

  async function handleCancel(requestId: string) {
    if (!window.confirm('Cancel this expense request?')) return;
    setBusyId(requestId);
    const res = await cancelExpenseRequestAction({ requestId });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error ?? 'Could not cancel request.');
      return;
    }
    toast.success('Expense request cancelled.');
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
      {viewerRole === 'CEO' ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-secondary/40 px-4 py-2.5 text-xs text-brand-charcoal">
          <span>Showing your personal requests. Use Finance &amp; Ledger to review team requests.</span>
          <Link href="/portal/finance?tab=requests" className="font-semibold text-brand-navy hover:underline">
            Open Finance &amp; Approvals {'->'}
          </Link>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="My Requests" value={requests.length} note="Total logged requests" icon={Receipt} badge="Live" />
        <KpiCard
          label="Awaiting Approval"
          value={awaitingCount}
          note="Submitted for review"
          icon={Clock}
          badge="Live"
          tone={awaitingCount > 0 ? 'gold' : 'default'}
        />
        <KpiCard
          label="Approved (Unpaid)"
          value={approvedUnpaidCount}
          note="Pending fund release"
          icon={CheckCircle2}
          badge="Live"
        />
        <KpiCard
          label="Disbursed to Me"
          value={formatNgn(paidTotal)}
          note="Confirmed paid requests"
          icon={Wallet}
          badge="Live"
          tone="navy"
        />
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setCreateOpen((v) => !v)}
          className="inline-flex h-10 items-center gap-1.5 rounded-md bg-brand-navy px-4 text-xs font-semibold text-white hover:bg-brand-navy-light"
        >
          {createOpen ? (
            <>
              <X className="size-4" aria-hidden="true" />
              Close Form
            </>
          ) : (
            <>
              <Plus className="size-4" aria-hidden="true" />
              New Expense Request
            </>
          )}
        </button>
      </div>

      {createOpen ? (
        <Card className="border-brand-navy/20 bg-white">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Submit Site Expense Request</CardTitle>
            <p className="text-xs text-muted-foreground">
              Request petty cash, fuel, or material funds. Approval and payment release
              are verified separately by Management.
            </p>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleCreate(false);
              }}
              className="space-y-4"
            >
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="exp-title" className="text-xs font-medium text-muted-foreground">
                    Request Title *
                  </label>
                  <input
                    id="exp-title"
                    type="text"
                    required
                    minLength={3}
                    maxLength={160}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Diesel for generator at V.i bridge site"
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="exp-amount" className="text-xs font-medium text-muted-foreground">
                    Amount Needed (NGN) *
                  </label>
                  <input
                    id="exp-amount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={amountNgn}
                    onChange={(e) => setAmountNgn(e.target.value)}
                    placeholder="45000"
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="exp-cat" className="text-xs font-medium text-muted-foreground">
                    Category
                  </label>
                  <select
                    id="exp-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="exp-date" className="text-xs font-medium text-muted-foreground">
                    Needed By (WAT)
                  </label>
                  <input
                    id="exp-date"
                    type="date"
                    value={neededByDate || todayIso}
                    onChange={(e) => setNeededByDate(e.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="exp-project" className="text-xs font-medium text-muted-foreground">
                    Linked Project (optional)
                  </label>
                  <select
                    id="exp-project"
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  >
                    <option value="">General / Unlinked</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {`${p.project_code} - ${p.name}`}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="exp-assignment" className="text-xs font-medium text-muted-foreground">
                    Linked Assignment (optional)
                  </label>
                  <select
                    id="exp-assignment"
                    value={assignmentId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setAssignmentId(nextId);
                      const a = assignments.find((x) => x.id === nextId);
                      if (a?.project_id && !projectId) setProjectId(a.project_id);
                    }}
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
                  <label htmlFor="exp-dept" className="text-xs font-medium text-muted-foreground">
                    Department (optional)
                  </label>
                  <select
                    id="exp-dept"
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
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
                  <label htmlFor="exp-payee" className="text-xs font-medium text-muted-foreground">
                    Payee / Vendor Name
                  </label>
                  <input
                    id="exp-payee"
                    type="text"
                    maxLength={160}
                    value={payeeName}
                    onChange={(e) => setPayeeName(e.target.value)}
                    placeholder="Who receives payment"
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="exp-pay-details" className="text-xs font-medium text-muted-foreground">
                    Bank / Payment Details (optional)
                  </label>
                  <input
                    id="exp-pay-details"
                    type="text"
                    maxLength={400}
                    value={paymentDetails}
                    onChange={(e) => setPaymentDetails(e.target.value)}
                    placeholder="Bank name, account number, account name"
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="exp-receipt" className="text-xs font-medium text-muted-foreground">
                    Quote / Receipt Proof (optional)
                  </label>
                  <input
                    id="exp-receipt"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/heic,application/pdf,.jpg,.jpeg,.png,.webp,.heic,.pdf"
                    onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
                    className="h-10 w-full rounded-md border border-input bg-white px-2 py-2 text-xs text-brand-navy"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="exp-desc" className="text-xs font-medium text-muted-foreground">
                  Justification / Breakdown *
                </label>
                <textarea
                  id="exp-desc"
                  rows={3}
                  required
                  minLength={5}
                  maxLength={3000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="List exact quantities, unit prices, and why this spend is required..."
                  className="w-full rounded-md border border-input bg-white px-3 py-2 text-sm text-brand-navy"
                />
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleCreate(true)}
                  className="h-9 rounded-md border border-border bg-white px-4 text-xs font-medium text-brand-navy hover:bg-secondary disabled:opacity-50"
                >
                  Save Draft
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-navy px-4 text-xs font-semibold text-white hover:bg-brand-navy-light disabled:opacity-50"
                >
                  {saving ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : null}
                  {saving ? 'Submitting...' : 'Submit Request'}
                </button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {requests.length === 0 ? (
        <EmptyState
          icon={<Receipt className="size-6" aria-hidden="true" />}
          title="No expense requests yet"
          description="Submit your first field petty cash or material request above."
        />
      ) : (
        <div className="space-y-3">
          {requests.map((req) => {
            const canEdit = req.status === 'draft' || req.status === 'returned';
            const canAttach = canEdit || req.status === 'submitted';
            const canCancel = canAttach;
            const isEditing = editingId === req.id;
            const isBusy = busyId === req.id;

            return (
              <Card key={req.id} className="border-border">
                <CardContent className="space-y-3 p-4">
                  {isEditing ? (
                    <form
                      onSubmit={(e) => handleUpdate(e, req.id, false)}
                      className="space-y-3"
                    >
                      <div className="grid gap-3 sm:grid-cols-3">
                        <input
                          type="text"
                          required
                          minLength={3}
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="h-9 rounded-md border border-input bg-white px-2.5 text-xs text-brand-navy sm:col-span-2"
                        />
                        <input
                          type="number"
                          required
                          min="0.01"
                          step="0.01"
                          value={editAmount}
                          onChange={(e) => setEditAmount(e.target.value)}
                          className="h-9 rounded-md border border-input bg-white px-2.5 text-xs text-brand-navy"
                        />
                        <select
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value)}
                          className="h-9 rounded-md border border-input bg-white px-2.5 text-xs text-brand-navy"
                        >
                          {EXPENSE_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <input
                          type="date"
                          value={editDate}
                          onChange={(e) => setEditDate(e.target.value)}
                          className="h-9 rounded-md border border-input bg-white px-2.5 text-xs text-brand-navy"
                        />
                        <select
                          value={editProjectId}
                          onChange={(e) => setEditProjectId(e.target.value)}
                          className="h-9 rounded-md border border-input bg-white px-2.5 text-xs text-brand-navy"
                        >
                          <option value="">General / Unlinked</option>
                          {projects.map((p) => (
                            <option key={p.id} value={p.id}>
                              {`${p.project_code} - ${p.name}`}
                            </option>
                          ))}
                        </select>
                      </div>
                      <textarea
                        rows={2}
                        required
                        minLength={5}
                        value={editDesc}
                        onChange={(e) => setEditDesc(e.target.value)}
                        className="w-full rounded-md border border-input bg-white px-2.5 py-2 text-xs text-brand-navy"
                      />
                      <div className="flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="h-8 rounded-md border border-border bg-white px-3 text-xs"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={isBusy}
                          className="h-8 rounded-md border border-brand-navy bg-white px-3 text-xs font-medium text-brand-navy"
                        >
                          Save Draft
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={(e) => handleUpdate(e, req.id, true)}
                          className="h-8 rounded-md bg-brand-navy px-3 text-xs font-semibold text-white"
                        >
                          Save &amp; Submit
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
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
                            {req.assignmentTitle ? <span>Task: {req.assignmentTitle}</span> : null}
                          </div>
                          <p className="text-xs text-brand-charcoal">{req.description}</p>
                          {req.review_note ? (
                            <p className="rounded bg-amber-50 px-2 py-1 text-[11px] text-amber-900">
                              <strong>Review Note:</strong> {req.review_note}
                            </p>
                          ) : null}
                          {req.status === 'paid' ? (
                            <p className="text-[11px] font-medium text-emerald-800">
                              Paid on {req.paid_date ? formatNigeriaDate(req.paid_date) : '-'} via{' '}
                              {req.payment_method
                                ? PAYMENT_METHOD_LABELS[req.payment_method]
                                : 'Recorded'}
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
                        {canEdit ? (
                          <button
                            type="button"
                            onClick={() => startEdit(req)}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-white px-2.5 text-xs font-medium text-brand-navy hover:bg-secondary"
                          >
                            <Pencil className="size-3.5" aria-hidden="true" />
                            Edit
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
                        {canAttach ? (
                          <ReceiptUploadButton
                            entityType="expense_request"
                            entityId={req.id}
                            label={req.receipt_path ? 'Replace Receipt' : 'Attach Proof'}
                            onUploaded={() => router.refresh()}
                          />
                        ) : null}
                        {canCancel ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleCancel(req.id)}
                            className="ml-auto h-8 rounded-md border border-red-200 bg-white px-2.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                          >
                            Cancel Request
                          </button>
                        ) : null}
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}