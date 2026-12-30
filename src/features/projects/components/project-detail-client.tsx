'use client';

import type { ProjectFinanceSummary } from '@/types/finance';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ClipboardList,
  FileText,
  Loader2,
  MapPin,
  Plus,
  Trash2,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  addProjectMemberAction,
  deleteProjectAction,
  removeProjectMemberAction,
  updateProjectAction,
} from '@/features/projects/actions';
import { formatNigeriaDate } from '@/lib/datetime';
import { cn } from '@/lib/utils';
import {
  PROJECT_STATUSES,
  PROJECT_STATUS_LABELS,
  type ProjectMemberView,
  type ProjectRow,
  type ProjectStatus,
} from '@/types/projects';
import type { UserRole } from '@/types/roles';
import type { DepartmentRow } from '@/types/staff';

interface StaffOption {
  id: string;
  full_name: string;
  role_code: UserRole;
}

interface LinkedAssignmentItem {
  id: string;
  title: string;
  status: string;
  target_date: string;
  assigneeName: string;
}

interface LinkedReportItem {
  id: string;
  report_code: string;
  title: string;
  status: string;
  report_date: string;
  supervisorName: string;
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

export function ProjectDetailClient({
  viewerRole,
  project,
  members,
  staffOptions,
  departments,
  assignments,
  reports,
  financeSummary = null,
  canRequestExpense = false,
}: {
  viewerRole: UserRole;
  project: ProjectRow;
  members: ProjectMemberView[];
  staffOptions: StaffOption[];
  departments: DepartmentRow[];
  assignments: LinkedAssignmentItem[];
  reports: LinkedReportItem[];
  financeSummary?: ProjectFinanceSummary | null;
  canRequestExpense?: boolean;
}) {
  const router = useRouter();
  const canManage = viewerRole === 'CEO' || viewerRole === 'ADMIN';
  const isCeo = viewerRole === 'CEO';

  const [name, setName] = useState(project.name);
  const [clientName, setClientName] = useState(project.client_name ?? '');
  const [siteLocation, setSiteLocation] = useState(project.site_location);
  const [status, setStatus] = useState<ProjectStatus>(project.status);
  const [departmentId, setDepartmentId] = useState(project.department_id ?? '');
  const [managerId, setManagerId] = useState(project.manager_id ?? '');
  const [startDate, setStartDate] = useState(project.start_date);
  const [targetEndDate, setTargetEndDate] = useState(project.target_end_date ?? '');
  const [budgetNgn, setBudgetNgn] = useState(String(project.budget_ngn ?? 0));
  const [description, setDescription] = useState(project.description ?? '');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const defaultMemberRole = (roleCode?: UserRole) =>
    roleCode === 'ADMIN'
      ? 'Admin'
      : roleCode === 'CEO'
        ? 'Executive Sponsor'
        : 'Site Supervisor';

  const [memberProfileId, setMemberProfileId] = useState(staffOptions[0]?.id ?? '');
  const [memberRole, setMemberRole] = useState(() =>
    defaultMemberRole(staffOptions[0]?.role_code)
  );
  const [addingMember, setAddingMember] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  async function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    const res = await updateProjectAction({
      projectId: project.id,
      name,
      clientName,
      siteLocation,
      status,
      departmentId,
      managerId,
      startDate,
      targetEndDate,
      budgetNgn: Number(budgetNgn || '0'),
      description,
    });
    setSaving(false);

    if (!res.ok) {
      toast.error(res.error ?? 'Could not update project.');
      return;
    }
    toast.success('Project updated.');
    router.refresh();
  }

  async function handleDelete() {
    if (!window.confirm(`Delete project "${project.name}"? Linked tasks and reports will remain.`)) {
      return;
    }
    setDeleting(true);
    const res = await deleteProjectAction({ projectId: project.id });
    setDeleting(false);

    if (!res.ok) {
      toast.error(res.error ?? 'Could not delete project.');
      return;
    }
    toast.success('Project deleted.');
    router.push('/portal/projects');
  }

  async function handleAddMember(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!memberProfileId) return;
    setAddingMember(true);
    const res = await addProjectMemberAction({
      projectId: project.id,
      profileId: memberProfileId,
      memberRole,
    });
    setAddingMember(false);

