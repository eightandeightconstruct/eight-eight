import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PortalShell } from '@/components/dashboard/portal-shell';
import { LoadingState } from '@/components/shared/loading-state';
import { PageHeader } from '@/components/shared/page-header';
import { AssignmentsWorkbench } from '@/features/assignments/components/assignments-workbench';
import { requireRoleForPage } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import type {
  AssignmentSummaryView,
  AssignmentTargetRow,
  WorkAssignmentRow,
} from '@/types/assignments';
import type { DepartmentRow, StaffProfileRow } from '@/types/staff';

export const metadata: Metadata = {
  title: 'Assignments & Targets',
};

export const instant = false;

function isMissingTableError(code?: string): boolean {
  return code === '42P01' || code === 'PGRST205';
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface ProjectOption {
  id: string;
  project_code: string;
  name: string;
  site_location: string;
  status: string;
}

async function AssignmentsContent({
  searchParams,
}: {
  searchParams: Promise<{ projectId?: string; new?: string }>;
}) {
  const [{ profile, permissions }, query] = await Promise.all([
    requireRoleForPage(['CEO', 'ADMIN', 'SITE_SUPERVISOR']),
    searchParams,
  ]);
  const supabase = await createClient();

  const [
    assignmentsRes,
    targetsRes,
    evidenceRes,
    reportsRes,
    profilesRes,
    deptsRes,
    projectsRes,
  ] = await Promise.all([
    supabase
      .from('work_assignments')
      .select('*')
      .order('target_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(150),
    supabase
      .from('assignment_targets')
      .select('id, assignment_id, is_completed')
      .limit(1000),
    supabase
      .from('assignment_evidence')
      .select('id, assignment_id')
      .limit(2000),
    supabase
      .from('site_reports')
      .select('id, assignment_id')
      .not('assignment_id', 'is', null)
      .limit(3000),
    supabase
      .from('profiles')
      .select('id, full_name, role_code, account_status, department_id'),
    supabase.from('departments').select('*').order('name', { ascending: true }),
    supabase
      .from('projects')
      .select('id, project_code, name, site_location, status')
      .order('created_at', { ascending: false })
      .limit(150),
  ]);

  const setupRequired =
    isMissingTableError(assignmentsRes.error?.code) ||
    isMissingTableError(targetsRes.error?.code);

  const people = (profilesRes.data ?? []) as Pick<
    StaffProfileRow,
    'id' | 'full_name' | 'role_code' | 'account_status' | 'department_id'
  >[];
  const deptRows = (deptsRes.data ?? []) as DepartmentRow[];

  const names = new Map<string, string>();
  for (const p of people) {
    names.set(p.id, p.full_name);
  }
  names.set(profile.id, profile.full_name);

  const deptNames = new Map<string, string>();
  for (const d of deptRows) {
    deptNames.set(d.id, d.name);
  }

  const targetCounts = new Map<string, { total: number; done: number }>();
  for (const t of (targetsRes.data ?? []) as Pick<
    AssignmentTargetRow,
    'id' | 'assignment_id' | 'is_completed'
  >[]) {
    const prev = targetCounts.get(t.assignment_id) ?? { total: 0, done: 0 };
    prev.total += 1;
    if (t.is_completed) prev.done += 1;
    targetCounts.set(t.assignment_id, prev);
  }

  const evidenceCounts = new Map<string, number>();
  if (!isMissingTableError(evidenceRes.error?.code)) {
    for (const ev of (evidenceRes.data ?? []) as { id: string; assignment_id: string }[]) {
      evidenceCounts.set(ev.assignment_id, (evidenceCounts.get(ev.assignment_id) ?? 0) + 1);
    }
  }

  const reportCounts = new Map<string, number>();
  if (!isMissingTableError(reportsRes.error?.code)) {
    for (const rep of (reportsRes.data ?? []) as {
      id: string;
      assignment_id: string | null;
    }[]) {
      if (rep.assignment_id) {
        reportCounts.set(
          rep.assignment_id,
          (reportCounts.get(rep.assignment_id) ?? 0) + 1
        );
      }
    }
  }

  const projectRows: ProjectOption[] = isMissingTableError(projectsRes.error?.code)
    ? []
    : ((projectsRes.data ?? []) as ProjectOption[]);

  const rawProjectId =
    typeof query.projectId === 'string' && UUID_REGEX.test(query.projectId)
      ? query.projectId
      : '';

  let allProjects = projectRows;
  if (
    rawProjectId &&
    !isMissingTableError(projectsRes.error?.code) &&
    !projectRows.some((p) => p.id === rawProjectId)
  ) {
    const { data: extraProject } = await supabase
      .from('projects')
      .select('id, project_code, name, site_location, status')
      .eq('id', rawProjectId)
      .maybeSingle();

    if (extraProject) {
      allProjects = [extraProject as ProjectOption, ...projectRows];
    }
  }

  const initialProjectId =
    rawProjectId && allProjects.some((p) => p.id === rawProjectId)
      ? rawProjectId
      : '';
  const initialCreateOpen =
    (profile.role_code === 'CEO' || profile.role_code === 'ADMIN') &&
    !setupRequired &&
    (query.new === '1' || query.new === 'true' || Boolean(initialProjectId));

  const projectMap = new Map<string, ProjectOption>();
  for (const p of allProjects) {
    projectMap.set(p.id, p);
  }

  const views: AssignmentSummaryView[] = (
    (assignmentsRes.data ?? []) as WorkAssignmentRow[]
  ).map((row) => {
    const counts = targetCounts.get(row.id) ?? { total: 0, done: 0 };
    const linkedProject = row.project_id ? projectMap.get(row.project_id) : undefined;
    return {
      ...row,
      assigneeName: names.get(row.assigned_to) ?? 'Assignee',
      assignerName: names.get(row.assigned_by) ?? 'Management',
      departmentName: row.department_id ? (deptNames.get(row.department_id) ?? null) : null,
      projectCode: linkedProject?.project_code ?? null,
      projectName: linkedProject?.name ?? null,
      totalTargets: counts.total,
      completedTargets: counts.done,
      evidenceCount: evidenceCounts.get(row.id) ?? 0,
      reportCount: reportCounts.get(row.id) ?? 0,
    };
  });

  const assignees = people
    .filter((p) => {
      if (p.account_status !== 'active') return false;
      if (profile.role_code === 'CEO') {
        return p.role_code === 'SITE_SUPERVISOR' || p.role_code === 'ADMIN';
      }
      return p.role_code === 'SITE_SUPERVISOR';
    })
    .map((p) => ({
      id: p.id,
      full_name: p.full_name,
      role_code: p.role_code,
      department_id: p.department_id ?? null,
    }));

  return (
    <PortalShell
      fullName={profile.full_name}
      role={profile.role_code}
      permissions={permissions}
    >
      <div className="space-y-6">
        <PageHeader
          title="Assignments & Daily Targets"
          description={
            profile.role_code === 'CEO'
              ? 'Delegate daily targets to Site Supervisors or Admin, track Admin verification, and issue final approval.'
              : profile.role_code === 'ADMIN'
                ? 'Verify submitted supervisor work and forward to CEO, or complete tasks delegated directly to you.'
                : 'View your assigned daily targets, upload site photo or video proof, and submit completed work for verification.'
          }
        />
        <AssignmentsWorkbench
          key={`${initialCreateOpen ? 'open' : 'closed'}-${initialProjectId}`}
          viewerId={profile.id}
          viewerRole={profile.role_code}
          assignments={views}
          assignees={assignees}
          departments={deptRows}
          projects={allProjects}
          setupRequired={setupRequired}
          initialCreateOpen={initialCreateOpen}
          initialProjectId={initialProjectId}
        />
      </div>
    </PortalShell>
  );
}

export default function AssignmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ projectId?: string; new?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <LoadingState rows={5} />
        </div>
      }
    >
      <AssignmentsContent searchParams={searchParams} />
    </Suspense>
  );
}