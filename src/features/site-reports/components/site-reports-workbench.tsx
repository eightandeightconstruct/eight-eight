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
  ClipboardCheck,
  FileText,
  FolderKanban,
  Loader2,
  MapPin,
  Paperclip,
  Plus,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { createSiteReportAction } from '@/features/site-reports/actions';
import { formatNigeriaDate, getNigeriaTodayIso } from '@/lib/datetime';
import { cn } from '@/lib/utils';
import type { UserRole } from '@/types/roles';
import {
  SITE_REPORT_SHIFTS,
  SITE_REPORT_STATUS_LABELS,
  type SiteReportShift,
  type SiteReportStatus,
  type SiteReportSummaryView,
} from '@/types/site-reports';
import type { DepartmentRow } from '@/types/staff';

interface AssignmentOption {
  id: string;
  title: string;
  site_location: string;
  project_id?: string | null;
}

interface ProjectOption {
  id: string;
  project_code: string;
  name: string;
  site_location: string;
  status: string;
}

interface SupervisorOption {
  id: string;
  full_name: string;
}

const noopSubscribe = () => () => {};

function useTodayIso(): string {
  return useSyncExternalStore(
    noopSubscribe,
    () => getNigeriaTodayIso(),
    () => ''
  );
}

function statusBadgeClass(status: SiteReportStatus): string {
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

type FilterKey =
  | 'all'
  | 'today'
  | 'draft'
  | 'awaiting_admin'
  | 'pending_ceo'
  | 'returned'
  | 'approved';

export function SiteReportsWorkbench({
  viewerRole,
  reports,
  supervisors,
  departments,
  assignments,
  projects = [],
  setupRequired,
  initialCreateOpen = false,
  initialAssignmentId = '',
  initialProjectId = '',
}: {
  viewerRole: UserRole;
  reports: SiteReportSummaryView[];
  supervisors: SupervisorOption[];
  departments: DepartmentRow[];
  assignments: AssignmentOption[];
  projects?: ProjectOption[];
  setupRequired: boolean;
  initialCreateOpen?: boolean;
  initialAssignmentId?: string;
  initialProjectId?: string;
}) {
  const router = useRouter();
  const todayIso = useTodayIso();
  const isSupervisor = viewerRole === 'SITE_SUPERVISOR';
  const isAdmin = viewerRole === 'ADMIN';
  const isCeo = viewerRole === 'CEO';
  const isManager = isAdmin || isCeo;

  const initialAssignment = initialAssignmentId
    ? (assignments.find((a) => a.id === initialAssignmentId) ?? null)
    : null;
  const initialProject = initialProjectId
    ? (projects.find((p) => p.id === initialProjectId) ?? null)
    : null;

  const [filter, setFilter] = useState<FilterKey>('all');
  const [search, setSearch] = useState('');
  const [supervisorFilter, setSupervisorFilter] = useState('ALL');
  const [createOpen, setCreateOpen] = useState(
    isSupervisor && !setupRequired && initialCreateOpen
  );

  const [title, setTitle] = useState('');
  const [siteLocation, setSiteLocation] = useState(
    initialAssignment?.site_location ?? initialProject?.site_location ?? ''
  );
  const [reportDate, setReportDate] = useState('');
  const [shiftLabel, setShiftLabel] = useState<SiteReportShift>('Day Shift');
  const [weatherCondition, setWeatherCondition] = useState('');
  const [headcount, setHeadcount] = useState('0');
  const [assignmentId, setAssignmentId] = useState(initialAssignment?.id ?? '');
  const [projectId, setProjectId] = useState(
    initialProject?.id ?? initialAssignment?.project_id ?? ''
  );
  const [departmentId, setDepartmentId] = useState('');
  const [workCompletedSummary, setWorkCompletedSummary] = useState('');
  const [materialsUsed, setMaterialsUsed] = useState('');
  const [equipmentNotes, setEquipmentNotes] = useState('');
  const [safetyIncidents, setSafetyIncidents] = useState('');
  const [blockersOrRisks, setBlockersOrRisks] = useState('');
  const [nextDayPlan, setNextDayPlan] = useState('');
  const [saving, setSaving] = useState(false);

  const todayCount = todayIso
    ? reports.filter((r) => r.report_date === todayIso).length
    : 0;
  const awaitingAdminCount = reports.filter(
    (r) => r.status === 'submitted_for_review'
  ).length;
  const pendingCeoCount = reports.filter(
    (r) => r.status === 'admin_verified'
  ).length;
  const approvedCount = reports.filter((r) => r.status === 'approved').length;

  const filtered = reports.filter((item) => {
    if (filter === 'today' && todayIso && item.report_date !== todayIso) return false;
    if (filter === 'draft' && item.status !== 'draft') return false;
    if (filter === 'awaiting_admin' && item.status !== 'submitted_for_review') {
      return false;
    }
    if (filter === 'pending_ceo' && item.status !== 'admin_verified') return false;
    if (filter === 'returned' && item.status !== 'returned') return false;
    if (filter === 'approved' && item.status !== 'approved') return false;
    if (
      isManager &&
      supervisorFilter !== 'ALL' &&
      item.submitted_by !== supervisorFilter
    ) {
      return false;
    }
    if (search.trim().length > 0) {
      const q = search.trim().toLowerCase();
      const assignmentCode = item.assignment_id
        ? `asn-${item.assignment_id.slice(0, 8).toLowerCase()}`
        : '';
      const match =
        item.title.toLowerCase().includes(q) ||
        item.report_code.toLowerCase().includes(q) ||
        item.site_location.toLowerCase().includes(q) ||
        item.supervisorName.toLowerCase().includes(q) ||
        (item.assignmentTitle?.toLowerCase().includes(q) ?? false) ||
        (assignmentCode ? assignmentCode.includes(q) : false) ||
        (item.projectName?.toLowerCase().includes(q) ?? false) ||
        (item.projectCode?.toLowerCase().includes(q) ?? false);
      if (!match) return false;
    }
    return true;
  });

  function handlePickAssignment(id: string) {
    setAssignmentId(id);
    if (!id) return;
    const match = assignments.find((a) => a.id === id);
    if (match) {
      if (!siteLocation.trim()) {
        setSiteLocation(match.site_location);
      }
      if (match.project_id && !projectId) {
        setProjectId(match.project_id);
      }
    }
  }

  function handlePickProject(id: string) {
    setProjectId(id);
    if (!id) return;
    const match = projects.find((p) => p.id === id);
    if (match && !siteLocation.trim()) {
      setSiteLocation(match.site_location);
    }
  }

  async function handleCreateDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const effectiveDate = reportDate || todayIso;
    if (!effectiveDate) {
      toast.error('Select a report date.');
      return;
    }

    const parsedHeadcount = Number(headcount || '0');
    if (
      !Number.isInteger(parsedHeadcount) ||
      parsedHeadcount < 0 ||
      parsedHeadcount > 5000
    ) {
      toast.error('Enter a valid whole-number headcount (0–5000).');
      return;
    }

    setSaving(true);
    const result = await createSiteReportAction({
      title,
      siteLocation,
      reportDate: effectiveDate,
      shiftLabel,
      weatherCondition,
      headcount: parsedHeadcount,
      assignmentId,
      projectId,
      departmentId,
      workCompletedSummary,
      materialsUsed,
      equipmentNotes,
      safetyIncidents,
      blockersOrRisks,
      nextDayPlan,
    });
    setSaving(false);

    if (!result.ok || !result.data) {
      toast.error(result.error ?? 'Could not create draft report.');
      return;
    }

    toast.success('Draft saved. Attach photos/videos, then submit to Admin.');
    router.push(`/portal/field-reports/${result.data.id}`);
  }

  if (setupRequired) {
    return (
      <Card className="border-amber-300 bg-amber-50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-amber-900">
            <AlertTriangle className="size-5" aria-hidden="true" />
            Phase 08 Database Migration Required
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-amber-900">
          Run{' '}
          <code className="rounded bg-amber-100 px-1.5 py-0.5 text-xs">
            supabase/migrations/20261229000008_phase08_site_reporting.sql
          </code>{' '}
          in your Supabase SQL Editor, then refresh this page.
        </CardContent>
      </Card>
    );
  }

  const filterButtons: readonly [FilterKey, string][] = [
    ['all', 'All'],
    ['today', 'Today'],
    ...(isSupervisor ? ([['draft', 'Drafts']] as [FilterKey, string][]) : []),
    ['awaiting_admin', 'Awaiting Admin Verify'],
    ['pending_ceo', 'Pending CEO'],
    ['returned', 'Returned'],
    ['approved', 'Approved'],
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <KpiCard
          label="Reports Today"
          value={todayCount}
          note={todayIso ? `${todayIso} (WAT)` : 'Nigeria time (WAT)'}
          icon={Calendar}
          tone="navy"
          badge="Live"
        />
        <KpiCard
          label="Awaiting Admin Verify"
          value={awaitingAdminCount}
          note="Step 2 of 3"
          icon={ShieldCheck}
          tone={isAdmin && awaitingAdminCount > 0 ? 'gold' : 'default'}
          badge="Live"
        />
        <KpiCard
          label="Pending CEO Approval"
          value={pendingCeoCount}
          note="Admin verified"
          icon={ClipboardCheck}
          tone={isCeo && pendingCeoCount > 0 ? 'gold' : 'default'}
          badge="Live"
        />
        <KpiCard
          label="CEO Approved"
          value={approvedCount}
          note="Closed & locked"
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

        {isSupervisor ? (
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
                New Daily Site Report
              </>
            )}
          </button>
        ) : null}
      </div>

      {isSupervisor && createOpen ? (
        <Card className="border-brand-navy/25">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              New Daily Site Report (Draft)
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Save as Draft first — you will immediately be taken to attach required
              site photos or videos and submit to Admin for verification. Dates use
              Nigeria time (WAT).
            </p>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateDraft} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-1.5 sm:col-span-2">
                  <label
                    htmlFor="sr-title"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Report Title
                  </label>
                  <input
                    id="sr-title"
                    type="text"
                    required
                    minLength={3}
                    maxLength={160}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Block A Concrete Flooring — Day Summary"
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="sr-date"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Report Date (WAT)
                  </label>
                  <input
                    id="sr-date"
                    type="date"
                    required
                    value={reportDate || todayIso}
                    onChange={(e) => setReportDate(e.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="sr-location"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Site Location
                  </label>
                  <input
                    id="sr-location"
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
                    htmlFor="sr-shift"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Shift
                  </label>
                  <select
                    id="sr-shift"
                    value={shiftLabel}
                    onChange={(e) => setShiftLabel(e.target.value as SiteReportShift)}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  >
                    {SITE_REPORT_SHIFTS.map((shift) => (
                      <option key={shift} value={shift}>
                        {shift}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="sr-headcount"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Workers On Site
                  </label>
                  <input
                    id="sr-headcount"
                    type="number"
                    min={0}
                    max={5000}
                    step={1}
                    value={headcount}
                    onChange={(e) => setHeadcount(e.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="sr-weather"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Weather (optional)
                  </label>
                  <input
                    id="sr-weather"
                    type="text"
                    maxLength={80}
                    value={weatherCondition}
                    onChange={(e) => setWeatherCondition(e.target.value)}
                    placeholder="e.g. Sunny, Light rain"
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="sr-assignment"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Linked Assignment (optional)
                  </label>
                  <select
                    id="sr-assignment"
                    value={assignmentId}
                    onChange={(e) => handlePickAssignment(e.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  >
                    <option value="">None</option>
                    {assignments.map((a) => (
                      <option key={a.id} value={a.id}>
                        {`ASN-${a.id.slice(0, 8).toUpperCase()} - ${a.title} (${a.site_location})`}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="sr-project"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Linked Project (optional)
                  </label>
                  <select
                    id="sr-project"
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
                    htmlFor="sr-dept"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Department (optional)
                  </label>
                  <select
                    id="sr-dept"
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
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="sr-summary"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Work Completed Summary *
                </label>
                <textarea
                  id="sr-summary"
                  required
                  minLength={5}
                  maxLength={4000}
                  rows={3}
                  value={workCompletedSummary}
                  onChange={(e) => setWorkCompletedSummary(e.target.value)}
                  placeholder="Describe milestones completed, area covered, and quality observations..."
                  className="w-full rounded-md border border-input bg-white p-3 text-sm text-brand-navy"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="sr-materials"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Materials Used (optional)
                  </label>
                  <textarea
                    id="sr-materials"
                    rows={2}
                    maxLength={2500}
                    value={materialsUsed}
                    onChange={(e) => setMaterialsUsed(e.target.value)}
                    placeholder="e.g. 24 bags cement, 6 tonnes granite"
                    className="w-full rounded-md border border-input bg-white p-3 text-sm text-brand-navy"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="sr-equipment"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Equipment / Plant Notes (optional)
                  </label>
                  <textarea
                    id="sr-equipment"
                    rows={2}
                    maxLength={2000}
                    value={equipmentNotes}
                    onChange={(e) => setEquipmentNotes(e.target.value)}
                    placeholder="Mixer status, fuel used, downtime..."
                    className="w-full rounded-md border border-input bg-white p-3 text-sm text-brand-navy"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="sr-safety"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Safety / Incidents (optional)
                  </label>
                  <textarea
                    id="sr-safety"
                    rows={2}
                    maxLength={2000}
                    value={safetyIncidents}
                    onChange={(e) => setSafetyIncidents(e.target.value)}
                    placeholder="PPE compliance, near-misses, incidents..."
                    className="w-full rounded-md border border-input bg-white p-3 text-sm text-brand-navy"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="sr-blockers"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Blockers / Risks (optional)
                  </label>
                  <textarea
                    id="sr-blockers"
                    rows={2}
                    maxLength={2000}
                    value={blockersOrRisks}
                    onChange={(e) => setBlockersOrRisks(e.target.value)}
                    placeholder="Delays, missing materials, approvals needed..."
                    className="w-full rounded-md border border-input bg-white p-3 text-sm text-brand-navy"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="sr-next"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Next Day Plan (optional)
                </label>
                <textarea
                  id="sr-next"
                  rows={2}
                  maxLength={2000}
                  value={nextDayPlan}
                  onChange={(e) => setNextDayPlan(e.target.value)}
                  placeholder="Priorities scheduled for tomorrow's shift..."
                  className="w-full rounded-md border border-input bg-white p-3 text-sm text-brand-navy"
                />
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
                    <Camera className="size-4" aria-hidden="true" />
                  )}
                  Save Draft &amp; Attach Proof
                </button>
              </div>
            </form>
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
            placeholder="Search report title, code, ASN ID, site..."
            className="h-10 w-full rounded-md border border-input bg-white pr-3 pl-9 text-sm text-brand-navy"
          />
        </div>
        {isManager ? (
          <select
            aria-label="Filter by Supervisor"
            value={supervisorFilter}
            onChange={(e) => setSupervisorFilter(e.target.value)}
            className="h-10 rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
          >
            <option value="ALL">All Site Supervisors</option>
            {supervisors.map((s) => (
              <option key={s.id} value={s.id}>
                {s.full_name}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<FileText className="size-5" aria-hidden="true" />}
          title="No site reports match this filter"
          description={
            isSupervisor
              ? 'Click New Daily Site Report to log site progress, attach photo/video proof, and submit to Admin.'
              : 'Submitted site reports appear here automatically once Site Supervisors send them for verification.'
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <Link
              key={item.id}
              href={`/portal/field-reports/${item.id}`}
              className="block rounded-lg border border-border bg-white p-4 transition-colors hover:border-brand-navy/40 hover:bg-secondary/20"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] font-semibold text-muted-foreground">
                      {item.report_code}
                    </span>
                    <p className="font-semibold text-brand-navy">{item.title}</p>
                    <Badge
                      variant="outline"
                      className={cn(
                        'text-[11px] font-semibold',
                        statusBadgeClass(item.status)
                      )}
                    >
                      {SITE_REPORT_STATUS_LABELS[item.status]}
                    </Badge>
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
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="size-3.5 text-brand-gold" aria-hidden="true" />
                      {item.site_location}
                    </span>
                    <span>
                      {formatNigeriaDate(item.report_date)} · {item.shift_label}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="size-3.5" aria-hidden="true" />
                      {item.headcount} worker{item.headcount === 1 ? '' : 's'}
                    </span>
                    {isManager ? <span>Supervisor: {item.supervisorName}</span> : null}
                    {item.assignmentTitle && item.assignment_id ? (
                      <span className="font-mono text-[11px] font-medium text-brand-navy">
                        ASN-{item.assignment_id.slice(0, 8).toUpperCase()} ({item.assignmentTitle})
                      </span>
                    ) : item.assignmentTitle ? (
                      <span>Task: {item.assignmentTitle}</span>
                    ) : null}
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

                  <p className="line-clamp-1 text-xs text-brand-charcoal">
                    {item.work_completed_summary}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-3 text-[11px] font-semibold text-muted-foreground">
                  <span
                    className={cn(
                      'rounded px-2 py-0.5',
                      item.status === 'submitted_for_review' &&
                        'bg-brand-gold-soft text-brand-navy',
                      item.status === 'admin_verified' &&
                        'bg-indigo-50 text-indigo-800',
                      item.status === 'approved' &&
                        'bg-emerald-50 text-emerald-800'
                    )}
                  >
                    {item.status === 'draft' && '1/3 Draft'}
                    {item.status === 'returned' && 'Action: Revise'}
                    {item.status === 'submitted_for_review' && '2/3 Admin Verify'}
                    {item.status === 'admin_verified' && '3/3 CEO Approve'}
                    {item.status === 'approved' && '3/3 Closed'}
                  </span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}