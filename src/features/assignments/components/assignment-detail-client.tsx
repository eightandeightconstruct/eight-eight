'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Ban,
  Calendar,
  Camera,
  CheckCircle2,
  CheckSquare,
  ClipboardList,
  Clock,
  FileText,
  Loader2,
  Lock,
  MapPin,
  Plus,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Square,
  Target,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  addTargetItemAction,
  deleteAssignmentAction,
  deleteTargetItemAction,
  reviewAssignmentAction,
  toggleAssignmentRequireEvidenceAction,
  updateAssignmentProgressAction,
  updateTargetItemAction,
} from '@/features/assignments/actions';
import { AssignmentEvidenceSection } from '@/features/assignments/components/assignment-evidence-section';
import { formatNigeriaDate, formatNigeriaDateTime } from '@/lib/datetime';
import { cn } from '@/lib/utils';
import {
  ASSIGNMENT_PRIORITY_LABELS,
  ASSIGNMENT_STATUS_LABELS,
  type AssignmentEvidenceView,
  type AssignmentStatus,
  type AssignmentTargetRow,
  type WorkAssignmentRow,
} from '@/types/assignments';
import type { UserRole } from '@/types/roles';
import {
  SITE_REPORT_STATUS_LABELS,
  type SiteReportRow,
  type SiteReportStatus,
} from '@/types/site-reports';

export type LinkedSiteReportItem = Pick<
  SiteReportRow,
  | 'id'
  | 'report_code'
  | 'title'
  | 'report_date'
  | 'shift_label'
  | 'status'
  | 'headcount'
  | 'submitted_by'
> & {
  supervisorName: string;
};

function reportStatusBadgeClass(status: SiteReportStatus): string {
  switch (status) {
    case 'draft':
      return 'border-slate-300 bg-slate-100 text-slate-700';
    case 'submitted_for_review':
      return 'border-brand-gold/60 bg-brand-gold-soft text-brand-navy';
    case 'admin_verified':
      return 'border-indigo-200 bg-indigo-50 text-indigo-800';
    case 'approved':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'returned':
      return 'border-red-200 bg-red-50 text-red-700';
  }
}

function statusBadgeClass(status: AssignmentStatus): string {
  switch (status) {
    case 'assigned':
      return 'border-slate-300 bg-slate-100 text-slate-700';
    case 'in_progress':
      return 'border-sky-200 bg-sky-50 text-sky-800';
    case 'submitted_for_review':
      return 'border-brand-gold/60 bg-brand-gold-soft text-brand-navy';
    case 'admin_verified':
      return 'border-indigo-200 bg-indigo-50 text-indigo-800';
    case 'completed':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'returned':
      return 'border-red-200 bg-red-50 text-red-700';
    case 'cancelled':
      return 'border-slate-200 bg-slate-50 text-slate-500';
  }
}

