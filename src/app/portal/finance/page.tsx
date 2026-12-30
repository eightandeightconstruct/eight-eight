import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Lock } from 'lucide-react';
import { PortalShell } from '@/components/dashboard/portal-shell';
import { LoadingState } from '@/components/shared/loading-state';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { FinanceWorkbench } from '@/features/finance/components/finance-workbench';
import {
  canViewFinanceLedger,
  hasAnyFinancePermission,
  isMissingTableError,
  type FinanceHistoryView,
} from '@/lib/finance-utils';
import { requireRoleForPage } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import { FINANCE_RECEIPTS_BUCKET } from '@/lib/validations/finance';
import type {
  ExpenseRequestRow,
  ExpenseRequestView,
  FinanceHistoryRow,
  FinancialTransactionRow,
  FinancialTransactionView,
} from '@/types/finance';
import type { DepartmentRow, StaffProfileRow } from '@/types/staff';

export const metadata: Metadata = {
  title: 'Finance & Ledger',
};

export const instant = false;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function FinanceContent({
  searchParams,
}: {
  searchParams: Promise<{ projectId?: string; tab?: string; q?: string; source?: string }>;
}) {
  const [{ profile, permissions }, query] = await Promise.all([
    requireRoleForPage(['CEO', 'ADMIN']),
    searchParams,
  ]);

  const isCeo = profile.role_code === 'CEO';
  const hasAnyPerm = isCeo || hasAnyFinancePermission(permissions);

  if (!hasAnyPerm) {
    return (
      <PortalShell
        fullName={profile.full_name}
        role={profile.role_code}
        permissions={permissions}
      >
        <div className="space-y-6">
          <PageHeader
            title="Finance & Ledger"
            description="Restricted company financial controls."
          />
          <Card className="border-amber-300 bg-amber-50/70">
            <CardContent className="flex items-start gap-3 p-6 text-sm text-amber-950">
              <Lock className="mt-0.5 size-5 shrink-0 text-amber-700" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold">Finance Access Locked by CEO</p>
                <p className="text-xs text-amber-900">
                  Your Admin account does not currently have any Finance permissions
                  enabled. Ask the CEO to grant the specific permission key(s) needed in{' '}
                  <strong>Settings &rarr; Permissions</strong>.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </PortalShell>
    );
  }

  const canLedger = canViewFinanceLedger(profile.role_code, permissions);
  const canApproveReq = isCeo || Boolean(permissions['finance.approve_expense_requests']);
  const supabase = await createClient();

  const [txRes, reqRes, historyRes, projectsRes, deptsRes, profilesRes, assignmentsRes, equipmentRes] =
    await Promise.all([
      canLedger
        ? supabase
            .from('financial_transactions')
            .select('*')
            .order('transaction_date', { ascending: false })
            .order('created_at', { ascending: false })
            .limit(250)
        : Promise.resolve({ data: [] as FinancialTransactionRow[], error: null }),
      canLedger || canApproveReq
        ? supabase
            .from('expense_requests')
            .select('*')
            .order('needed_by_date', { ascending: false })
            .order('created_at', { ascending: false })
            .limit(250)
        : Promise.resolve({ data: [] as ExpenseRequestRow[], error: null }),
      canLedger || canApproveReq
        ? supabase
            .from('finance_history')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(400)
        : Promise.resolve({ data: [] as FinanceHistoryRow[], error: null }),
      supabase
        .from('projects')
        .select('id, project_code, name, budget_ngn, status')
        .order('created_at', { ascending: false })
        .limit(500),
      supabase.from('departments').select('*').order('name', { ascending: true }),
      supabase.from('profiles').select('id, full_name'),
      supabase
        .from('work_assignments')
        .select('id, title')
        .order('created_at', { ascending: false })
        .limit(500),
      supabase
        .from('equipment_assets')
        .select('id, asset_code, name')
        .order('asset_code', { ascending: true })
        .limit(500),
    ]);

  const setupRequired =
    isMissingTableError(txRes.error?.code) || isMissingTableError(reqRes.error?.code);

  const queryError = !setupRequired
    ? txRes.error?.message || reqRes.error?.message || ''
    : '';

  const rawTx = (txRes.data ?? []) as FinancialTransactionRow[];
  const rawReq = (reqRes.data ?? []) as ExpenseRequestRow[];
  const rawHistory = (historyRes.data ?? []) as FinanceHistoryRow[];
  const projectRows = (projectsRes.data ?? []) as {
    id: string;
    project_code: string;
    name: string;
    budget_ngn: number | string;
    status: string;
  }[];
  const deptRows = (deptsRes.data ?? []) as DepartmentRow[];
  const assignmentRows = (assignmentsRes.data ?? []) as { id: string; title: string }[];
  const equipmentRows = (equipmentRes.data ?? []) as {
    id: string;
    asset_code: string;
    name: string;
  }[];

  const names = new Map<string, string>();
  for (const p of (profilesRes.data ?? []) as Pick<StaffProfileRow, 'id' | 'full_name'>[]) {
    names.set(p.id, p.full_name);
  }
  names.set(profile.id, profile.full_name);

  const projectMap = new Map(projectRows.map((p) => [p.id, p]));
  const deptMap = new Map(deptRows.map((d) => [d.id, d.name]));
  const assignmentMap = new Map(assignmentRows.map((a) => [a.id, a.title]));
  const equipmentMap = new Map(equipmentRows.map((e) => [e.id, e]));

  // Batch sign private receipt URLs
  const receiptPaths = Array.from(
    new Set(
      [
        ...rawTx.map((t) => t.receipt_path),
        ...rawReq.map((r) => r.receipt_path),
      ].filter((p): p is string => Boolean(p))
    )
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

  const txViews: FinancialTransactionView[] = rawTx.map((t) => {
    const prj = t.project_id ? projectMap.get(t.project_id) : undefined;
    const eq = t.equipment_id ? equipmentMap.get(t.equipment_id) : undefined;
    return {
      ...t,
      creatorName: names.get(t.created_by) ?? 'Staff',
      approverName: t.approved_by ? (names.get(t.approved_by) ?? 'Approver') : null,
      authoriserName: t.authorised_by ? (names.get(t.authorised_by) ?? 'Authoriser') : null,
      payerName: t.paid_by ? (names.get(t.paid_by) ?? 'Finance') : null,
      projectCode: prj?.project_code ?? null,
      projectName: prj?.name ?? null,
      assignmentTitle: t.assignment_id ? (assignmentMap.get(t.assignment_id) ?? null) : null,
      equipmentCode: eq?.asset_code ?? null,
      equipmentName: eq?.name ?? null,
      departmentName: t.department_id ? (deptMap.get(t.department_id) ?? null) : null,
      receiptSignedUrl: t.receipt_path ? (signedMap.get(t.receipt_path) ?? null) : null,
    };
  });

  const reqViews: ExpenseRequestView[] = rawReq.map((r) => {
    const prj = r.project_id ? projectMap.get(r.project_id) : undefined;
    return {
      ...r,
      requesterName: names.get(r.requested_by) ?? 'Staff',
      reviewerName: r.reviewed_by ? (names.get(r.reviewed_by) ?? 'Reviewer') : null,
      payerName: r.paid_by ? (names.get(r.paid_by) ?? 'Finance') : null,
      projectCode: prj?.project_code ?? null,
      projectName: prj?.name ?? null,
      assignmentTitle: r.assignment_id ? (assignmentMap.get(r.assignment_id) ?? null) : null,
      departmentName: r.department_id ? (deptMap.get(r.department_id) ?? null) : null,
      receiptSignedUrl: r.receipt_path ? (signedMap.get(r.receipt_path) ?? null) : null,
    };
  });

  const historyViews: FinanceHistoryView[] = rawHistory.map((h) => ({
    ...h,
    actorName: h.actor_id ? (names.get(h.actor_id) ?? 'System') : 'System',
  }));

  const initialProjectId =
    typeof query.projectId === 'string' && UUID_REGEX.test(query.projectId)
      ? query.projectId
      : '';
  const initialTab =
    query.tab === 'ledger' || query.tab === 'requests' || query.tab === 'budgets'
      ? query.tab
      : undefined;
  const initialSearch = typeof query.q === 'string' ? query.q.trim() : '';
  const initialSourceFilter = typeof query.source === 'string' ? query.source.trim() : 'all';

  return (
    <PortalShell
      fullName={profile.full_name}
      role={profile.role_code}
      permissions={permissions}
    >
      <div className="space-y-6">
        <PageHeader
          title="Financial Management"
          description="Unified income/expense ledger with parent tags across equipment, procurement, assignments, projects, and invoices."
        />
        {queryError ? (
          <Card className="border-red-300 bg-red-50">
            <CardContent className="p-4 text-xs text-red-900">
              <strong>Finance query error:</strong> {queryError}
            </CardContent>
          </Card>
        ) : null}
        <FinanceWorkbench
          viewerRole={profile.role_code}
          permissions={permissions}
          transactions={txViews}
          expenseRequests={reqViews}
          history={historyViews}
          projects={projectRows}
          assignments={assignmentRows}
          equipmentAssets={equipmentRows}
          departments={deptRows}
          setupRequired={setupRequired}
          initialProjectId={initialProjectId}
          initialTab={initialTab}
          initialSearch={initialSearch}
          initialSourceFilter={initialSourceFilter}
        />
      </div>
    </PortalShell>
  );
}

export default function FinancePage({
  searchParams,
}: {
  searchParams: Promise<{ projectId?: string; tab?: string; q?: string; source?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <LoadingState rows={5} />
        </div>
      }
    >
      <FinanceContent searchParams={searchParams} />
    </Suspense>
  );
}