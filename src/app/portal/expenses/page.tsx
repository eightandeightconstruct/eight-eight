import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Lock } from 'lucide-react';
import { PortalShell } from '@/components/dashboard/portal-shell';
import { LoadingState } from '@/components/shared/loading-state';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { ExpensesWorkbench } from '@/features/finance/components/expenses-workbench';
import { isMissingTableError } from '@/lib/finance-utils';
import { requireRoleForPage } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import { FINANCE_RECEIPTS_BUCKET } from '@/lib/validations/finance';
import type { ExpenseRequestRow, ExpenseRequestView } from '@/types/finance';
import type { DepartmentRow } from '@/types/staff';

export const metadata: Metadata = {
  title: 'Expense Requests',
};

export const instant = false;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function ExpensesContent({
  searchParams,
}: {
  searchParams: Promise<{ projectId?: string; assignmentId?: string; new?: string }>;
}) {
  const [{ profile, permissions }, query] = await Promise.all([
    requireRoleForPage(['CEO', 'ADMIN', 'SITE_SUPERVISOR']),
    searchParams,
  ]);

  if (
    profile.role_code === 'ADMIN' &&
    !permissions['finance.record_expenses'] &&
    !permissions['finance.prepare_transaction'] &&
    !permissions['finance.approve_expense_requests']
  ) {
    return (
      <PortalShell
        fullName={profile.full_name}
        role={profile.role_code}
        permissions={permissions}
      >
        <div className="space-y-6">
          <PageHeader
            title="Expense Requests"
            description="Field petty cash and material requests."
          />
          <Card className="border-amber-300 bg-amber-50/70">
            <CardContent className="flex items-start gap-3 p-6 text-sm text-amber-950">
              <Lock className="mt-0.5 size-5 shrink-0 text-amber-700" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold">Expense Access Locked by CEO</p>
                <p className="text-xs text-amber-900">
                  Admin accounts require explicit Finance permission before submitting or
                  reviewing expense requests.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </PortalShell>
    );
  }

  const supabase = await createClient();
  const [reqRes, projectsRes, assignmentsRes, deptsRes] = await Promise.all([
    supabase
      .from('expense_requests')
      .select('*')
      .eq('requested_by', profile.id)
      .order('created_at', { ascending: false })
      .limit(150),
    supabase
      .from('projects')
      .select('id, project_code, name')
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('work_assignments')
      .select('id, title, project_id')
      .order('target_date', { ascending: false })
      .limit(100),
    supabase.from('departments').select('*').order('name', { ascending: true }),
  ]);

  const setupRequired = isMissingTableError(reqRes.error?.code);
  const rawReq = (reqRes.data ?? []) as ExpenseRequestRow[];
  const projects = (projectsRes.data ?? []) as {
    id: string;
    project_code: string;
    name: string;
  }[];
  const assignments = (assignmentsRes.data ?? []) as {
    id: string;
    title: string;
    project_id?: string | null;
  }[];
  const departments = (deptsRes.data ?? []) as DepartmentRow[];

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const assignmentMap = new Map(assignments.map((a) => [a.id, a.title]));
  const deptMap = new Map(departments.map((d) => [d.id, d.name]));

  const receiptPaths = Array.from(
    new Set(rawReq.map((r) => r.receipt_path).filter((p): p is string => Boolean(p)))
  );
  const signedMap = new Map<string, string>();
  if (receiptPaths.length > 0 && !setupRequired) {
    const { data: signedList } = await supabase.storage
      .from(FINANCE_RECEIPTS_BUCKET)
      .createSignedUrls(receiptPaths, 3600);
    for (const entry of signedList ?? []) {
      if (entry.path && entry.signedUrl) {
        signedMap.set(entry.path, entry.signedUrl);
      }
    }
  }

  const views: ExpenseRequestView[] = rawReq.map((r) => {
    const prj = r.project_id ? projectMap.get(r.project_id) : undefined;
    return {
      ...r,
      requesterName: profile.full_name,
      reviewerName: null,
      payerName: null,
      projectCode: prj?.project_code ?? null,
      projectName: prj?.name ?? null,
      assignmentTitle: r.assignment_id ? (assignmentMap.get(r.assignment_id) ?? null) : null,
      departmentName: r.department_id ? (deptMap.get(r.department_id) ?? null) : null,
      receiptSignedUrl: r.receipt_path ? (signedMap.get(r.receipt_path) ?? null) : null,
    };
  });

  const rawProjectId =
    typeof query.projectId === 'string' && UUID_REGEX.test(query.projectId)
      ? query.projectId
      : '';
  const initialProjectId =
    rawProjectId && projects.some((p) => p.id === rawProjectId) ? rawProjectId : '';

  const rawAssignmentId =
    typeof query.assignmentId === 'string' && UUID_REGEX.test(query.assignmentId)
      ? query.assignmentId
      : '';
  const initialAssignmentId =
    rawAssignmentId && assignments.some((a) => a.id === rawAssignmentId)
      ? rawAssignmentId
      : '';

  const initialCreateOpen =
    query.new === '1' ||
    query.new === 'true' ||
    Boolean(initialProjectId) ||
    Boolean(initialAssignmentId);

  return (
    <PortalShell
      fullName={profile.full_name}
      role={profile.role_code}
      permissions={permissions}
    >
      <div className="space-y-6">
        <PageHeader
          title="Expense Requests"
          description="Submit site petty cash and material requests with quotes or receipts, and track approval & payment status."
        />
        <ExpensesWorkbench
          key={`${initialCreateOpen ? 'open' : 'closed'}-${initialProjectId}-${initialAssignmentId}`}
          viewerRole={profile.role_code}
          requests={views}
          projects={projects}
          assignments={assignments}
          departments={departments}
          setupRequired={setupRequired}
          initialCreateOpen={initialCreateOpen}
          initialProjectId={initialProjectId}
          initialAssignmentId={initialAssignmentId}
        />
      </div>
    </PortalShell>
  );
}

export default function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ projectId?: string; assignmentId?: string; new?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <LoadingState rows={5} />
        </div>
      }
    >
      <ExpensesContent searchParams={searchParams} />
    </Suspense>
  );
}