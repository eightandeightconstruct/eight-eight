import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PortalShell } from '@/components/dashboard/portal-shell';
import { LoadingState } from '@/components/shared/loading-state';
import { SiteReportDetailClient } from '@/features/site-reports/components/site-report-detail-client';
import { requireRoleForPage } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import { SITE_REPORT_EVIDENCE_BUCKET } from '@/lib/validations/site-reports';
import type { AssignmentStatus } from '@/types/assignments';
import type {
  SiteReportEvidenceRow,
  SiteReportEvidenceView,
  SiteReportHistoryRow,
  SiteReportHistoryView,
  SiteReportRow,
} from '@/types/site-reports';
import type { DepartmentRow, StaffProfileRow } from '@/types/staff';

export const metadata: Metadata = {
  title: 'Site Report Details',
};

export const instant = false;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function SiteReportDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ profile, permissions }, { id }] = await Promise.all([
    requireRoleForPage(['CEO', 'ADMIN', 'SITE_SUPERVISOR']),
    params,
  ]);

  if (!UUID_REGEX.test(id)) {
    notFound();
  }

  const supabase = await createClient();
  const [
    reportRes,
    evidenceRes,
    historyRes,
    profilesRes,
    deptsRes,
    assignmentsRes,
    projectsRes,
  ] = await Promise.all([
    supabase.from('site_reports').select('*').eq('id', id).maybeSingle(),
    supabase
      .from('site_report_evidence')
      .select('*')
      .eq('report_id', id)
      .order('created_at', { ascending: true }),
    supabase
      .from('site_report_history')
      .select('*')
      .eq('report_id', id)
      .order('created_at', { ascending: false }),
    supabase.from('profiles').select('id, full_name'),
    supabase.from('departments').select('*').order('name', { ascending: true }),
    supabase
      .from('work_assignments')
      .select('id, title, site_location, status, target_date')
      .order('target_date', { ascending: false })
      .limit(100),
    supabase
      .from('projects')
      .select('id, project_code, name, site_location, status')
      .order('created_at', { ascending: false })
      .limit(150),
  ]);

  if (!reportRes.data) {
    notFound();
  }

  const report = reportRes.data as SiteReportRow;

  const names = new Map<string, string>();
  for (const row of (profilesRes.data ?? []) as Pick<
    StaffProfileRow,
    'id' | 'full_name'
  >[]) {
    names.set(row.id, row.full_name);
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
    status: AssignmentStatus;
    target_date: string;
  }[];

  let linkedAssignment = report.assignment_id
    ? (assignmentRows.find((a) => a.id === report.assignment_id) ?? null)
    : null;

  if (report.assignment_id && !linkedAssignment) {
    const { data: fallbackAssignment } = await supabase
      .from('work_assignments')
      .select('id, title, site_location, status, target_date')
      .eq('id', report.assignment_id)
      .maybeSingle();

    if (fallbackAssignment) {
      linkedAssignment = fallbackAssignment as (typeof assignmentRows)[number];
    }
  }

  const assignmentOptions =
    linkedAssignment && !assignmentRows.some((a) => a.id === linkedAssignment.id)
      ? [linkedAssignment, ...assignmentRows]
      : assignmentRows;

  type ProjectOption = {
    id: string;
    project_code: string;
    name: string;
    site_location: string;
    status: string;
  };
  const projectRows = (projectsRes.data ?? []) as ProjectOption[];
  let linkedProject: ProjectOption | null = report.project_id
    ? (projectRows.find((p) => p.id === report.project_id) ?? null)
    : null;

  if (report.project_id && !linkedProject) {
    const { data: fallbackProject } = await supabase
      .from('projects')
      .select('id, project_code, name, site_location, status')
      .eq('id', report.project_id)
      .maybeSingle();

    if (fallbackProject) {
      linkedProject = fallbackProject as ProjectOption;
    }
  }

  const projectOptions =
    linkedProject && !projectRows.some((p) => p.id === linkedProject.id)
      ? [linkedProject, ...projectRows]
      : projectRows;

  const rawEvidence = (evidenceRes.data ?? []) as SiteReportEvidenceRow[];
  const signedUrlMap = new Map<string, string>();
  if (rawEvidence.length > 0) {
    const paths = rawEvidence.map((item) => item.storage_path);
    const { data: signedList } = await supabase.storage
      .from(SITE_REPORT_EVIDENCE_BUCKET)
      .createSignedUrls(paths, 3600);

    for (const entry of signedList ?? []) {
      if (entry.path && entry.signedUrl) {
        signedUrlMap.set(entry.path, entry.signedUrl);
      }
    }
  }

  const evidenceViews: SiteReportEvidenceView[] = rawEvidence.map((item) => ({
    ...item,
    uploaderName: names.get(item.uploaded_by) ?? 'Site Supervisor',
    signedUrl: signedUrlMap.get(item.storage_path) ?? null,
  }));

  const historyViews: SiteReportHistoryView[] = (
    (historyRes.data ?? []) as SiteReportHistoryRow[]
  ).map((entry) => ({
    ...entry,
    actorName: entry.actor_id
      ? (names.get(entry.actor_id) ?? 'Staff')
      : 'System',
  }));

  return (
    <PortalShell
      fullName={profile.full_name}
      role={profile.role_code}
      permissions={permissions}
    >
      <SiteReportDetailClient
        key={report.updated_at}
        viewerId={profile.id}
        viewerRole={profile.role_code}
        report={report}
        evidence={evidenceViews}
        history={historyViews}
        linkedProject={linkedProject}
        projects={projectOptions}
        supervisorName={names.get(report.submitted_by) ?? 'Site Supervisor'}
        verifierName={
          report.verified_by ? (names.get(report.verified_by) ?? 'Admin') : null
        }
        approverName={
          report.approved_by ? (names.get(report.approved_by) ?? 'CEO') : null
        }
        reviewerName={
          report.reviewed_by
            ? (names.get(report.reviewed_by) ?? 'Management')
            : null
        }
        departmentName={
          report.department_id
            ? (deptNames.get(report.department_id) ?? null)
            : null
        }
        linkedAssignment={linkedAssignment}
        departments={deptRows}
        assignments={assignmentOptions}
      />
    </PortalShell>
  );
}

export default function SiteReportDetailPage({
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
      <SiteReportDetailContent params={params} />
    </Suspense>
  );
}