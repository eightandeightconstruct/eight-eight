import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PortalShell } from '@/components/dashboard/portal-shell';
import { LoadingState } from '@/components/shared/loading-state';
import { ProjectDetailClient } from '@/features/projects/components/project-detail-client';
import { FINANCE_SUMMARY_KEYS, hasAnyKey } from '@/lib/finance-utils';
import { requireRoleForPage } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import type { ProjectFinanceSummary } from '@/types/finance';
import type { ProjectMemberRow, ProjectMemberView, ProjectRow } from '@/types/projects';
import type { DepartmentRow, StaffProfileRow } from '@/types/staff';

export const metadata: Metadata = {
  title: 'Project Details',
};

export const instant = false;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function ProjectDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) notFound();

  const { profile, permissions } = await requireRoleForPage([
    'CEO',
    'ADMIN',
    'SITE_SUPERVISOR',
  ]);
  const supabase = await createClient();

  const [projectRes, membersRes, assignmentsRes, reportsRes, profilesRes, deptsRes] =
    await Promise.all([
      supabase.from('projects').select('*').eq('id', id).maybeSingle(),
      supabase
        .from('project_members')
        .select('*')
        .eq('project_id', id)
        .order('created_at', { ascending: true }),
      supabase
        .from('work_assignments')
        .select('id, title, status, target_date, assigned_to')
        .eq('project_id', id)
        .order('target_date', { ascending: false })
        .limit(50),
      supabase
        .from('site_reports')
        .select('id, report_code, title, status, report_date, submitted_by')
        .eq('project_id', id)
        .order('report_date', { ascending: false })
        .limit(50),
      supabase
        .from('profiles')
        .select('id, full_name, role_code, account_status'),
      supabase.from('departments').select('*').order('name', { ascending: true }),
    ]);

  if (!projectRes.data) notFound();

  const project = projectRes.data as ProjectRow;
  const people = (profilesRes.data ?? []) as Pick<
    StaffProfileRow,
    'id' | 'full_name' | 'role_code' | 'account_status'
  >[];
  const deptRows = (deptsRes.data ?? []) as DepartmentRow[];

  const profileMap = new Map(people.map((p) => [p.id, p]));

  const members: ProjectMemberView[] = ((membersRes.data ?? []) as ProjectMemberRow[]).map((m) => {
    const p = profileMap.get(m.profile_id);
    return {
      ...m,
      fullName: p?.full_name ?? 'Staff Member',
      roleCode: p?.role_code ?? 'SITE_SUPERVISOR',
    };
  });

  const assignments = ((assignmentsRes.data ?? []) as {
    id: string;
    title: string;
    status: string;
    target_date: string;
    assigned_to: string;
  }[]).map((a) => ({
    id: a.id,
    title: a.title,
    status: a.status,
    target_date: a.target_date,
    assigneeName: profileMap.get(a.assigned_to)?.full_name ?? 'Assignee',
  }));

  const reports = ((reportsRes.data ?? []) as {
    id: string;
    report_code: string;
    title: string;
    status: string;
    report_date: string;
    submitted_by: string;
  }[]).map((r) => ({
    id: r.id,
    report_code: r.report_code,
    title: r.title,
    status: r.status,
    report_date: r.report_date,
    supervisorName: profileMap.get(r.submitted_by)?.full_name ?? 'Supervisor',
  }));

  const staffOptions = people
    .filter((p) => p.account_status === 'active')
    .map((p) => ({
      id: p.id,
      full_name: p.full_name,
      role_code: p.role_code,
    }));

  const canViewFinanceSummary =
    profile.role_code === 'CEO' ||
    (profile.role_code === 'ADMIN' && hasAnyKey(permissions, FINANCE_SUMMARY_KEYS));

  let financeSummary: ProjectFinanceSummary | null = null;
  if (canViewFinanceSummary) {
    const { data: finRows } = await supabase.rpc('get_project_finance_summary', {
      p_project_id: id,
    });
    const row = Array.isArray(finRows) ? finRows[0] : finRows;
    if (row && typeof row === 'object') {
      const r = row as Record<string, unknown>;
      financeSummary = {
        budget_ngn: Number(r.budget_ngn ?? project.budget_ngn ?? 0),
        total_income_ngn: Number(r.total_income_ngn ?? 0),
        total_paid_expense_ngn: Number(r.total_paid_expense_ngn ?? 0),
        total_committed_expense_ngn: Number(r.total_committed_expense_ngn ?? 0),
        pending_requests_count: Number(r.pending_requests_count ?? 0),
        pending_requests_ngn: Number(r.pending_requests_ngn ?? 0),
        remaining_budget_ngn: Number(r.remaining_budget_ngn ?? 0),
      };
    }
  }

  const canRequestExpense =
    profile.role_code === 'CEO' ||
    profile.role_code === 'SITE_SUPERVISOR' ||
    Boolean(
      permissions['finance.record_expenses'] ||
        permissions['finance.prepare_transaction']
    );

  return (
    <PortalShell
      fullName={profile.full_name}
      role={profile.role_code}
      permissions={permissions}
    >
      <ProjectDetailClient
        viewerRole={profile.role_code}
        project={project}
        members={members}
        staffOptions={staffOptions}
        departments={deptRows}
        assignments={assignments}
        reports={reports}
        financeSummary={financeSummary}
        canRequestExpense={canRequestExpense}
      />
    </PortalShell>
  );
}

export default function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <LoadingState rows={5} />
        </div>
      }
    >
      <ProjectDetailContent params={params} />
    </Suspense>
  );
}