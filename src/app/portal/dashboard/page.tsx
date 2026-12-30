import { formatNigeriaDateTime } from '@/lib/datetime';
import { connection } from 'next/server';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import {
  Activity,
  ArrowRight,
  Building2,
  ClipboardList,
  FolderKanban,
  HardHat,
  Inbox,
  Lock,
  ScrollText,
  ShieldCheck,
  Users,
  UserX,
  Wallet,
} from 'lucide-react';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { PortalShell } from '@/components/dashboard/portal-shell';
import { LoadingState } from '@/components/shared/loading-state';
import { PageHeader } from '@/components/shared/page-header';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { SignOutButton } from '@/features/auth/components/sign-out-button';
import { OverviewCharts } from '@/features/dashboard/components/overview-charts';
import { SupervisorDashboard } from '@/features/field-ops/components/supervisor-dashboard';
import { PERMISSION_CATALOG } from '@/lib/permissions/catalog';
import { getSessionContext } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import type { AuditLogRow } from '@/types/dashboard';
import type { ProfileRow } from '@/types/database';
import type { FieldCheckInRow } from '@/types/field-ops';
import {
  canViewFinanceLedger,
  formatNgn,
  hasAnyFinancePermission,
} from '@/lib/finance-utils';
import type { SiteReportRow } from '@/types/site-reports';

export const metadata: Metadata = {
  title: 'Portal Dashboard',
};

export const instant = false;

const UPCOMING_MODULES = [
  { label: 'Projects & Portfolio', phase: 'Phase 09', detail: 'Workspaces, budgets, timelines, photos' },
  { label: 'Staff & Attendance', phase: 'Phase 06', detail: 'Employee profiles, departments, history' },
  { label: 'Assignments & Targets', phase: 'Phase 07', detail: 'CEO/Admin delegation to Site Supervisors' },
  { label: 'Report Approvals', phase: 'Phase 08', detail: 'Admin review & CEO final sign-off actions' },
  { label: 'Inspections & Diary', phase: 'Phase 10', detail: 'Checklists, weather, materials, safety logs' },
  { label: 'Financial Management', phase: 'Phase 11', detail: 'Transactions, expenses, payment separation' },
  { label: 'Invoice / Receipt / Quote', phase: 'Phase 12', detail: 'Payment-locked receipts & PDF exports' },
  { label: 'Procurement & Inventory', phase: 'Phase 13', detail: 'Suppliers, POs, material allocations' },
];

function isMissingTableError(code?: string): boolean {
  return code === '42P01' || code === 'PGRST205';
}

