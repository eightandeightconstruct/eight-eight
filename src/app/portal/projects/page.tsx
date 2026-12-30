import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PortalShell } from '@/components/dashboard/portal-shell';
import { LoadingState } from '@/components/shared/loading-state';
import { PageHeader } from '@/components/shared/page-header';
import { ProjectsWorkbench } from '@/features/projects/components/projects-workbench';
import { requireRoleForPage } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import type { ProjectRow, ProjectSummaryView } from '@/types/projects';
import type { DepartmentRow, StaffProfileRow } from '@/types/staff';

export const metadata: Metadata = {
  title: 'Projects',
};

export const instant = false;

function isMissingTableError(code?: string): boolean {
  return code === '42P01' || code === 'PGRST205';
}

async function ProjectsContent() {
  const { profile, permissions } = await requireRoleForPage([
    'CEO',
    'ADMIN',
    'SITE_SUPERVISOR',
  ]);
  const supabase = await createClient();

  const [projectsRes, membersRes, assignmentsRes, reportsRes, profilesRes, deptsRes] =
    await Promise.all([
      supabase
        .from('projects')
        .select('*')
        .order('start_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(150),
      supabase.from('project_members').select('project_id').limit(2000),
      supabase
        .from('work_assignments')
        .select('project_id')
        .not('project_id', 'is', null)
        .limit(2000),
      supabase
        .from('site_reports')
        .select('project_id')
        .not('project_id', 'is', null)
        .limit(3000),
      supabase
        .from('profiles')
        .select('id, full_name, role_code, account_status'),
      supabase.from('departments').select('*').order('name', { ascending: true }),
    ]);

  const setupRequired = isMissingTableError(projectsRes.error?.code);

  const people = (profilesRes.data ?? []) as Pick<
    StaffProfileRow,
    'id' | 'full_name' | 'role_code' | 'account_status'
  >[];
  const deptRows = (deptsRes.data ?? []) as DepartmentRow[];

  const names = new Map<string, string>();
  for (const p of people) names.set(p.id, p.full_name);

  const deptNames = new Map<string, string>();
  for (const d of deptRows) deptNames.set(d.id, d.name);

  const memberCounts = new Map<string, number>();
  if (!isMissingTableError(membersRes.error?.code)) {
    for (const row of (membersRes.data ?? []) as { project_id: string }[]) {
      memberCounts.set(row.project_id, (memberCounts.get(row.project_id) ?? 0) + 1);
    }
  }

  const assignmentCounts = new Map<string, number>();
  if (!isMissingTableError(assignmentsRes.error?.code)) {
    for (const row of (assignmentsRes.data ?? []) as { project_id: string }[]) {
      assignmentCounts.set(row.project_id, (assignmentCounts.get(row.project_id) ?? 0) + 1);
    }
  }

  const reportCounts = new Map<string, number>();
  if (!isMissingTableError(reportsRes.error?.code)) {
    for (const row of (reportsRes.data ?? []) as { project_id: string }[]) {
      reportCounts.set(row.project_id, (reportCounts.get(row.project_id) ?? 0) + 1);
    }
  }

  const views: ProjectSummaryView[] = ((projectsRes.data ?? []) as ProjectRow[]).map((row) => ({
    ...row,
    managerName: row.manager_id ? (names.get(row.manager_id) ?? null) : null,
    departmentName: row.department_id ? (deptNames.get(row.department_id) ?? null) : null,
    memberCount: memberCounts.get(row.id) ?? 0,
    assignmentCount: assignmentCounts.get(row.id) ?? 0,
    reportCount: reportCounts.get(row.id) ?? 0,
  }));

  const staffOptions = people
    .filter((p) => p.account_status === 'active')
    .map((p) => ({
      id: p.id,
      full_name: p.full_name,
      role_code: p.role_code,
    }));

  return (
    <PortalShell
      fullName={profile.full_name}
      role={profile.role_code}
      permissions={permissions}
    >
      <div className="space-y-6">
        <PageHeader
          title="Projects & Portfolio"
          description="Track active site workspaces, budgets, team rosters, and rolled-up assignments and daily site reports."
        />
        <ProjectsWorkbench
          viewerRole={profile.role_code}
          projects={views}
          staffOptions={staffOptions}
          departments={deptRows}
          setupRequired={setupRequired}
        />
      </div>
    </PortalShell>
  );
}

export default function ProjectsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <LoadingState rows={5} />
        </div>
      }
    >
      <ProjectsContent />
    </Suspense>
  );
}