import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PortalShell } from '@/components/dashboard/portal-shell';
import { LoadingState } from '@/components/shared/loading-state';
import { ProjectDetailClient } from '@/features/projects/components/project-detail-client';
import { InternalProjectShowcasePanel } from '@/features/public-projects/components/internal-project-showcase-panel';
import type { ProjectPhotoSummary } from '@/features/public-projects/components/quick-project-photo-uploader';
import { FINANCE_SUMMARY_KEYS, hasAnyKey } from '@/lib/finance-utils';
import { requireRoleForPage } from '@/lib/permissions/guards';
import { slugifyProjectTitle } from '@/lib/public-projects-draft';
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

function readSafeCol(row: Record<string, unknown>, col: string): string {
  if (!col) return '';
  const val = row[col];
  return typeof val === 'string' ? val.trim() : '';
}

async function ProjectDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) notFound();

  const session = await requireRoleForPage([
    'CEO',
    'ADMIN',
    'SITE_SUPERVISOR',
  ]);
  const { profile, permissions } = session;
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

  // Public Showcase bridge (read-only lookup of public-safe slug & linked website_media)
  const canPublishPortfolio =
    profile.role_code === 'CEO' || profile.role_code === 'ADMIN';
  const canManageMedia =
    profile.role_code === 'CEO' || Boolean(permissions['website.manage_media']);

  const projRec = project as unknown as Record<string, unknown>;
  const safeTitle = readSafeCol(projRec, 'name');
  const safeLocation = readSafeCol(projRec, 'site_location');
  const safeCategory = readSafeCol(projRec, '');
  const safeStatus = readSafeCol(projRec, 'status');
  const safeStartDate = readSafeCol(projRec, 'start_date').slice(0, 10);
  const candidateSlug = slugifyProjectTitle(safeTitle);

  let linkedPublicSlug: string | null = null;
  let linkedPublicTitle: string | null = null;
  let linkedIsPublished = false;
  let linkedPhotos: ProjectPhotoSummary[] = [];

  if ((canPublishPortfolio || canManageMedia) && candidateSlug) {
    try {
      const { data: pubRow } = await supabase
        .from('public_projects')
        .select('slug, title, is_published')
        .eq('slug', candidateSlug)
        .maybeSingle();

      if (pubRow && typeof pubRow === 'object') {
        const pr = pubRow as { slug: string; title: string; is_published: boolean };
        linkedPublicSlug = pr.slug;
        linkedPublicTitle = pr.title;
        linkedIsPublished = Boolean(pr.is_published);

        const { data: mediaRows } = await supabase
          .from('website_media')
          .select('id, title, public_url, media_type, is_published')
          .eq('project_slug', pr.slug)
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: false });

        if (Array.isArray(mediaRows)) {
          linkedPhotos = mediaRows as ProjectPhotoSummary[];
        }
      }
    } catch {
      // Non-fatal if public_projects isn't migrated yet
    }
  }

  return (
    <PortalShell
      fullName={profile.full_name}
      role={profile.role_code}
      permissions={permissions}
    >
      <div className="space-y-6">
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

        {(canPublishPortfolio || canManageMedia) && safeTitle ? (
          <InternalProjectShowcasePanel
            title={safeTitle}
            location={safeLocation}
            category={safeCategory}
            status={safeStatus}
            startDate={safeStartDate}
            linkedPublicSlug={linkedPublicSlug}
            linkedPublicTitle={linkedPublicTitle}
            linkedIsPublished={linkedIsPublished}
            initialPhotos={linkedPhotos}
            currentUserId={session.userId}
            canManageMedia={canManageMedia}
            canPublishPortfolio={canPublishPortfolio}
          />
        ) : null}
      </div>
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