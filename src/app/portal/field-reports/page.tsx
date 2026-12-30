import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PortalShell } from '@/components/dashboard/portal-shell';
import { LoadingState } from '@/components/shared/loading-state';
import { PageHeader } from '@/components/shared/page-header';
import { SiteReportsWorkbench } from '@/features/site-reports/components/site-reports-workbench';
import { requireRoleForPage } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import type {
  SiteReportRow,
  SiteReportSummaryView,
} from '@/types/site-reports';
import type { DepartmentRow, StaffProfileRow } from '@/types/staff';

export const metadata: Metadata = {
  title: 'Site & Field Reports',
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

async function SiteReportsContent({
  searchParams,
}: {
  searchParams: Promise<{ new?: string; assignmentId?: string; projectId?: string }>;
}) {
  const [{ profile, permissions }, query] = await Promise.all([
    requireRoleForPage(['CEO', 'ADMIN', 'SITE_SUPERVISOR']),
    searchParams,
  ]);
  const supabase = await createClient();

  const [reportsRes, evidenceRes, profilesRes, deptsRes, assignmentsRes, projectsRes] =
    await Promise.all([
      supabase
        .from('site_reports')
        .select('*')
        .order('report_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(150),
      supabase
        .from('site_report_evidence')
        .select('id, report_id')
        .limit(3000),
      supabase.from('profiles').select('id, full_name, role_code, account_status'),
      supabase.from('departments').select('*').order('name', { ascending: true }),
      supabase
        .from('work_assignments')
        .select('id, title, site_location, project_id')
        .order('target_date', { ascending: false })
        .limit(100),
      supabase
        .from('projects')
        .select('id, project_code, name, site_location, status')
        .order('created_at', { ascending: false })
        .limit(150),
    ]);

  const setupRequired = isMissingTableError(reportsRes.error?.code);

  const people = (profilesRes.data ?? []) as Pick<
    StaffProfileRow,
    'id' | 'full_name' | 'role_code' | 'account_status'
  >[];
  const names = new Map<string, string>();
  for (const p of people) {
    names.set(p.id, p.full_name);
  }
  names.set(profile.id, profile.full_name);

  const deptRows = (deptsRes.data ?? []) as DepartmentRow[];
  const deptNames = new Map<string, string>();
  for (const d of deptRows) {
    deptNames.set(d.id, d.name);
  }

  const assignmentRows = (assignmentsRes.data ?? []) as {
    id: string;
    title: string;
    site_location: string;
    project_id?: string | null;
  }[];

  const rawAssignmentId =
    typeof query.assignmentId === 'string' && UUID_REGEX.test(query.assignmentId)
      ? query.assignmentId
      : '';

  let allAssignments = assignmentRows;
  if (rawAssignmentId && !assignmentRows.some((a) => a.id === rawAssignmentId)) {
    const { data: extraAssignment } = await supabase
      .from('work_assignments')
      .select('id, title, site_location, project_id')
      .eq('id', rawAssignmentId)
      .maybeSingle();

    if (extraAssignment) {
      allAssignments = [
        extraAssignment as (typeof assignmentRows)[number],
        ...assignmentRows,
      ];
    }
  }

  const projectRows: ProjectOption[] = isMissingTableError(projectsRes.error?.code)
    ? []
    : ((projectsRes.data ?? []) as ProjectOption[]);

  const rawProjectId =
    typeof query.projectId === 'string' && UUID_REGEX.test(query.projectId)
      ? query.projectId
      : '';

  const initialAssignmentId =
    rawAssignmentId && allAssignments.some((a) => a.id === rawAssignmentId)
      ? rawAssignmentId
      : '';
  const selectedAssignmentProjectId = initialAssignmentId
    ? (allAssignments.find((a) => a.id === initialAssignmentId)?.project_id ?? '')
    : '';
  const targetProjectId = rawProjectId || selectedAssignmentProjectId;

  let allProjects = projectRows;
  if (
    targetProjectId &&
    !isMissingTableError(projectsRes.error?.code) &&
    !projectRows.some((p) => p.id === targetProjectId)
  ) {
    const { data: extraProject } = await supabase
      .from('projects')
      .select('id, project_code, name, site_location, status')
      .eq('id', targetProjectId)
      .maybeSingle();

    if (extraProject) {
      allProjects = [extraProject as ProjectOption, ...projectRows];
    }
  }

  const initialProjectId =
    targetProjectId && allProjects.some((p) => p.id === targetProjectId)
      ? targetProjectId
      : '';

  const initialCreateOpen =
    profile.role_code === 'SITE_SUPERVISOR' &&
    !setupRequired &&
    (query.new === '1' ||
      query.new === 'true' ||
      Boolean(initialAssignmentId) ||
      Boolean(initialProjectId));

  const assignmentTitles = new Map<string, string>();
  for (const a of allAssignments) {
    assignmentTitles.set(a.id, a.title);
  }

  const projectMap = new Map<string, ProjectOption>();
  for (const p of allProjects) {
    projectMap.set(p.id, p);
  }

  const evidenceCounts = new Map<string, number>();
  if (!isMissingTableError(evidenceRes.error?.code)) {
    for (const ev of (evidenceRes.data ?? []) as {
      id: string;
      report_id: string;
    }[]) {
      evidenceCounts.set(ev.report_id, (evidenceCounts.get(ev.report_id) ?? 0) + 1);
    }
  }

  const views: SiteReportSummaryView[] = (
    (reportsRes.data ?? []) as SiteReportRow[]
  ).map((row) => ({
    ...row,
    supervisorName: names.get(row.submitted_by) ?? 'Site Supervisor',
    departmentName: row.department_id
      ? (deptNames.get(row.department_id) ?? null)
      : null,
    assignmentTitle: row.assignment_id
      ? (assignmentTitles.get(row.assignment_id) ?? null)
      : null,
    projectCode: row.project_id
      ? (projectMap.get(row.project_id)?.project_code ?? null)
      : null,
    projectName: row.project_id
      ? (projectMap.get(row.project_id)?.name ?? null)
      : null,
    evidenceCount: evidenceCounts.get(row.id) ?? 0,
  }));

  const supervisors = people
    .filter((p) => p.role_code === 'SITE_SUPERVISOR')
    .map((p) => ({ id: p.id, full_name: p.full_name }));

  return (
    <PortalShell
      fullName={profile.full_name}
      role={profile.role_code}
      permissions={permissions}
    >
      <div className="space-y-6">
        <PageHeader
          title="Site Reporting & Approval Chain"
          description={
            profile.role_code === 'SITE_SUPERVISOR'
              ? 'Log daily site progress with photo or video proof, then submit to Admin for verification.'
              : profile.role_code === 'ADMIN'
                ? 'Inspect submitted site reports and proof in read-only mode, then Verify & Send to CEO or Return for Correction.'
                : 'Issue final approval on Admin-verified site reports. Every report must pass Admin verification first.'
          }
        />
        <SiteReportsWorkbench
          key={`${initialCreateOpen ? 'open' : 'closed'}-${initialAssignmentId}-${initialProjectId}`}
          viewerRole={profile.role_code}
          reports={views}
          supervisors={supervisors}
          departments={deptRows}
          assignments={allAssignments}
          projects={allProjects}
          setupRequired={setupRequired}
          initialCreateOpen={initialCreateOpen}
          initialAssignmentId={initialAssignmentId}
          initialProjectId={initialProjectId}
        />
      </div>
    </PortalShell>
  );
}

export default function FieldReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string; assignmentId?: string; projectId?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <LoadingState rows={5} />
        </div>
      }
    >
      <SiteReportsContent searchParams={searchParams} />
    </Suspense>
  );
}