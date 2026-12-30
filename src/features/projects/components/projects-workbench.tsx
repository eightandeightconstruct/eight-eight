'use client';

import { useState, useSyncExternalStore, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  ClipboardList,
  FileText,
  FolderKanban,
  Loader2,
  MapPin,
  PauseCircle,
  PlayCircle,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { createProjectAction } from '@/features/projects/actions';
import { formatNigeriaDate, getNigeriaTodayIso } from '@/lib/datetime';
import { cn } from '@/lib/utils';
import {
  PROJECT_STATUSES,
  PROJECT_STATUS_LABELS,
  type ProjectStatus,
  type ProjectSummaryView,
} from '@/types/projects';
import type { UserRole } from '@/types/roles';
import type { DepartmentRow } from '@/types/staff';

interface StaffOption {
  id: string;
  full_name: string;
  role_code: UserRole;
}

const noopSubscribe = () => () => {};

function useTodayIso(): string {
  return useSyncExternalStore(
    noopSubscribe,
    () => getNigeriaTodayIso(),
    () => ''
  );
}

function statusBadgeClass(status: ProjectStatus): string {
  switch (status) {
    case 'planning':
      return 'border-slate-300 bg-slate-100 text-slate-700';
    case 'active':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'on_hold':
      return 'border-amber-300 bg-amber-50 text-amber-800';
    case 'completed':
      return 'border-brand-navy/30 bg-brand-navy/10 text-brand-navy';
  }
}

function formatNgn(amount: number | string): string {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return 'NGN 0';
  return `NGN ${num.toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;
}

type FilterKey = 'all' | ProjectStatus;

export function ProjectsWorkbench({
  viewerRole,
  projects,
  staffOptions,
  departments,
  setupRequired,
}: {
  viewerRole: UserRole;
  projects: ProjectSummaryView[];
  staffOptions: StaffOption[];
  departments: DepartmentRow[];
  setupRequired: boolean;
}) {
  const router = useRouter();
  const todayIso = useTodayIso();
  const canManage = viewerRole === 'CEO' || viewerRole === 'ADMIN';

  const [filter, setFilter] = useState<FilterKey>('all');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const [name, setName] = useState('');
  const [clientName, setClientName] = useState('');
  const [siteLocation, setSiteLocation] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('planning');
  const [departmentId, setDepartmentId] = useState('');
  const [managerId, setManagerId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [targetEndDate, setTargetEndDate] = useState('');
  const [budgetNgn, setBudgetNgn] = useState('0');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const activeCount = projects.filter((p) => p.status === 'active').length;
  const planningCount = projects.filter((p) => p.status === 'planning').length;
  const onHoldCount = projects.filter((p) => p.status === 'on_hold').length;
  const completedCount = projects.filter((p) => p.status === 'completed').length;

  const filtered = projects.filter((p) => {
    if (filter !== 'all' && p.status !== filter) return false;
    if (search.trim().length > 0) {
      const q = search.trim().toLowerCase();
      const match =
        p.project_code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.site_location.toLowerCase().includes(q) ||
        (p.client_name?.toLowerCase().includes(q) ?? false) ||
        (p.managerName?.toLowerCase().includes(q) ?? false);
      if (!match) return false;
    }
    return true;
  });

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const effectiveStart = startDate || todayIso;
    if (!effectiveStart) {
      toast.error('Select a project start date.');
      return;
    }

    setSaving(true);
    const result = await createProjectAction({
      name,
      clientName,
      siteLocation,
      status,
      departmentId,
      managerId,
      startDate: effectiveStart,
      targetEndDate,
      budgetNgn: Number(budgetNgn || '0'),
      description,
    });
    setSaving(false);

    if (!result.ok || !result.data) {
      toast.error(result.error ?? 'Could not create project.');
      if (result.data?.id) {
        router.push(`/portal/projects/${result.data.id}`);
      }
      return;
    }

    toast.success('Project created.');
    router.push(`/portal/projects/${result.data.id}`);
  }

  if (setupRequired) {
    return (
      <Card className="border-amber-300 bg-amber-50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-amber-900">
            <AlertTriangle className="size-5" aria-hidden="true" />
            Phase 09 Database Migration Required
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-amber-900">
          Run{' '}
          <code className="rounded bg-amber-100 px-1.5 py-0.5 text-xs">
            supabase/migrations/20261229000009_phase09_projects.sql
          </code>{' '}
          in your Supabase SQL Editor, then refresh this page.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <KpiCard
          label="Active Projects"
          value={activeCount}
          note="Live site execution"
          icon={PlayCircle}
          tone="navy"
          badge="Live"
        />
        <KpiCard
          label="Planning"
          value={planningCount}
          note="Scoped & scheduled"
          icon={FolderKanban}
          badge="Live"
        />
        <KpiCard
          label="On Hold"
          value={onHoldCount}
          note="Paused or awaiting scope"
          icon={PauseCircle}
          tone={onHoldCount > 0 ? 'gold' : 'default'}
          badge="Live"
        />
        <KpiCard
          label="Completed"
          value={completedCount}
          note="Delivered workspaces"
          icon={Building2}
          badge="Live"
        />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {(['all', ...PROJECT_STATUSES] as FilterKey[]).map((key) => (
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
              {key === 'all' ? 'All' : PROJECT_STATUS_LABELS[key]}
            </button>
          ))}
        </div>

        {canManage ? (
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
                New Project
              </>
            )}
          </button>
        ) : null}
      </div>

      {canManage && createOpen ? (
        <Card className="border-brand-navy/25">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">New Project Workspace</CardTitle>
            <p className="text-xs text-muted-foreground">
              Group assignments (P07), daily site reports (P08), and team members under a
              single project. Dates use Nigeria time (WAT).
            </p>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="prj-name" className="text-xs font-medium text-muted-foreground">
                    Project Name *
                  </label>
                  <input
                    id="prj-name"
                    type="text"
                    required
                    minLength={3}
                    maxLength={160}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Lekki Phase 2 Commercial Block"
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="prj-status" className="text-xs font-medium text-muted-foreground">
                    Status
                  </label>
                  <select
                    id="prj-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  >
                    {PROJECT_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {PROJECT_STATUS_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="prj-location" className="text-xs font-medium text-muted-foreground">
                    Site Location *
                  </label>
                  <input
                    id="prj-location"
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
                  <label htmlFor="prj-client" className="text-xs font-medium text-muted-foreground">
                    Client (optional)
                  </label>
                  <input
                    id="prj-client"
                    type="text"
                    maxLength={160}
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Client or organization"
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="prj-budget" className="text-xs font-medium text-muted-foreground">
                    Budget (NGN)
                  </label>
                  <input
                    id="prj-budget"
                    type="number"
                    min={0}
                    step="0.01"
                    value={budgetNgn}
                    onChange={(e) => setBudgetNgn(e.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="prj-start" className="text-xs font-medium text-muted-foreground">
                    Start Date (WAT) *
                  </label>
                  <input
                    id="prj-start"
                    type="date"
                    required
                    value={startDate || todayIso}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="prj-end" className="text-xs font-medium text-muted-foreground">
                    Target End Date (optional)
                  </label>
                  <input
                    id="prj-end"
                    type="date"
                    value={targetEndDate}
                    onChange={(e) => setTargetEndDate(e.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="prj-dept" className="text-xs font-medium text-muted-foreground">
                    Department (optional)
                  </label>
                  <select
                    id="prj-dept"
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

                <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
                  <label htmlFor="prj-manager" className="text-xs font-medium text-muted-foreground">
                    Project Lead / Supervisor (optional)
                  </label>
                  <select
                    id="prj-manager"
                    value={managerId}
                    onChange={(e) => setManagerId(e.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                  >
                    <option value="">None assigned yet</option>
                    {staffOptions.map((person) => (
                      <option key={person.id} value={person.id}>
                        {person.full_name} ({person.role_code.replace('_', ' ')})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="prj-desc" className="text-xs font-medium text-muted-foreground">
                  Scope &amp; Notes (optional)
                </label>
                <textarea
                  id="prj-desc"
                  rows={3}
                  maxLength={4000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Key deliverables, milestones, or site constraints..."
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
                  {saving ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
                  Create Project
                </button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <div className="rounded-lg border border-border bg-white p-4">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search project code, name, client, site..."
            className="h-10 w-full rounded-md border border-input bg-white pr-3 pl-9 text-sm text-brand-navy"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="size-5" aria-hidden="true" />}
          title="No projects match this filter"
          description={
            canManage
              ? 'Click New Project to create a workspace and link assignments or daily site reports.'
              : 'Projects where you are assigned as lead or team member will appear here.'
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((p) => (
            <Link
              key={p.id}
              href={`/portal/projects/${p.id}`}
              className="block rounded-lg border border-border bg-white p-4 transition-colors hover:border-brand-navy/40 hover:bg-secondary/20"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] font-semibold text-muted-foreground">
                      {p.project_code}
                    </span>
                    <p className="font-semibold text-brand-navy">{p.name}</p>
                    <Badge variant="outline" className={cn('text-[11px] font-semibold', statusBadgeClass(p.status))}>
                      {PROJECT_STATUS_LABELS[p.status]}
                    </Badge>
                    <Badge variant="outline" className="inline-flex items-center gap-1 text-[10px]">
                      <Users className="size-3" aria-hidden="true" />
                      {p.memberCount} team
                    </Badge>
                    <Badge variant="outline" className="inline-flex items-center gap-1 text-[10px]">
                      <ClipboardList className="size-3" aria-hidden="true" />
                      {p.assignmentCount} task{p.assignmentCount === 1 ? '' : 's'}
                    </Badge>
                    <Badge variant="outline" className="inline-flex items-center gap-1 text-[10px]">
                      <FileText className="size-3" aria-hidden="true" />
                      {p.reportCount} report{p.reportCount === 1 ? '' : 's'}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="size-3.5 text-brand-gold" aria-hidden="true" />
                      {p.site_location}
                    </span>
                    <span>
                      Started {formatNigeriaDate(p.start_date)}
                      {p.target_end_date ? ` -> Target ${formatNigeriaDate(p.target_end_date)}` : ''}
                    </span>
                    {p.client_name ? <span>Client: {p.client_name}</span> : null}
                    {p.managerName ? <span>Lead: {p.managerName}</span> : null}
                    {p.departmentName ? <span>{p.departmentName}</span> : null}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-3 text-right">
                  <div>
                    <p className="text-xs font-semibold text-brand-navy">{formatNgn(p.budget_ngn)}</p>
                    <p className="text-[10px] text-muted-foreground">Budget</p>
                  </div>
                  <ArrowRight className="size-4 text-muted-foreground" aria-hidden="true" />
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}