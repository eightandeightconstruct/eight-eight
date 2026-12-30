'use client';

import { useState, useSyncExternalStore, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  FolderKanban,
  Loader2,
  MapPin,
  Paperclip,
  Plus,
  Search,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { createAssignmentAction } from '@/features/assignments/actions';
import { getNigeriaTodayIso } from '@/lib/datetime';
import { cn } from '@/lib/utils';
import {
  ASSIGNMENT_PRIORITY_LABELS,
  ASSIGNMENT_STATUS_LABELS,
  type AssignmentPriority,
  type AssignmentStatus,
  type AssignmentSummaryView,
} from '@/types/assignments';
import type { UserRole } from '@/types/roles';
import type { DepartmentRow } from '@/types/staff';

interface AssigneeOption {
  id: string;
  full_name: string;
  role_code: UserRole;
  department_id: string | null;
}

interface ProjectOption {
  id: string;
  project_code: string;
  name: string;
  site_location: string;
  status: string;
}

interface DraftTargetRow {
  key: string;
  title: string;
  unit: string;
  targetValue: string;
}

const noopSubscribe = () => () => {};

function useTodayIso(): string {
  return useSyncExternalStore(
    noopSubscribe,
    () => getNigeriaTodayIso(),
    () => ''
  );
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

function priorityBadgeClass(priority: AssignmentPriority): string {
  switch (priority) {
    case 'urgent':
      return 'border-red-300 bg-red-50 text-red-700';
    case 'high':
      return 'border-amber-300 bg-amber-50 text-amber-800';
    case 'normal':
      return 'border-border bg-white text-brand-charcoal';
    case 'low':
      return 'border-slate-200 bg-slate-50 text-slate-500';
  }
}

type FilterKey =
  | 'all'
  | 'today'
  | 'mine'
  | 'open'
  | 'review'
  | 'verified'
  | 'returned'
  | 'completed';

export function AssignmentsWorkbench({
  viewerId,
  viewerRole,
  assignments,
  assignees,
  departments,
  projects = [],
  setupRequired,
  initialCreateOpen = false,
  initialProjectId = '',
}: {
  viewerId: string;
  viewerRole: UserRole;
  assignments: AssignmentSummaryView[];
  assignees: AssigneeOption[];
  departments: DepartmentRow[];
  projects?: ProjectOption[];
  setupRequired: boolean;
  initialCreateOpen?: boolean;
  initialProjectId?: string;
}) {
  const router = useRouter();
  const todayIso = useTodayIso();
  const isCeo = viewerRole === 'CEO';
  const isAdmin = viewerRole === 'ADMIN';
  const isManager = isCeo || isAdmin;

  const initialProject = initialProjectId
    ? (projects.find((p) => p.id === initialProjectId) ?? null)
    : null;

  const [filter, setFilter] = useState<FilterKey>('all');
  const [search, setSearch] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('ALL');
  const [createOpen, setCreateOpen] = useState(
    isManager && !setupRequired && initialCreateOpen
  );

  const [title, setTitle] = useState('');
  const [siteLocation, setSiteLocation] = useState(
    initialProject?.site_location ?? ''
  );
  const [assignedTo, setAssignedTo] = useState(assignees[0]?.id ?? '');
  const [projectId, setProjectId] = useState(initialProject?.id ?? '');
  const [departmentId, setDepartmentId] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [dueTime, setDueTime] = useState('');
  const [priority, setPriority] = useState<AssignmentPriority>('normal');
  const [description, setDescription] = useState('');
  const [dailyTargetSummary, setDailyTargetSummary] = useState('');
  const [targetMetricLabel, setTargetMetricLabel] = useState('');
  const [targetQuantity, setTargetQuantity] = useState('');
  const [requireEvidence, setRequireEvidence] = useState(false);
  const [draftTargets, setDraftTargets] = useState<DraftTargetRow[]>([]);
  const [saving, setSaving] = useState(false);

  const todayCount = todayIso
    ? assignments.filter((a) => a.target_date === todayIso && a.status !== 'cancelled').length
    : 0;
  const activeCount = assignments.filter(
    (a) => a.status === 'assigned' || a.status === 'in_progress' || a.status === 'returned'
  ).length;
  const reviewCount = assignments.filter((a) => a.status === 'submitted_for_review').length;
  const verifiedCount = assignments.filter((a) => a.status === 'admin_verified').length;
  const completedCount = assignments.filter((a) => a.status === 'completed').length;
  const assignedToMeCount = assignments.filter((a) => a.assigned_to === viewerId).length;

  const filtered = assignments.filter((item) => {
    if (filter === 'today' && todayIso && item.target_date !== todayIso) return false;
    if (filter === 'mine' && item.assigned_to !== viewerId) return false;
    if (
      filter === 'open' &&
      item.status !== 'assigned' &&
      item.status !== 'in_progress'
    ) {
      return false;
    }
    if (filter === 'review' && item.status !== 'submitted_for_review') return false;
    if (filter === 'verified' && item.status !== 'admin_verified') return false;
    if (filter === 'completed' && item.status !== 'completed') return false;
    if (filter === 'returned' && item.status !== 'returned') return false;
    if (isManager && assigneeFilter !== 'ALL' && item.assigned_to !== assigneeFilter) {
      return false;
    }
    if (search.trim().length > 0) {
      const q = search.trim().toLowerCase();
      const shortCode = `asn-${item.id.slice(0, 8).toLowerCase()}`;
      const match =
        shortCode.includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.site_location.toLowerCase().includes(q) ||
        item.assigneeName.toLowerCase().includes(q) ||
        (item.projectName?.toLowerCase().includes(q) ?? false) ||
        (item.projectCode?.toLowerCase().includes(q) ?? false);
      if (!match) return false;
    }
    return true;
  });

  function handlePickProject(id: string) {
    setProjectId(id);
    if (!id) return;
    const match = projects.find((p) => p.id === id);
    if (match && !siteLocation.trim()) {
      setSiteLocation(match.site_location);
    }
  }

  function addDraftTargetRow() {
    setDraftTargets((prev) => [
      ...prev,
      { key: crypto.randomUUID(), title: '', unit: '', targetValue: '' },
    ]);
  }

  function updateDraftTarget(
    key: string,
    field: keyof Omit<DraftTargetRow, 'key'>,
    value: string
  ) {
    setDraftTargets((prev) =>
      prev.map((row) => (row.key === key ? { ...row, [field]: value } : row))
    );
  }

  function removeDraftTarget(key: string) {
    setDraftTargets((prev) => prev.filter((row) => row.key !== key));
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const effectiveDate = targetDate || todayIso;
    if (!effectiveDate) {
      toast.error('Select a target date.');
      return;
    }
    if (!assignedTo) {
      toast.error('Select an active staff member.');
      return;
    }

    const parsedQty =
      targetQuantity.trim() === '' ? null : Number(targetQuantity.trim());
    if (parsedQty !== null && (Number.isNaN(parsedQty) || parsedQty < 0)) {
      toast.error('Enter a valid non-negative target quantity.');
      return;
    }

    const cleanedTargets = draftTargets
      .filter((row) => row.title.trim().length > 0)
      .map((row) => ({
        title: row.title.trim(),
        unit: row.unit.trim() || undefined,
        targetValue:
          row.targetValue.trim() === '' ? null : Number(row.targetValue.trim()),
      }));

    if (
      cleanedTargets.some(
        (t) =>
          t.targetValue !== null &&
          (Number.isNaN(t.targetValue) || t.targetValue < 0)
      )
    ) {
      toast.error('Checklist target quantities must be non-negative numbers.');
      return;
    }

    setSaving(true);
    const result = await createAssignmentAction({
      title,
      description,
      siteLocation,
      projectId,
      departmentId,
      assignedTo,
      targetDate: effectiveDate,
      dueTime,
      priority,
      dailyTargetSummary,
      targetMetricLabel,
      targetQuantity: parsedQty,
      requireEvidence,
      targets: cleanedTargets,
    });
    setSaving(false);

    if (!result.ok) {
      toast.error(result.error ?? 'Could not create assignment.');
      if (result.data?.id) {
        router.push(`/portal/assignments/${result.data.id}`);
      }
      return;
    }

    toast.success('Assignment delegated.');
    setTitle('');
    setSiteLocation('');
    setDescription('');
    setDailyTargetSummary('');
    setTargetMetricLabel('');
    setTargetQuantity('');
    setDueTime('');
    setPriority('normal');
    setRequireEvidence(false);
    setDraftTargets([]);
    setCreateOpen(false);
    router.refresh();
  }

  if (setupRequired) {
    return (
      <Card className="border-amber-300 bg-amber-50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-amber-900">
            <AlertTriangle className="size-5" aria-hidden="true" />
            Phase 07 Database Migration Required
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-amber-900">
          Run the Phase 07 migrations in your Supabase SQL Editor, then refresh this page.
        </CardContent>
      </Card>
    );
  }

  const filterButtons: readonly [FilterKey, string][] = [
    ['all', 'All'],
    ['today', 'Today'],
    ...(isAdmin && assignedToMeCount > 0 ? ([['mine', 'Assigned to Me']] as [FilterKey, string][]) : []),
    ['open', 'Open'],
    ['review', 'Awaiting Review'],
    ['verified', 'Pending CEO'],
    ['returned', 'Returned'],
    ['completed', 'Completed'],
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <KpiCard
          label="Scheduled Today"
          value={todayCount}
          note={todayIso ? `${todayIso} (WAT)` : 'Nigeria time (WAT)'}
          icon={Calendar}
          tone="navy"
          badge="Live"
        />
        <KpiCard
          label="Active / Returned"
          value={activeCount}
          note="In assignee queue"
          icon={ClipboardList}
          badge="Live"
        />
        <KpiCard
          label={isCeo ? 'Pending Final Approval' : 'Awaiting Review'}
          value={isCeo ? verifiedCount : reviewCount}
          note={
            isCeo
              ? `${reviewCount} awaiting Admin verify`
              : `${verifiedCount} sent to CEO`
          }
          icon={Clock}
          tone={(isCeo ? verifiedCount : reviewCount) > 0 ? 'gold' : 'default'}
          badge="Live"
        />
        <KpiCard
          label="Completed"
          value={completedCount}
          note="CEO approved closed"
          icon={CheckCircle2}
          badge="Live"
        />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {filterButtons.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={cn(
                'inline-flex h-9 items-center rounded-md border px-3 text-xs font-semibold transition-colors',
                filter === key
                  ? 'border-brand-navy bg-brand-navy text-white'
                  : 'border-border bg-white text-brand-charcoal hover:bg-secondary'
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {isManager ? (
          <button
            type="button"
            onClick={() => setCreateOpen((prev) => !prev)}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-brand-navy px-4 text-sm font-semibold text-white hover:bg-brand-navy-light"
          >
            {createOpen ? (
              <>
                <X className="size-4" aria-hidden="true" />
                Close Form
              </>
            ) : (
              <>
                <Plus className="size-4" aria-hidden="true" />
                Assign Work &amp; Target
              </>
            )}
          </button>
        ) : null}
      </div>

      {isManager && createOpen ? (
        <Card className="border-brand-navy/25">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              Delegate Assignment &amp; Daily Target
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              {isCeo
                ? 'Delegate to any active Site Supervisor or Admin. Due times use Nigeria time (WAT).'
                : 'Delegate to any active Site Supervisor. Due times use Nigeria time (WAT).'}
            </p>
          </CardHeader>
          <CardContent>
            {assignees.length === 0 ? (
              <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                No active staff available for delegation. Add or reactivate staff in{' '}
                <Link href="/portal/staff" className="font-semibold underline">
                  Staff
                </Link>{' '}
                first.
              </div>
            ) : (
              <form onSubmit={handleCreate} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="space-y-1.5 sm:col-span-2">
                    <label
                      htmlFor="asgn-title"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Assignment Title
                    </label>
                    <input
                      id="asgn-title"
                      type="text"
                      required
                      minLength={3}
                      maxLength={160}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Pour foundation strip at Block A"
                      className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="asgn-priority"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Priority
                    </label>
                    <select
                      id="asgn-priority"
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as AssignmentPriority)}
                      className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                    >
                      <option value="low">Low</option>
                      <option value="normal">Normal</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="asgn-assignee"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      {isCeo ? 'Assign To (Supervisor or Admin)' : 'Site Supervisor'}
                    </label>
                    <select
                      id="asgn-assignee"
                      required
                      value={assignedTo}
                      onChange={(e) => setAssignedTo(e.target.value)}
                      className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                    >
                      {assignees.map((person) => (
                        <option key={person.id} value={person.id}>
                          {person.full_name} (
                          {person.role_code === 'ADMIN' ? 'Admin' : 'Site Supervisor'})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="asgn-location"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Site Location
                    </label>
                    <input
                      id="asgn-location"
                      type="text"
                      required
                      minLength={2}
                      maxLength={160}
                      value={siteLocation}
                      onChange={(e) => setSiteLocation(e.target.value)}
                      placeholder="Site name or address"
                      className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="asgn-dept"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Department (optional)
                    </label>
                    <select
                      id="asgn-dept"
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
                    <label
                      htmlFor="asgn-project"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Linked Project (optional)
                    </label>
                    <select
                      id="asgn-project"
                      value={projectId}
                      onChange={(e) => handlePickProject(e.target.value)}
                      className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                    >
                      <option value="">None</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {`${p.project_code} - ${p.name}`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="asgn-date"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Target Date (WAT)
                    </label>
                    <input
                      id="asgn-date"
                      type="date"
                      required
                      value={targetDate || todayIso}
                      onChange={(e) => setTargetDate(e.target.value)}
                      className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="asgn-time"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Due Time (WAT, optional)
                    </label>
                    <input
                      id="asgn-time"
                      type="time"
                      value={dueTime}
                      onChange={(e) => setDueTime(e.target.value)}
                      className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="asgn-metric"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Target Metric Unit (optional)
                    </label>
                    <input
                      id="asgn-metric"
                      type="text"
                      maxLength={80}
                      value={targetMetricLabel}
                      onChange={(e) => setTargetMetricLabel(e.target.value)}
                      placeholder="e.g. blocks, sqm, poles"
                      className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="asgn-qty"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Target Quantity (optional)
                    </label>
                    <input
                      id="asgn-qty"
                      type="number"
                      min={0}
                      step="any"
                      value={targetQuantity}
                      onChange={(e) => setTargetQuantity(e.target.value)}
                      placeholder="e.g. 200"
                      className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <label
                      htmlFor="asgn-summary"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Daily Target Goal (optional)
                    </label>
                    <input
                      id="asgn-summary"
                      type="text"
                      maxLength={600}
                      value={dailyTargetSummary}
                      onChange={(e) => setDailyTargetSummary(e.target.value)}
                      placeholder="Clear measurable outcome expected by end of shift"
                      className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                    />
                  </div>
                </div>

                <label className="flex cursor-pointer items-center gap-2.5 rounded-md border border-border bg-secondary/40 px-3 py-2.5 text-xs font-medium text-brand-navy">
                  <input
                    type="checkbox"
                    checked={requireEvidence}
                    onChange={(e) => setRequireEvidence(e.target.checked)}
                    className="size-4 accent-brand-navy"
                  />
                  <Camera className="size-4 text-brand-gold" aria-hidden="true" />
                  Require photo or video proof before assignee can submit for review
                </label>

                <div className="space-y-1.5">
                  <label
                    htmlFor="asgn-desc"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Instructions / Scope (optional)
                  </label>
                  <textarea
                    id="asgn-desc"
                    rows={3}
                    maxLength={3000}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Add material specifications, quality checks, or safety reminders..."
                    className="w-full rounded-md border border-input bg-white p-3 text-sm text-brand-navy"
                  />
                </div>

                <div className="space-y-3 rounded-lg border border-border bg-secondary/40 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-brand-navy">
                      <Target className="size-3.5 text-brand-gold" aria-hidden="true" />
                      Daily Target Checklist ({draftTargets.length})
                    </p>
                    <button
                      type="button"
                      onClick={addDraftTargetRow}
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-brand-navy/30 bg-white px-2.5 text-xs font-semibold text-brand-navy hover:bg-secondary"
                    >
                      <Plus className="size-3.5" aria-hidden="true" />
                      Add Checklist Target
                    </button>
                  </div>
                  {draftTargets.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Optional: break the day into verifiable checklist items the
                      assignee ticks off live.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {draftTargets.map((row) => (
                        <div
                          key={row.key}
                          className="grid gap-2 sm:grid-cols-[1fr_110px_110px_36px]"
                        >
                          <input
                            type="text"
                            maxLength={180}
                            value={row.title}
                            onChange={(e) =>
                              updateDraftTarget(row.key, 'title', e.target.value)
                            }
                            placeholder="Checklist task"
                            className="h-9 rounded-md border border-input bg-white px-2.5 text-xs text-brand-navy"
                          />
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={row.targetValue}
                            onChange={(e) =>
                              updateDraftTarget(row.key, 'targetValue', e.target.value)
                            }
                            placeholder="Qty"
                            className="h-9 rounded-md border border-input bg-white px-2.5 text-xs text-brand-navy"
                          />
                          <input
                            type="text"
                            maxLength={40}
                            value={row.unit}
                            onChange={(e) =>
                              updateDraftTarget(row.key, 'unit', e.target.value)
                            }
                            placeholder="Unit"
                            className="h-9 rounded-md border border-input bg-white px-2.5 text-xs text-brand-navy"
                          />
                          <button
                            type="button"
                            aria-label="Remove target row"
                            onClick={() => removeDraftTarget(row.key)}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-red-200 bg-white text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="inline-flex h-10 items-center rounded-md border border-border bg-white px-4 text-sm font-medium text-brand-navy hover:bg-secondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex h-10 items-center gap-2 rounded-md bg-brand-navy px-5 text-sm font-semibold text-white hover:bg-brand-navy-light disabled:opacity-50"
                  >
                    {saving ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Plus className="size-4" aria-hidden="true" />
                    )}
                    Assign Task
                  </button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-3 rounded-lg border border-border bg-white p-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className={cn('relative', !isManager && 'sm:col-span-2 lg:col-span-3')}>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search task title, ASN code, site location..."
            className="h-10 w-full rounded-md border border-input bg-white pr-3 pl-9 text-sm text-brand-navy"
          />
        </div>
        {isManager ? (
          <select
            aria-label="Filter by Assignee"
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="h-10 rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
          >
            <option value="ALL">All Assignees</option>
            {assignees.map((s) => (
              <option key={s.id} value={s.id}>
                {s.full_name}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="size-5" aria-hidden="true" />}
          title="No assignments match this filter"
          description={
            isManager
              ? 'Click Assign Work & Target above to delegate tasks and measurable daily goals.'
              : 'No tasks are assigned to you under this filter yet.'
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const targetQty =
              item.target_quantity !== null ? Number(item.target_quantity) : null;
            const doneQty = Number(item.completed_quantity ?? 0);
            const pct =
              targetQty !== null && targetQty > 0
                ? Math.min(100, Math.round((doneQty / targetQty) * 100))
                : item.totalTargets > 0
                  ? Math.round((item.completedTargets / item.totalTargets) * 100)
                  : null;
            const isMine = item.assigned_to === viewerId;

            return (
              <Link
                key={item.id}
                href={`/portal/assignments/${item.id}`}
                className="block rounded-lg border border-border bg-white p-4 transition-colors hover:border-brand-navy/40 hover:bg-secondary/20"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px] font-semibold text-brand-navy">
                        ASN-{item.id.slice(0, 8).toUpperCase()}
                      </span>
                      <p className="font-semibold text-brand-navy">{item.title}</p>
                      <Badge
                        variant="outline"
                        className={cn(
                          'text-[11px] font-semibold',
                          statusBadgeClass(item.status)
                        )}
                      >
                        {ASSIGNMENT_STATUS_LABELS[item.status]}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={cn(
                          'text-[10px] font-semibold',
                          priorityBadgeClass(item.priority)
                        )}
                      >
                        {ASSIGNMENT_PRIORITY_LABELS[item.priority]}
                      </Badge>
                      {isAdmin && isMine ? (
                        <Badge
                          variant="outline"
                          className="border-brand-navy/30 bg-brand-navy/5 text-[10px] font-semibold text-brand-navy"
                        >
                          Assigned to you
                        </Badge>
                      ) : null}
                      {item.require_evidence ? (
                        <Badge
                          variant="outline"
                          className={cn(
                            'inline-flex items-center gap-1 text-[10px] font-semibold',
                            item.evidenceCount > 0
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-amber-300 bg-amber-50 text-amber-800'
                          )}
                        >
                          <Camera className="size-3" aria-hidden="true" />
                          {item.evidenceCount > 0 ? 'Proof attached' : 'Proof required'}
                        </Badge>
                      ) : null}
                      {item.evidenceCount > 0 ? (
                        <Badge
                          variant="outline"
                          className="inline-flex items-center gap-1 text-[10px]"
                        >
                          <Paperclip className="size-3" aria-hidden="true" />
                          {item.evidenceCount}
                        </Badge>
                      ) : null}
                      {(item.reportCount ?? 0) > 0 ? (
                        <Badge
                          variant="outline"
                          className="inline-flex items-center gap-1 border-brand-navy/25 bg-brand-navy/5 text-[10px] font-semibold text-brand-navy"
                        >
                          <FileText className="size-3" aria-hidden="true" />
                          {item.reportCount} report{item.reportCount === 1 ? '' : 's'}
                        </Badge>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="size-3.5 text-brand-gold" aria-hidden="true" />
                        {item.site_location}
                      </span>
                      <span>
                        {item.target_date}
                        {item.due_time ? ` · Due ${item.due_time} WAT` : ''}
                      </span>
                      {isManager ? <span>Assignee: {item.assigneeName}</span> : null}
                      {item.departmentName ? <span>{item.departmentName}</span> : null}
                      {item.projectName && item.project_id ? (
                        <span className="inline-flex items-center gap-1 rounded bg-secondary/70 px-1.5 py-0.5 font-medium text-brand-navy">
                          <FolderKanban className="size-3 text-brand-gold" aria-hidden="true" />
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {item.projectCode ?? 'PRJ'}
                          </span>
                          {item.projectName}
                        </span>
                      ) : null}
                    </div>
                    {item.daily_target_summary ? (
                      <p className="text-xs text-brand-charcoal">
                        Target: {item.daily_target_summary}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 items-center gap-4">
                    {pct !== null ? (
                      <div className="w-28 space-y-1 text-right">
                        <p className="text-xs font-semibold text-brand-navy">
                          {targetQty !== null
                            ? `${doneQty} / ${targetQty}${item.target_metric_label ? ` ${item.target_metric_label}` : ''}`
                            : `${item.completedTargets} / ${item.totalTargets} items`}
                        </p>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                          <div
                            className={cn(
                              'h-full rounded-full transition-[width]',
                              pct >= 100 ? 'bg-emerald-600' : 'bg-brand-navy'
                            )}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    ) : null}
                    <ArrowRight
                      className="size-4 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}