export function AssignmentDetailClient({
  viewerId,
  viewerRole,
  assignment,
  targets,
  evidence,
  evidenceSetupRequired,
  assigneeName,
  assignerName,
  reviewerName,
  verifierName,
  departmentName,
  linkedReports = [],
  reportsSetupRequired = false,
  linkedProject = null,
}: {
  viewerId: string;
  viewerRole: UserRole;
  assignment: WorkAssignmentRow;
  targets: AssignmentTargetRow[];
  evidence: AssignmentEvidenceView[];
  evidenceSetupRequired: boolean;
  assigneeName: string;
  assignerName: string;
  reviewerName: string | null;
  verifierName: string | null;
  departmentName: string | null;
  linkedReports?: LinkedSiteReportItem[];
  reportsSetupRequired?: boolean;
  linkedProject?: {
    id: string;
    project_code: string;
    name: string;
    status: string;
  } | null;
}) {
  const router = useRouter();
  const isCeo = viewerRole === 'CEO';
  const isAdmin = viewerRole === 'ADMIN';
  const isAssignee = assignment.assigned_to === viewerId;

  const isEditableStatus =
    assignment.status === 'assigned' ||
    assignment.status === 'in_progress' ||
    assignment.status === 'returned';

  // Only the assigned performer (Supervisor, OR Admin when assigned directly by CEO) can execute
  const canPerform = isAssignee && isEditableStatus;

  // Only CEO (or Admin who created a task for someone else before closure) can manage checklist/proof rules
  const canManageStructure =
    isCeo ||
    (isAdmin &&
      assignment.assigned_by === viewerId &&
      !isAssignee &&
      assignment.status !== 'completed' &&
      assignment.status !== 'cancelled');

  // Admin can NEVER upload/delete proof on someone else's assignment
  const canUploadEvidence = isCeo || canPerform;

  const requireEvidence = Boolean(assignment.require_evidence);
  const missingRequiredProof = requireEvidence && evidence.length === 0;

  const [completedQty, setCompletedQty] = useState(
    String(Number(assignment.completed_quantity ?? 0))
  );
  const [supervisorNote, setSupervisorNote] = useState(
    assignment.supervisor_note ?? ''
  );
  const [savingProgress, setSavingProgress] = useState<string | null>(null);

  const [reviewNote, setReviewNote] = useState(assignment.review_note ?? '');
  const [reviewing, setReviewing] = useState<string | null>(null);

  const [newTargetTitle, setNewTargetTitle] = useState('');
  const [newTargetValue, setNewTargetValue] = useState('');
  const [newTargetUnit, setNewTargetUnit] = useState('');
  const [addingTarget, setAddingTarget] = useState(false);
  const [busyTargetId, setBusyTargetId] = useState<string | null>(null);

  const targetQty =
    assignment.target_quantity !== null ? Number(assignment.target_quantity) : null;
  const doneQty = Number(assignment.completed_quantity ?? 0);
  const completedItems = targets.filter((t) => t.is_completed).length;

  async function saveAssigneeStatus(
    nextStatus: 'assigned' | 'in_progress' | 'submitted_for_review'
  ) {
    if (nextStatus === 'submitted_for_review' && missingRequiredProof) {
      toast.error('Attach at least one photo or video proof before submitting.');
      return;
    }

    const parsedQty = Number(completedQty || '0');
    if (Number.isNaN(parsedQty) || parsedQty < 0) {
      toast.error('Enter a valid non-negative completed quantity.');
      return;
    }

    setSavingProgress(nextStatus);
    const result = await updateAssignmentProgressAction({
      assignmentId: assignment.id,
      status: nextStatus,
      completedQuantity: parsedQty,
      supervisorNote,
    });
    setSavingProgress(null);

    if (!result.ok) {
      toast.error(result.error ?? 'Could not save progress.');
      return;
    }

    toast.success(
      nextStatus === 'submitted_for_review'
        ? isAdmin
          ? 'Submitted to CEO for final approval.'
          : 'Submitted for Admin verification and CEO approval.'
        : nextStatus === 'in_progress'
          ? 'Progress saved (In Progress).'
          : 'Progress updated.'
    );
    router.refresh();
  }

  async function handleToggleTarget(target: AssignmentTargetRow) {
    if (!canPerform) return;
    setBusyTargetId(target.id);
    const nextDone = !target.is_completed;
    const defaultVal =
      nextDone &&
      Number(target.actual_value) === 0 &&
      target.target_value !== null
        ? Number(target.target_value)
        : Number(target.actual_value);

    const result = await updateTargetItemAction({
      targetId: target.id,
      assignmentId: assignment.id,
      isCompleted: nextDone,
      actualValue: defaultVal,
    });
    setBusyTargetId(null);

    if (!result.ok) {
      toast.error(result.error ?? 'Could not update target item.');
      return;
    }
    router.refresh();
  }

  async function handleAddTarget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsedVal =
      newTargetValue.trim() === '' ? null : Number(newTargetValue.trim());
    if (parsedVal !== null && (Number.isNaN(parsedVal) || parsedVal < 0)) {
      toast.error('Target value must be a non-negative number.');
      return;
    }

    setAddingTarget(true);
    const result = await addTargetItemAction({
      assignmentId: assignment.id,
      title: newTargetTitle,
      unit: newTargetUnit,
      targetValue: parsedVal,
    });
    setAddingTarget(false);

    if (!result.ok) {
      toast.error(result.error ?? 'Could not add target.');
      return;
    }

    toast.success('Checklist target added.');
    setNewTargetTitle('');
    setNewTargetValue('');
    setNewTargetUnit('');
    router.refresh();
  }

  async function handleDeleteTarget(targetId: string) {
    setBusyTargetId(targetId);
    const result = await deleteTargetItemAction({
      targetId,
      assignmentId: assignment.id,
    });
    setBusyTargetId(null);
    if (!result.ok) {
      toast.error(result.error ?? 'Could not delete target.');
      return;
    }
    toast.success('Checklist item removed.');
    router.refresh();
  }

  async function handleReviewDecision(
    decision: 'admin_verified' | 'completed' | 'returned' | 'cancelled' | 'in_progress'
  ) {
    setReviewing(decision);
    const result = await reviewAssignmentAction({
      assignmentId: assignment.id,
      decision,
      reviewNote,
    });
    setReviewing(null);

    if (!result.ok) {
      toast.error(result.error ?? 'Review decision failed.');
      return;
    }

    toast.success(
      decision === 'admin_verified'
        ? 'Verified and sent to CEO for final approval.'
        : `Assignment marked as ${ASSIGNMENT_STATUS_LABELS[decision]}.`
    );
    router.refresh();
  }

  async function handleToggleRequireEvidence() {
    setReviewing('proof-toggle');
    const result = await toggleAssignmentRequireEvidenceAction({
      assignmentId: assignment.id,
      requireEvidence: !requireEvidence,
    });
    setReviewing(null);

    if (!result.ok) {
      toast.error(result.error ?? 'Could not update proof requirement.');
      return;
    }
    toast.success(
      !requireEvidence
        ? 'Photo/video proof is now required before submission.'
        : 'Photo/video proof is now optional.'
    );
    router.refresh();
  }

  async function handleDeleteAssignment() {
    if (
      !window.confirm(
        'Permanently delete this assignment, checklist, and attached proof?'
      )
    ) {
      return;
    }
    setReviewing('delete');
    const result = await deleteAssignmentAction({ assignmentId: assignment.id });
    setReviewing(null);

    if (!result.ok) {
      toast.error(result.error ?? 'Could not delete assignment.');
      return;
    }
    toast.success('Assignment deleted.');
    router.push('/portal/assignments');
  }

  return (
    <div className="space-y-6">
      <Link
        href="/portal/assignments"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-brand-navy"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Back to Assignments
      </Link>

      <Card className="border-border">
        <CardContent className="space-y-4 p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  title={assignment.id}
                  className="rounded bg-secondary px-2 py-0.5 font-mono text-[11px] font-semibold text-brand-navy"
                >
                  ASN-{assignment.id.slice(0, 8).toUpperCase()}
                </span>
                <h1 className="font-heading text-2xl font-extrabold tracking-tight text-brand-navy">
                  {assignment.title}
                </h1>
                <Badge
                  variant="outline"
                  className={cn(
                    'text-xs font-semibold',
                    statusBadgeClass(assignment.status)
                  )}
                >
                  {ASSIGNMENT_STATUS_LABELS[assignment.status]}
                </Badge>
                <Badge variant="outline" className="text-[11px]">
                  {ASSIGNMENT_PRIORITY_LABELS[assignment.priority]} priority
                </Badge>
                {requireEvidence ? (
                  <Badge
                    variant="outline"
                    className={cn(
                      'inline-flex items-center gap-1 text-[11px] font-semibold',
                      evidence.length > 0
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-amber-300 bg-amber-50 text-amber-800'
                    )}
                  >
                    <Camera className="size-3" aria-hidden="true" />
                    {evidence.length > 0 ? 'Proof Attached' : 'Proof Required'}
                  </Badge>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5 text-brand-gold" aria-hidden="true" />
                  {assignment.site_location}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="size-3.5" aria-hidden="true" />
                  {assignment.target_date}
                  {assignment.due_time ? ` · Due ${assignment.due_time} WAT` : ''}
                </span>
                <span>
                  Assigned to: <strong className="text-brand-navy">{assigneeName}</strong>
                </span>
                <span>By: {assignerName}</span>
                {departmentName ? <span>{departmentName}</span> : null}
                {linkedProject ? (
                  <Link
                    href={`/portal/projects/${linkedProject.id}`}
                    className="inline-flex flex-wrap items-center gap-1.5 rounded border border-brand-navy/20 bg-secondary/60 px-2 py-0.5 text-[11px] font-semibold text-brand-navy hover:bg-secondary"
                  >
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {linkedProject.project_code}
                    </span>
                    <span>{linkedProject.name}</span>
                  </Link>
                ) : null}
              </div>
            </div>

            {targetQty !== null ? (
              <div className="shrink-0 rounded-lg border border-border bg-secondary/40 px-4 py-2.5 text-right">
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  Daily Target
                </p>
                <p className="text-lg font-extrabold text-brand-navy">
                  {doneQty} / {targetQty}{' '}
                  <span className="text-xs font-medium text-muted-foreground">
                    {assignment.target_metric_label ?? 'units'}
                  </span>
                </p>
              </div>
            ) : null}
          </div>

          {assignment.daily_target_summary ? (
            <div className="rounded-md border border-brand-gold/40 bg-brand-gold-soft/40 p-3 text-sm text-brand-navy">
              <span className="font-semibold">Daily Target Goal: </span>
              {assignment.daily_target_summary}
            </div>
          ) : null}

          {assignment.description ? (
            <div className="space-y-1 border-t border-border pt-4 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Instructions &amp; Scope
              </p>
              <p className="whitespace-pre-wrap leading-relaxed text-brand-charcoal">
                {assignment.description}
              </p>
            </div>
          ) : null}

          {verifierName && assignment.verified_at ? (
            <div className="flex items-center gap-2 rounded-md border border-indigo-200 bg-indigo-50 p-3 text-xs text-indigo-900">
              <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
              <span>
                Verified by <strong>{verifierName}</strong> on{' '}
                {formatNigeriaDateTime(assignment.verified_at)}.
              </span>
            </div>
          ) : null}

          {assignment.review_note ? (
            <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
              <span className="font-semibold">
                Management Review Note{reviewerName ? ` (${reviewerName})` : ''}:{' '}
              </span>
              {assignment.review_note}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="border-border">
            <CardHeader className="pb-3">
              <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
                <span className="flex items-center gap-2">
                  <Target className="size-4 text-brand-gold" aria-hidden="true" />
                  Daily Target Checklist
                </span>
                <span className="flex items-center gap-2 text-xs font-normal text-muted-foreground">
                  {!canPerform ? (
                    <span className="inline-flex items-center gap-1 rounded bg-secondary px-2 py-0.5 text-[11px]">
                      <Lock className="size-3" aria-hidden="true" />
                      Read-only
                    </span>
                  ) : null}
                  {completedItems} / {targets.length} completed
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {targets.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No itemized checklist targets added yet.
                </p>
              ) : (
                <div className="divide-y divide-border rounded-md border border-border">
                  {targets.map((target) => (
                    <div
                      key={target.id}
                      className="flex items-center justify-between gap-3 p-3"
                    >
                      <button
                        type="button"
                        disabled={busyTargetId === target.id || !canPerform}
                        onClick={() => void handleToggleTarget(target)}
                        className="flex min-w-0 flex-1 items-start gap-2.5 text-left disabled:cursor-default"
                      >
                        {target.is_completed ? (
                          <CheckSquare
                            className="mt-0.5 size-4 shrink-0 text-emerald-600"
                            aria-hidden="true"
                          />
                        ) : (
                          <Square
                            className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                        )}
                        <div className="min-w-0">
                          <p
                            className={cn(
                              'text-sm font-medium',
                              target.is_completed
                                ? 'text-muted-foreground line-through'
                                : 'text-brand-navy'
                            )}
                          >
                            {target.title}
                          </p>
                          {target.target_value !== null ? (
                            <p className="text-xs text-muted-foreground">
                              Target: {Number(target.target_value)}{' '}
                              {target.unit ?? ''}
                            </p>
                          ) : null}
                        </div>
                      </button>
                      {canManageStructure ? (
                        <button
                          type="button"
                          disabled={busyTargetId === target.id}
                          aria-label={`Remove ${target.title}`}
                          onClick={() => void handleDeleteTarget(target.id)}
                          className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}

              {canManageStructure ? (
                <form
                  onSubmit={handleAddTarget}
                  className="grid gap-2 border-t border-border pt-4 sm:grid-cols-[1fr_100px_100px_auto]"
                >
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={180}
                    value={newTargetTitle}
                    onChange={(e) => setNewTargetTitle(e.target.value)}
                    placeholder="Add checklist target..."
                    className="h-9 rounded-md border border-input bg-white px-3 text-xs text-brand-navy"
                  />
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={newTargetValue}
                    onChange={(e) => setNewTargetValue(e.target.value)}
                    placeholder="Qty"
                    className="h-9 rounded-md border border-input bg-white px-2.5 text-xs text-brand-navy"
                  />
                  <input
                    type="text"
                    maxLength={40}
                    value={newTargetUnit}
                    onChange={(e) => setNewTargetUnit(e.target.value)}
                    placeholder="Unit"
                    className="h-9 rounded-md border border-input bg-white px-2.5 text-xs text-brand-navy"
                  />
                  <button
                    type="submit"
                    disabled={addingTarget}
                    className="inline-flex h-9 items-center justify-center gap-1 rounded-md bg-brand-navy px-3 text-xs font-semibold text-white hover:bg-brand-navy-light disabled:opacity-50"
                  >
                    {addingTarget ? (
                      <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Plus className="size-3.5" aria-hidden="true" />
                    )}
                    Add
                  </button>
                </form>
              ) : null}
            </CardContent>
          </Card>

          <AssignmentEvidenceSection
            assignmentId={assignment.id}
            assignmentStatus={assignment.status}
            viewerId={viewerId}
            viewerRole={viewerRole}
            canUpload={canUploadEvidence}
            requireEvidence={requireEvidence}
            evidence={evidence}
            setupRequired={evidenceSetupRequired}
          />

          <Card className="border-border">
            <CardHeader className="pb-3">
              <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
                <span className="flex items-center gap-2">
                  <FileText className="size-4 text-brand-gold" aria-hidden="true" />
                  Linked Daily Site Reports ({linkedReports.length})
                </span>
                {viewerRole === 'SITE_SUPERVISOR' && isAssignee && !reportsSetupRequired ? (
                  <Link
                    href={`/portal/field-reports?new=1&assignmentId=${assignment.id}`}
                    className="inline-flex h-8 items-center gap-1 rounded-md bg-brand-navy px-2.5 text-xs font-semibold text-white hover:bg-brand-navy-light"
                  >
                    <Plus className="size-3.5" aria-hidden="true" />
                    New Report
                  </Link>
                ) : null}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {reportsSetupRequired ? (
                <p className="text-xs text-amber-800">
                  Run the Phase 08 migration in Supabase SQL Editor to link daily site reports here.
                </p>
              ) : linkedReports.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No daily site reports have been linked to this assignment yet.
                </p>
              ) : (
                <div className="divide-y divide-border rounded-md border border-border">
                  {linkedReports.map((rep) => (
                    <Link
                      key={rep.id}
                      href={`/portal/field-reports/${rep.id}`}
                      className="flex flex-col gap-1.5 p-3 transition-colors hover:bg-secondary/40 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px] font-semibold text-brand-navy">
                            {rep.report_code}
                          </span>
                          <p className="truncate text-sm font-semibold text-brand-navy">
                            {rep.title}
                          </p>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {formatNigeriaDate(rep.report_date)} &middot; {rep.shift_label} &middot;{' '}
                          {rep.headcount} worker{rep.headcount === 1 ? '' : 's'} &middot;{' '}
                          {rep.supervisorName}
                        </p>
                      </div>
                      <Badge
                        variant="outline"
                        className={cn(
                          'w-fit shrink-0 text-[11px] font-semibold',
                          reportStatusBadgeClass(rep.status)
                        )}
                      >
                        {SITE_REPORT_STATUS_LABELS[rep.status]}
                      </Badge>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Panel: Assignee Execution OR Admin Verify OR CEO Final Approval */}
        <div className="space-y-4">
          {isAssignee ? (
            <Card className="border-brand-navy/25">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <ClipboardList className="size-4 text-brand-navy" aria-hidden="true" />
                  Your Progress Update
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="prog-qty"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Completed Quantity
                    {assignment.target_metric_label
                      ? ` (${assignment.target_metric_label})`
                      : ''}
                  </label>
                  <input
                    id="prog-qty"
                    type="number"
                    min={0}
                    step="any"
                    disabled={!canPerform}
                    value={completedQty}
                    onChange={(e) => setCompletedQty(e.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy disabled:bg-secondary/50"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="prog-note"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Field Update Note
                  </label>
                  <textarea
                    id="prog-note"
                    rows={3}
                    maxLength={2000}
                    disabled={!canPerform}
                    value={supervisorNote}
                    onChange={(e) => setSupervisorNote(e.target.value)}
                    placeholder="Share completion summary or blockers..."
                    className="w-full rounded-md border border-input bg-white p-3 text-sm text-brand-navy disabled:bg-secondary/50"
                  />
                </div>

                {canPerform ? (
                  <div className="space-y-2">
                    {missingRequiredProof ? (
                      <p className="rounded-md border border-amber-300 bg-amber-50 p-2.5 text-[11px] font-medium text-amber-900">
                        Upload at least 1 site photo or video before submitting.
                      </p>
                    ) : null}
                    <button
                      type="button"
                      disabled={savingProgress !== null}
                      onClick={() => void saveAssigneeStatus('in_progress')}
                      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md border border-brand-navy bg-white px-4 text-sm font-semibold text-brand-navy hover:bg-secondary disabled:opacity-50"
                    >
                      {savingProgress === 'in_progress' ? (
                        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Save className="size-4" aria-hidden="true" />
                      )}
                      {assignment.status === 'assigned'
                        ? 'Start Work & Save'
                        : 'Save Progress'}
                    </button>
                    <button
                      type="button"
                      disabled={savingProgress !== null || missingRequiredProof}
                      onClick={() => void saveAssigneeStatus('submitted_for_review')}
                      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-brand-navy px-4 text-sm font-semibold text-white hover:bg-brand-navy-light disabled:opacity-50"
                    >
                      {savingProgress === 'submitted_for_review' ? (
                        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Send className="size-4" aria-hidden="true" />
                      )}
                      {isAdmin ? 'Submit to CEO for Review' : 'Submit for Review'}
                    </button>
                  </div>
                ) : (
                  <p className="rounded-md bg-secondary/60 p-3 text-xs text-muted-foreground">
                    Status is <strong>{ASSIGNMENT_STATUS_LABELS[assignment.status]}</strong>.
                    Editing is locked unless returned.
                  </p>
                )}
              </CardContent>
            </Card>
          ) : isAdmin ? (
            <Card className="border-brand-gold/40 bg-brand-gold-soft/30">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShieldCheck className="size-4 text-brand-navy" aria-hidden="true" />
                  Admin Verification
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {assignment.supervisor_note ? (
                  <div className="rounded-md border border-border bg-white p-3 text-xs text-brand-charcoal">
                    <p className="mb-1 font-semibold text-brand-navy">
                      Assignee Note:
                    </p>
                    <p className="whitespace-pre-wrap">{assignment.supervisor_note}</p>
                  </div>
                ) : null}

                {assignment.status === 'submitted_for_review' ? (
                  <>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="admin-verify-note"
                        className="text-xs font-semibold text-brand-navy"
                      >
                        Verification Note (required to return)
                      </label>
                      <textarea
                        id="admin-verify-note"
                        rows={3}
                        maxLength={2000}
                        value={reviewNote}
                        onChange={(e) => setReviewNote(e.target.value)}
                        placeholder="Confirm evidence reviewed or state correction needed..."
                        className="w-full rounded-md border border-input bg-white p-3 text-xs text-brand-navy"
                      />
                    </div>
                    <div className="space-y-2">
                      <button
                        type="button"
                        disabled={reviewing !== null}
                        onClick={() => void handleReviewDecision('admin_verified')}
                        className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-md bg-brand-navy px-3 text-xs font-semibold text-white hover:bg-brand-navy-light disabled:opacity-50"
                      >
                        <ShieldCheck className="size-4" aria-hidden="true" />
                        Verify &amp; Send to CEO
                      </button>
                      <button
                        type="button"
                        disabled={reviewing !== null}
                        onClick={() => void handleReviewDecision('returned')}
                        className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-amber-400 bg-white px-3 text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50"
                      >
                        <RotateCcw className="size-3.5" aria-hidden="true" />
                        Return for Correction
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="rounded-md border border-border bg-white p-3 text-xs text-muted-foreground">
                    <p className="mb-1 flex items-center gap-1.5 font-semibold text-brand-navy">
                      <Lock className="size-3.5" aria-hidden="true" />
                      Read-Only View
                    </p>
                    {assignment.status === 'admin_verified'
                      ? 'You have verified this task and sent it to the CEO for final approval.'
                      : assignment.status === 'completed'
                        ? 'Final CEO approval is complete. This record is closed.'
                        : assignment.status === 'cancelled'
                          ? 'This assignment has been cancelled by the CEO.'
                          : 'Waiting for the assignee to finish and submit. Only the assignee can tick items or upload proof.'}
                  </div>
                )}

                {canManageStructure && !evidenceSetupRequired ? (
                  <button
                    type="button"
                    disabled={reviewing !== null}
                    onClick={() => void handleToggleRequireEvidence()}
                    className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-brand-navy/30 bg-white px-3 text-xs font-semibold text-brand-navy hover:bg-secondary disabled:opacity-50"
                  >
                    <Camera className="size-3.5 text-brand-gold" aria-hidden="true" />
                    {requireEvidence
                      ? 'Proof Required (Switch to Optional)'
                      : 'Require Photo / Video Proof'}
                  </button>
                ) : null}
              </CardContent>
            </Card>
          ) : (
            <Card className="border-brand-gold/40 bg-brand-gold-soft/30">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Clock className="size-4 text-brand-navy" aria-hidden="true" />
                  CEO Final Approval
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {assignment.supervisor_note ? (
                  <div className="rounded-md border border-border bg-white p-3 text-xs text-brand-charcoal">
                    <p className="mb-1 font-semibold text-brand-navy">
                      Assignee Note:
                    </p>
                    <p className="whitespace-pre-wrap">{assignment.supervisor_note}</p>
                  </div>
                ) : null}

                {!evidenceSetupRequired ? (
                  <button
                    type="button"
                    disabled={reviewing !== null}
                    onClick={() => void handleToggleRequireEvidence()}
                    className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-brand-navy/30 bg-white px-3 text-xs font-semibold text-brand-navy hover:bg-secondary disabled:opacity-50"
                  >
                    <Camera className="size-3.5 text-brand-gold" aria-hidden="true" />
                    {requireEvidence
                      ? 'Proof Required (Switch to Optional)'
                      : 'Require Photo / Video Proof'}
                  </button>
                ) : null}

                <div className="space-y-1.5">
                  <label
                    htmlFor="ceo-review-note"
                    className="text-xs font-semibold text-brand-navy"
                  >
                    Review Note (required to return)
                  </label>
                  <textarea
                    id="ceo-review-note"
                    rows={3}
                    maxLength={2000}
                    value={reviewNote}
                    onChange={(e) => setReviewNote(e.target.value)}
                    placeholder="Final feedback or correction instructions..."
                    className="w-full rounded-md border border-input bg-white p-3 text-xs text-brand-navy"
                  />
                </div>

                <div className="space-y-2">
                  {assignment.status !== 'completed' ? (
                    <button
                      type="button"
                      disabled={reviewing !== null}
                      onClick={() => void handleReviewDecision('completed')}
                      className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-md bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                    >
                      <CheckCircle2 className="size-4" aria-hidden="true" />
                      Final Approve (Mark Completed)
                    </button>
                  ) : null}
                  {assignment.status !== 'returned' ? (
                    <button
                      type="button"
                      disabled={reviewing !== null}
                      onClick={() => void handleReviewDecision('returned')}
                      className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-amber-400 bg-white px-3 text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50"
                    >
                      <RotateCcw className="size-3.5" aria-hidden="true" />
                      Return for Correction
                    </button>
                  ) : null}
                  {assignment.status !== 'cancelled' ? (
                    <button
                      type="button"
                      disabled={reviewing !== null}
                      onClick={() => void handleReviewDecision('cancelled')}
                      className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-border bg-white px-3 text-xs font-semibold text-muted-foreground hover:bg-secondary disabled:opacity-50"
                    >
                      <Ban className="size-3.5" aria-hidden="true" />
                      Cancel Assignment
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={reviewing !== null}
                    onClick={() => void handleDeleteAssignment()}
                    className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-red-200 bg-white px-3 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                    Delete Assignment (CEO)
                  </button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}