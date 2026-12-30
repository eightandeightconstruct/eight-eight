import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PortalShell } from '@/components/dashboard/portal-shell';
import { LoadingState } from '@/components/shared/loading-state';
import {
  AssignmentDetailClient,
  type LinkedSiteReportItem,
} from '@/features/assignments/components/assignment-detail-client';
import { requireRoleForPage } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import { ASSIGNMENT_EVIDENCE_BUCKET } from '@/lib/validations/assignments';
import type {
  AssignmentEvidenceRow,
  AssignmentEvidenceView,
  AssignmentTargetRow,
  WorkAssignmentRow,
} from '@/types/assignments';
import type { SiteReportRow } from '@/types/site-reports';
import type { DepartmentRow, StaffProfileRow } from '@/types/staff';

export const metadata: Metadata = {
  title: 'Assignment Details',
};

export const instant = false;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isMissingTableError(code?: string): boolean {
  return code === '42P01' || code === 'PGRST205';
}

async function AssignmentDetailContent({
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
  const [assignmentRes, targetsRes, evidenceRes, reportsRes, profilesRes, deptsRes] =
    await Promise.all([
      supabase.from('work_assignments').select('*').eq('id', id).maybeSingle(),
      supabase
        .from('assignment_targets')
        .select('*')
        .eq('assignment_id', id)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
      supabase
        .from('assignment_evidence')
        .select('*')
        .eq('assignment_id', id)
        .order('created_at', { ascending: true }),
      supabase
        .from('site_reports')
        .select(
          'id, report_code, title, report_date, shift_label, status, headcount, submitted_by'
        )
        .eq('assignment_id', id)
        .order('report_date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase.from('profiles').select('id, full_name'),
      supabase.from('departments').select('id, name'),
    ]);

  if (!assignmentRes.data) {
    notFound();
  }

  const assignment = assignmentRes.data as WorkAssignmentRow;
  let linkedProject: {
    id: string;
    project_code: string;
    name: string;
    status: string;
  } | null = null;
  if (assignment.project_id) {
    const { data: prj } = await supabase
      .from('projects')
      .select('id, project_code, name, status')
      .eq('id', assignment.project_id)
      .maybeSingle();
    if (prj) {
      linkedProject = prj as {
        id: string;
        project_code: string;
        name: string;
        status: string;
      };
    }
  }

  const names = new Map<string, string>();
  for (const row of (profilesRes.data ?? []) as Pick<StaffProfileRow, 'id' | 'full_name'>[]) {
    names.set(row.id, row.full_name);
  }
  names.set(profile.id, profile.full_name);

  const deptMap = new Map<string, string>();
  for (const d of (deptsRes.data ?? []) as Pick<DepartmentRow, 'id' | 'name'>[]) {
    deptMap.set(d.id, d.name);
  }

  const evidenceSetupRequired = isMissingTableError(evidenceRes.error?.code);
  const rawEvidence = evidenceSetupRequired
    ? []
    : ((evidenceRes.data ?? []) as AssignmentEvidenceRow[]);

  const signedUrlMap = new Map<string, string>();
  if (rawEvidence.length > 0) {
    const paths = rawEvidence.map((item) => item.storage_path);
    const { data: signedList } = await supabase.storage
      .from(ASSIGNMENT_EVIDENCE_BUCKET)
      .createSignedUrls(paths, 3600);

    for (const entry of signedList ?? []) {
      if (entry.path && entry.signedUrl) {
        signedUrlMap.set(entry.path, entry.signedUrl);
      }
    }
  }

  const evidenceViews: AssignmentEvidenceView[] = rawEvidence.map((item) => ({
    ...item,
    uploaderName: names.get(item.uploaded_by) ?? 'Staff',
    signedUrl: signedUrlMap.get(item.storage_path) ?? null,
  }));

  const reportsSetupRequired = isMissingTableError(reportsRes.error?.code);
  const linkedReports: LinkedSiteReportItem[] = reportsSetupRequired
    ? []
    : ((reportsRes.data ?? []) as Pick<
        SiteReportRow,
        | 'id'
        | 'report_code'
        | 'title'
        | 'report_date'
        | 'shift_label'
        | 'status'
        | 'headcount'
        | 'submitted_by'
      >[]).map((rep) => ({
        ...rep,
        supervisorName: names.get(rep.submitted_by) ?? 'Site Supervisor',
      }));

  return (
    <PortalShell
      fullName={profile.full_name}
      role={profile.role_code}
      permissions={permissions}
    >
      <AssignmentDetailClient
        key={assignment.updated_at}
        viewerId={profile.id}
        viewerRole={profile.role_code}
        assignment={assignment}
        targets={(targetsRes.data ?? []) as AssignmentTargetRow[]}
        evidence={evidenceViews}
        evidenceSetupRequired={evidenceSetupRequired}
        linkedReports={linkedReports}
        reportsSetupRequired={reportsSetupRequired}
        linkedProject={linkedProject}
        assigneeName={names.get(assignment.assigned_to) ?? 'Assignee'}
        assignerName={names.get(assignment.assigned_by) ?? 'Management'}
        reviewerName={
          assignment.reviewed_by ? (names.get(assignment.reviewed_by) ?? 'Management') : null
        }
        verifierName={
          assignment.verified_by ? (names.get(assignment.verified_by) ?? 'Admin') : null
        }
        departmentName={
          assignment.department_id
            ? (deptMap.get(assignment.department_id) ?? null)
            : null
        }
      />
    </PortalShell>
  );
}

export default function AssignmentDetailPage({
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
      <AssignmentDetailContent params={params} />
    </Suspense>
  );
}