    if (!res.ok) {
      toast.error(res.error ?? 'Could not add team member.');
      return;
    }
    toast.success('Team member added.');
    router.refresh();
  }

  async function handleRemoveMember(profileId: string) {
    setRemovingId(profileId);
    const res = await removeProjectMemberAction({
      projectId: project.id,
      profileId,
    });
    setRemovingId(null);

    if (!res.ok) {
      toast.error(res.error ?? 'Could not remove team member.');
      return;
    }
    toast.success('Team member removed.');
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/portal/projects"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-brand-navy"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to Projects
        </Link>

        <div className="flex flex-wrap gap-2">
          {viewerRole === 'SITE_SUPERVISOR' ? (
            <Link
              href={`/portal/field-reports?new=1&projectId=${project.id}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-navy px-3 text-xs font-semibold text-white hover:bg-brand-navy-light"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              New Site Report
            </Link>
          ) : (
            <Link
              href={`/portal/assignments?projectId=${project.id}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-navy px-3 text-xs font-semibold text-white hover:bg-brand-navy-light"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Assignments
            </Link>
          )}
        </div>
      </div>

      <Card>
        <CardContent className="space-y-2 p-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-secondary px-2 py-0.5 font-mono text-xs font-semibold text-brand-navy">
              {project.project_code}
            </span>
            <h1 className="text-xl font-bold text-brand-navy">{project.name}</h1>
            <Badge variant="outline" className={cn('text-xs font-semibold', statusBadgeClass(project.status))}>
              {PROJECT_STATUS_LABELS[project.status]}
            </Badge>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3.5 text-brand-gold" aria-hidden="true" />
              {project.site_location}
            </span>
            <span>
              Started {formatNigeriaDate(project.start_date)}
              {project.target_end_date ? ` -> Target ${formatNigeriaDate(project.target_end_date)}` : ''}
            </span>
            <span>Budget: {formatNgn(project.budget_ngn)}</span>
            {project.client_name ? <span>Client: {project.client_name}</span> : null}
            {canRequestExpense && !financeSummary ? (
              <Link
                href={`/portal/expenses?projectId=${project.id}&new=1`}
                className="font-semibold text-brand-navy hover:underline"
              >
                + Request Expense
              </Link>
            ) : null}
          </div>
          {project.description ? (
            <p className="pt-2 text-sm text-brand-charcoal">{project.description}</p>
          ) : null}
        </CardContent>
      </Card>

      {financeSummary ? (
        <Card className="border-border">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Wallet className="size-4 text-brand-gold" aria-hidden="true" />
              Project Budget &amp; Live Spend
            </CardTitle>
            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
              {canRequestExpense ? (
                <Link
                  href={`/portal/expenses?projectId=${project.id}&new=1`}
                  className="text-brand-navy hover:underline"
                >
                  + Request Expense
                </Link>
              ) : null}
              <Link
                href={`/portal/finance?projectId=${project.id}`}
                className="text-brand-navy hover:underline"
              >
                Open in Finance
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {(() => {
              const balanceDue =
                financeSummary.budget_ngn - financeSummary.total_income_ngn;
              const projectNetCash =
                financeSummary.total_income_ngn -
                financeSummary.total_paid_expense_ngn;

              return (
                <>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <div className="rounded-md bg-secondary/40 p-3">
                      <p className="text-[11px] text-muted-foreground">Contract / Budget</p>
                      <p className="text-sm font-bold text-brand-navy">
                        {formatNgn(financeSummary.budget_ngn)}
                      </p>
                    </div>
                    <div className="rounded-md bg-secondary/40 p-3">
                      <p className="text-[11px] text-muted-foreground">Income Received</p>
                      <p className="text-sm font-bold text-emerald-700">
                        {formatNgn(financeSummary.total_income_ngn)}
                      </p>
                    </div>
                    <div className="rounded-md bg-secondary/40 p-3">
                      <p className="text-[11px] text-muted-foreground">
                        {balanceDue < 0 ? 'Balance (Overpaid)' : 'Balance Due (Client)'}
                      </p>
                      <p
                        className={cn(
                          'text-sm font-bold',
                          balanceDue <= 0 ? 'text-emerald-700' : 'text-amber-700'
                        )}
                      >
                        {balanceDue < 0 ? '-' : ''}
                        {formatNgn(Math.abs(balanceDue))}
                      </p>
                    </div>
                    <div className="rounded-md bg-secondary/40 p-3">
                      <p className="text-[11px] text-muted-foreground">Paid Outflow</p>
                      <p className="text-sm font-bold text-brand-navy">
                        {formatNgn(financeSummary.total_paid_expense_ngn)}
                      </p>
                    </div>
                    <div className="rounded-md bg-secondary/40 p-3">
                      <p className="text-[11px] text-muted-foreground">Committed (Unpaid)</p>
                      <p className="text-sm font-bold text-sky-800">
                        {formatNgn(financeSummary.total_committed_expense_ngn)}
                      </p>
                    </div>
                    <div className="rounded-md bg-secondary/40 p-3">
                      <p className="text-[11px] text-muted-foreground">Project Net Cash</p>
                      <p
                        className={cn(
                          'text-sm font-bold',
                          projectNetCash < 0 ? 'text-red-700' : 'text-emerald-700'
                        )}
                      >
                        {projectNetCash < 0 ? '-' : ''}
                        {formatNgn(Math.abs(projectNetCash))}
                      </p>
                    </div>
                  </div>
                  <p className="mt-2.5 text-[11px] text-muted-foreground">
                    Cost budget left (Budget &minus; Paid &minus; Committed):{' '}
                    <span className="font-semibold text-brand-navy">
                      {financeSummary.remaining_budget_ngn < 0 ? '-' : ''}
                      {formatNgn(Math.abs(financeSummary.remaining_budget_ngn))}
                    </span>
                  </p>
                </>
              );
            })()}
            {financeSummary.pending_requests_count > 0 ? (
              <p className="mt-2.5 text-xs text-amber-800">
                {financeSummary.pending_requests_count} pending expense request
                {financeSummary.pending_requests_count === 1 ? '' : 's'} totaling{' '}
                {formatNgn(financeSummary.pending_requests_ngn)} awaiting review.
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center justify-between text-base">
                <span className="flex items-center gap-2">
                  <ClipboardList className="size-4 text-brand-gold" aria-hidden="true" />
                  Linked Assignments ({assignments.length})
                </span>
                <Link href="/portal/assignments" className="text-xs font-semibold text-brand-navy hover:underline">
                  View all
                </Link>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {assignments.length === 0 ? (
                <p className="text-xs text-muted-foreground">No assignments linked to this project yet.</p>
              ) : (
                <div className="divide-y divide-border">
                  {assignments.map((a) => (
                    <Link
                      key={a.id}
                      href={`/portal/assignments/${a.id}`}
                      className="flex items-center justify-between gap-3 py-2.5 text-xs hover:bg-secondary/30"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-brand-navy">{a.title}</p>
                        <p className="text-muted-foreground">
                          {a.assigneeName} · {formatNigeriaDate(a.target_date)}
                        </p>
                      </div>
                      <Badge variant="outline" className="shrink-0 text-[10px]">
                        {a.status.replaceAll('_', ' ')}
                      </Badge>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center justify-between text-base">
                <span className="flex items-center gap-2">
                  <FileText className="size-4 text-brand-gold" aria-hidden="true" />
                  Linked Daily Site Reports ({reports.length})
                </span>
                <Link href="/portal/field-reports" className="text-xs font-semibold text-brand-navy hover:underline">
                  View all
                </Link>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {reports.length === 0 ? (
                <p className="text-xs text-muted-foreground">No site reports linked to this project yet.</p>
              ) : (
                <div className="divide-y divide-border">
                  {reports.map((r) => (
                    <Link
                      key={r.id}
                      href={`/portal/field-reports/${r.id}`}
                      className="flex items-center justify-between gap-3 py-2.5 text-xs hover:bg-secondary/30"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-brand-navy">
                          <span className="mr-1.5 font-mono text-[11px] text-muted-foreground">
                            {r.report_code}
                          </span>
                          {r.title}
                        </p>
                        <p className="text-muted-foreground">
                          {r.supervisorName} · {formatNigeriaDate(r.report_date)}
                        </p>
                      </div>
                      <Badge variant="outline" className="shrink-0 text-[10px]">
                        {r.status.replaceAll('_', ' ')}
                      </Badge>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {canManage ? (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Project Settings &amp; Scope</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5 sm:col-span-2">
                      <label className="text-xs font-medium text-muted-foreground">Name</label>
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-muted-foreground">Status</label>
                      <select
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
                      <label className="text-xs font-medium text-muted-foreground">Site Location</label>
                      <input
                        type="text"
                        required
                        value={siteLocation}
                        onChange={(e) => setSiteLocation(e.target.value)}
                        className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-muted-foreground">Client</label>
                      <input
                        type="text"
                        value={clientName}
                        onChange={(e) => setClientName(e.target.value)}
                        className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-muted-foreground">Budget (NGN)</label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={budgetNgn}
                        onChange={(e) => setBudgetNgn(e.target.value)}
                        className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-muted-foreground">Start Date</label>
                      <input
                        type="date"
                        required
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-muted-foreground">Target End Date</label>
                      <input
                        type="date"
                        value={targetEndDate}
                        onChange={(e) => setTargetEndDate(e.target.value)}
                        className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-muted-foreground">Department</label>
                      <select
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
                      <label className="text-xs font-medium text-muted-foreground">Project Lead</label>
                      <select
                        value={managerId}
                        onChange={(e) => setManagerId(e.target.value)}
                        className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy"
                      >
                        <option value="">None</option>
                        {staffOptions.map((person) => (
                          <option key={person.id} value={person.id}>
                            {person.full_name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground">Description</label>
                    <textarea
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full rounded-md border border-input bg-white p-3 text-sm text-brand-navy"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {isCeo ? (
                      <button
                        type="button"
                        disabled={deleting}
                        onClick={() => void handleDelete()}
                        className="inline-flex h-10 items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-4 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                        Delete Project
                      </button>
                    ) : (
                      <span />
                    )}
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex h-10 items-center gap-2 rounded-md bg-brand-navy px-5 text-sm font-semibold text-white hover:bg-brand-navy-light disabled:opacity-50"
                    >
                      {saving ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
                      Save Changes
                    </button>
                  </div>
                </form>
              </CardContent>
            </Card>
          ) : null}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="size-4 text-brand-gold" aria-hidden="true" />
                Assigned Team ({members.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {canManage && staffOptions.length > 0 ? (
                <form onSubmit={(e) => void handleAddMember(e)} className="space-y-2 rounded-lg border border-border bg-secondary/40 p-3">
                  <select
                    value={memberProfileId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setMemberProfileId(nextId);
                      const person = staffOptions.find((s) => s.id === nextId);
                      if (person) setMemberRole(defaultMemberRole(person.role_code));
                    }}
                    className="h-9 w-full rounded-md border border-input bg-white px-2.5 text-xs text-brand-navy"
                  >
                    {staffOptions.map((person) => (
                      <option key={person.id} value={person.id}>
                        {person.full_name} ({person.role_code.replace('_', ' ')})
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={memberRole}
                      onChange={(e) => setMemberRole(e.target.value)}
                      placeholder="Role (e.g. Site Supervisor)"
                      className="h-9 flex-1 rounded-md border border-input bg-white px-2.5 text-xs text-brand-navy"
                    />
                    <button
                      type="submit"
                      disabled={addingMember}
                      className="inline-flex h-9 items-center gap-1 rounded-md bg-brand-navy px-3 text-xs font-semibold text-white hover:bg-brand-navy-light disabled:opacity-50"
                    >
                      <UserPlus className="size-3.5" aria-hidden="true" />
                      Add
                    </button>
                  </div>
                </form>
              ) : null}

              {members.length === 0 ? (
                <p className="text-xs text-muted-foreground">No team members assigned yet.</p>
              ) : (
                <div className="divide-y divide-border">
                  {members.map((m) => (
                    <div key={m.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                      <div>
                        <p className="font-semibold text-brand-navy">{m.fullName}</p>
                        <p className="text-muted-foreground">
                          {m.member_role} · {m.roleCode.replace('_', ' ')}
                        </p>
                      </div>
                      {canManage ? (
                        <button
                          type="button"
                          disabled={removingId === m.profile_id}
                          onClick={() => void handleRemoveMember(m.profile_id)}
                          aria-label={`Remove ${m.fullName}`}
                          className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}