async function DashboardContent() {
  await connection();
  const ctx = await getSessionContext();

  if (ctx.status === 'unconfigured' || ctx.status === 'unauthenticated') {
    redirect('/portal/login');
  }

  if (ctx.status === 'missing_profile' || ctx.status === 'suspended') {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg items-center justify-center px-4 py-12">
        <Card className="w-full border-border text-center">
          <CardHeader>
            <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-red-50 text-red-700">
              <UserX className="size-6" aria-hidden="true" />
            </div>
            <CardTitle>
              {ctx.status === 'suspended'
                ? 'Account Suspended / Inactive'
                : 'Staff Profile Not Provisioned'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5 text-sm text-muted-foreground">
            <p>
              {ctx.status === 'suspended'
                ? 'This account is currently blocked from accessing Eight&Eight operational records. Contact the CEO.'
                : `Authenticated as ${ctx.email}, but no matching row exists in public.profiles yet.`}
            </p>
            <SignOutButton />
          </CardContent>
        </Card>
      </main>
    );
  }

  const { profile, permissions } = ctx;
  const supabase = await createClient();

  // --- SITE SUPERVISOR: Live mobile-first field dashboard (Phase 05) ---
  if (profile.role_code === 'SITE_SUPERVISOR') {
    const [checkInsRes, reportsRes, assignmentsRes, projectsRes, expensesRes] = await Promise.all([
      supabase
        .from('field_check_ins')
        .select('*')
        .eq('supervisor_id', profile.id)
        .order('work_date', { ascending: false })
        .limit(10),
      supabase
        .from('site_reports')
        .select('*')
        .eq('submitted_by', profile.id)
        .order('report_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(30),
      supabase
        .from('work_assignments')
        .select('id, status, target_date')
        .eq('assigned_to', profile.id)
        .limit(100),
      supabase
        .from('projects')
        .select('id, status')
        .limit(100),
      supabase
        .from('expense_requests')
        .select('id, status')
        .eq('requested_by', profile.id)
        .limit(150),
    ]);

    const setupRequired = isMissingTableError(checkInsRes.error?.code);
    const reportsReady = !isMissingTableError(reportsRes.error?.code);
    const assignmentsReady = !isMissingTableError(assignmentsRes.error?.code);
    const projectsReady = !isMissingTableError(projectsRes.error?.code);
    const expensesReady = !isMissingTableError(expensesRes.error?.code);

    return (
      <PortalShell
        fullName={profile.full_name}
        role={profile.role_code}
        permissions={permissions}
      >
        <SupervisorDashboard
          fullName={profile.full_name}
          checkIns={(checkInsRes.data ?? []) as FieldCheckInRow[]}
          reports={(reportsRes.data ?? []) as SiteReportRow[]}
          setupRequired={setupRequired}
          reportsReady={reportsReady}
          assignmentsReady={assignmentsReady}
          assignments={(assignmentsRes.data ?? []) as { id: string; status: string; target_date: string }[]}
          projectsReady={projectsReady}
          projects={(projectsRes.data ?? []) as { id: string; status: string }[]}
          expensesReady={expensesReady}
          expenseRequests={(expensesRes.data ?? []) as { id: string; status: string }[]}
        />
      </PortalShell>
    );
  }

  // --- CEO & ADMIN: Live Supabase queries (strictly real data, zero mocks) ---
  const isCeo = profile.role_code === 'CEO';
  const canOpenFinance = isCeo || hasAnyFinancePermission(permissions);
  const canSeeFinLedger = canViewFinanceLedger(profile.role_code, permissions);
  const canSeeFinRequests =
    canSeeFinLedger || Boolean(permissions['finance.approve_expense_requests']);

  const [
    profilesRes,
    quotesRes,
    contactsRes,
    siteReportsRes,
    assignmentsRes,
    projectsRes,
    finTxRes,
    finReqRes,
    logsRes,
  ] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, full_name, role_code, account_status'),
      supabase.from('quotation_requests').select('id, status'),
      supabase.from('contact_inquiries').select('id, status'),
      supabase.from('site_reports').select('id, status'),
      supabase.from('work_assignments').select('id, status'),
      supabase.from('projects').select('id, status'),
      canSeeFinLedger
        ? supabase.from('financial_transactions').select('direction, status, amount_ngn')
        : Promise.resolve({ data: [] as { direction: string; status: string; amount_ngn: number | string }[], error: null }),
      canSeeFinRequests
        ? supabase.from('expense_requests').select('id, status')
        : Promise.resolve({ data: [] as { id: string; status: string }[], error: null }),
      isCeo
        ? supabase
            .from('audit_logs')
            .select(
              'id, actor_id, actor_role, action, entity_type, entity_id, before_data, after_data, metadata, created_at'
            )
            .order('created_at', { ascending: false })
            .limit(8)
        : Promise.resolve({ data: [] as AuditLogRow[] }),
    ]);

  const allProfiles = (profilesRes.data ?? []) as Pick<
    ProfileRow,
    'id' | 'full_name' | 'role_code' | 'account_status'
  >[];
  const quoteRows = (quotesRes.data ?? []) as { id: string; status: string }[];
  const contactRows = (contactsRes.data ?? []) as { id: string; status: string }[];

  const siteReportsReady = !isMissingTableError(siteReportsRes.error?.code);
  const siteReportRows = (siteReportsRes.data ?? []) as {
    id: string;
    status: string;
  }[];
  const awaitingAdminReports = siteReportRows.filter(
    (r) => r.status === 'submitted_for_review'
  ).length;
  const pendingCeoReports = siteReportRows.filter(
    (r) => r.status === 'admin_verified'
  ).length;
  const actionableSiteReports = isCeo ? pendingCeoReports : awaitingAdminReports;

  const assignmentsReady = !isMissingTableError(assignmentsRes.error?.code);
  const assignmentRows = (assignmentsRes.data ?? []) as { id: string; status: string }[];
  const openAssignments = assignmentRows.filter(
    (a) => a.status === 'assigned' || a.status === 'in_progress' || a.status === 'returned'
  ).length;
  const reviewAssignments = assignmentRows.filter(
    (a) => a.status === 'submitted_for_review'
  ).length;
  const verifiedAssignments = assignmentRows.filter(
    (a) => a.status === 'admin_verified'
  ).length;
  const completedAssignments = assignmentRows.filter(
    (a) => a.status === 'completed'
  ).length;
  const actionableAssignments = isCeo ? verifiedAssignments : reviewAssignments;

  const projectsReady = !isMissingTableError(projectsRes.error?.code);
  const projectRows = (projectsRes.data ?? []) as { id: string; status: string }[];
  const activeProjects = projectRows.filter((p) => p.status === 'active').length;
  const completedProjects = projectRows.filter((p) => p.status === 'completed').length;

  const financeReady =
    !isMissingTableError(finTxRes.error?.code) &&
    !isMissingTableError(finReqRes.error?.code);
  const finTxRows = (finTxRes.data ?? []) as {
    direction: string;
    status: string;
    amount_ngn: number | string;
  }[];
  const finReqRows = (finReqRes.data ?? []) as { id: string; status: string }[];
  const finNetCash =
    finTxRows
      .filter((t) => t.direction === 'income' && t.status === 'paid')
      .reduce((s, t) => s + Number(t.amount_ngn || 0), 0) -
    finTxRows
      .filter((t) => t.direction === 'expense' && t.status === 'paid')
      .reduce((s, t) => s + Number(t.amount_ngn || 0), 0);
  const finPendingReq = finReqRows.filter((r) => r.status === 'submitted').length;

  const recentLogs = (logsRes.data ?? []) as AuditLogRow[];

  const profileNameMap = new Map<string, string>();
  for (const row of allProfiles) {
    profileNameMap.set(row.id, row.full_name);
  }

  const ceoCount = allProfiles.filter((r) => r.role_code === 'CEO').length;
  const adminCount = allProfiles.filter((r) => r.role_code === 'ADMIN').length;
  const supervisorCount = allProfiles.filter(
    (r) => r.role_code === 'SITE_SUPERVISOR'
  ).length;
  const activeSupervisors = allProfiles.filter(
    (r) => r.role_code === 'SITE_SUPERVISOR' && r.account_status === 'active'
  ).length;
  const activeStaff = allProfiles.filter((r) => r.account_status === 'active').length;
  const newQuotations = quoteRows.filter((q) => q.status === 'new').length;
  const newContacts = contactRows.filter((c) => c.status === 'new').length;
  const enabledPermCount = PERMISSION_CATALOG.filter((p) => permissions[p.key]).length;

  const staffByRole = [
    { label: 'CEO', count: ceoCount },
    { label: 'Admin', count: adminCount },
    { label: 'Site Supervisor', count: supervisorCount },
  ];

  const intakeBreakdown = [
    { label: 'New Quotes', count: newQuotations },
    { label: 'All Quotes', count: quoteRows.length },
    { label: 'New Inquiries', count: newContacts },
    { label: 'All Inquiries', count: contactRows.length },
  ];

  return (
    <PortalShell
      fullName={profile.full_name}
      role={profile.role_code}
      permissions={permissions}
    >
      <div className="space-y-8">
        <PageHeader
          title={
            isCeo ? 'CEO Executive Command Centre' : 'Admin Operational Dashboard'
          }
          description={
            isCeo
              ? 'Live company-wide oversight across staff roles, field reports, public inquiries, permissions, and audit trails.'
              : 'Daily operational workspace coordinated under CEO-controlled financial and supply permissions.'
          }
          actions={
            <div className="flex flex-wrap gap-2">
              <Link
                href="/portal/field-reports"
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-white px-3.5 text-sm font-medium text-brand-navy hover:bg-secondary"
              >
                <HardHat className="size-4" aria-hidden="true" />
                Field Reports ({siteReportsReady ? actionableSiteReports : 0})
              </Link>
              <Link
                href="/portal/inquiries"
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-white px-3.5 text-sm font-medium text-brand-navy hover:bg-secondary"
              >
                <Inbox className="size-4" aria-hidden="true" />
                Inquiries ({newQuotations + newContacts} new)
              </Link>
              {isCeo ? (
                <Link
                  href="/portal/settings/permissions"
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-navy px-3.5 text-sm font-semibold text-white hover:bg-brand-navy-light"
                >
                  <ShieldCheck className="size-4" aria-hidden="true" />
                  Permissions
                </Link>
              ) : null}
            </div>
          }
        />

        {/* Row 1: Live Supabase KPIs */}
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-brand-gold">
            Live Platform Metrics
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label="Total Employees"
              value={allProfiles.length}
              note={`${activeStaff} active across 3 roles`}
              icon={Users}
              tone="navy"
              badge="Live"
            />
            <KpiCard
              label="Active Site Supervisors"
              value={activeSupervisors}
              note={`${adminCount} Admin \u2022 ${ceoCount} CEO`}
              icon={HardHat}
              badge="Live"
            />
            <KpiCard
              label="New Quotation Requests"
              value={newQuotations}
              note={`${quoteRows.length} total from website`}
              icon={Inbox}
              tone={newQuotations > 0 ? 'gold' : 'default'}
              badge="Live"
            />
            <KpiCard
              label={isCeo ? 'New Contact Inquiries' : 'Enabled Permissions'}
              value={
                isCeo ? newContacts : `${enabledPermCount} / ${PERMISSION_CATALOG.length}`
              }
              note={
                isCeo
                  ? `${contactRows.length} total contact submissions`
                  : 'Controlled live by CEO'
              }
              icon={isCeo ? Activity : ShieldCheck}
              badge="Live"
            />
          </div>
        </section>

        {/* Row 2: Site Reports Live + Upcoming Modules */}
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Operational &amp; Financial Modules
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Link href="/portal/field-reports" className="block">
              <KpiCard
                label={isCeo ? 'Site Reports Pending CEO' : 'Site Reports Awaiting Verify'}
                value={siteReportsReady ? actionableSiteReports : '\u2014'}
                note={
                  siteReportsReady
                    ? isCeo
                      ? `${awaitingAdminReports} awaiting Admin \u2022 ${siteReportRows.length} total`
                      : `${pendingCeoReports} sent to CEO \u2022 ${siteReportRows.length} total`
                    : 'Run Phase 08 migration'
                }
                icon={Building2}
                badge={siteReportsReady ? 'Live' : 'Phase 08'}
                tone={
                  siteReportsReady && actionableSiteReports > 0
                    ? 'gold'
                    : siteReportsReady
                      ? 'default'
                      : 'muted'
                }
              />
            </Link>
            <Link href="/portal/projects" className="block">
              <KpiCard
                label="Ongoing / Completed Projects"
                value={projectsReady ? `${activeProjects} / ${completedProjects}` : '\u2014'}
                note={
                  projectsReady
                    ? `${projectRows.length} total project${projectRows.length === 1 ? '' : 's'}`
                    : 'Run Phase 09 migration'
                }
                icon={FolderKanban}
                badge={projectsReady ? 'Live' : 'Phase 09'}
                tone={projectsReady ? 'default' : 'muted'}
              />
            </Link>
            <Link href="/portal/assignments" className="block">
              <KpiCard
                label="Open Assignments"
                value={assignmentsReady ? openAssignments : '\u2014'}
                note={
                  assignmentsReady
                    ? isCeo
                      ? `${verifiedAssignments} pending CEO \u2022 ${completedAssignments} CEO approved`
                      : `${reviewAssignments} awaiting review \u2022 ${completedAssignments} approved`
                    : 'Run Phase 07 migration'
                }
                icon={ClipboardList}
                badge={assignmentsReady ? 'Live' : 'Phase 07'}
                tone={
                  assignmentsReady && actionableAssignments > 0
                    ? 'gold'
                    : assignmentsReady
                      ? 'default'
                      : 'muted'
                }
              />
            </Link>
            {canOpenFinance ? (
              <Link href="/portal/finance" className="block">
                <KpiCard
                  label={canSeeFinLedger ? 'Net Cash Position' : 'Expense Approvals'}
                  value={
                    !financeReady
                      ? '\u2014'
                      : canSeeFinLedger
                        ? formatNgn(finNetCash)
                        : `${finPendingReq} pending`
                  }
                  note={
                    !financeReady
                      ? 'Run Phase 11 migration'
                      : `${finPendingReq} expense request${finPendingReq === 1 ? '' : 's'} awaiting approval`
                  }
                  icon={Wallet}
                  badge={financeReady ? 'Live' : 'Phase 11'}
                  tone={
                    financeReady && finPendingReq > 0
                      ? 'gold'
                      : financeReady
                        ? 'default'
                        : 'muted'
                  }
                />
              </Link>
            ) : (
              <KpiCard
                label="Finance & Expenses"
                value={'\u2014'}
                note="Locked by CEO permission"
                icon={Lock}
                badge="Locked"
                tone="muted"
              />
            )}
          </div>
        </section>

        {/* Row 3: Live Recharts */}
        <OverviewCharts
          staffByRole={staffByRole}
          intakeBreakdown={intakeBreakdown}
        />

        {/* Row 4: CEO Audit Feed OR Admin Permission Status */}
        {isCeo ? (
          <Card className="border-border">
            <CardHeader className="flex flex-row items-center justify-between gap-4 pb-3">
              <div>
                <CardTitle className="text-base">Recent Audit Activity</CardTitle>
                <p className="text-xs text-muted-foreground">
                  Latest immutable records from public.audit_logs.
                </p>
              </div>
              <Link
                href="/portal/audit-logs"
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-navy hover:text-brand-gold"
              >
                Full audit log
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </CardHeader>
            <CardContent>
              {recentLogs.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No audit events logged yet. Toggle an Admin permission or submit
                  a Site Supervisor field report to record your first entry.
                </p>
              ) : (
                <div className="divide-y divide-border text-sm">
                  {recentLogs.map((log) => (
                    <div
                      key={log.id}
                      className="flex flex-col justify-between gap-1 py-3 sm:flex-row sm:items-center"
                    >
                      <div className="space-y-0.5">
                        <p className="font-medium text-brand-navy">{log.action}</p>
                        <p className="text-xs text-muted-foreground">
                          {log.actor_id
                            ? (profileNameMap.get(log.actor_id) ?? log.actor_id)
                            : 'System'}{' '}
                          ({log.actor_role ?? 'system'}) &middot; {log.entity_type}
                        </p>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {formatNigeriaDateTime(log.created_at)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        ) : (
          <Card className="border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                Your CEO-Controlled Permission Status
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                Financial, document generator, procurement, and inventory controls are
                enabled independently by the CEO.
              </p>
            </CardHeader>
            <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {PERMISSION_CATALOG.map((perm) => {
                const granted = Boolean(permissions[perm.key]);
                return (
                  <div
                    key={perm.key}
                    className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-brand-navy">{perm.label}</span>
                    <span
                      className={
                        granted
                          ? 'rounded bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700'
                          : 'rounded bg-secondary px-1.5 py-0.5 font-medium text-muted-foreground'
                      }
                    >
                      {granted ? 'Enabled' : 'Locked'}
                    </span>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        )}

        {/* Row 5: Blueprint Module Roadmap */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              Portal Build Roadmap
            </h2>
            {isCeo ? (
              <Link
                href="/portal/audit-logs"
                className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-brand-navy"
              >
                <ScrollText className="size-3.5" aria-hidden="true" />
                Audit Logs Live
              </Link>
            ) : null}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {UPCOMING_MODULES.map((mod) => (
              <div
                key={mod.label}
                className="rounded-lg border border-border bg-white p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-brand-navy">{mod.label}</p>
                  <Badge variant="outline" className="text-[10px]">
                    {mod.phase}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{mod.detail}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </PortalShell>
  );
}

export default function PortalDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <LoadingState rows={5} />
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}