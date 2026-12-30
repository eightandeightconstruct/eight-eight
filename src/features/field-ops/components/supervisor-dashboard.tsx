'use client';

import { useState, useSyncExternalStore, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  FolderKanban,
  HardHat,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  Plus,
  Receipt,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/shared/empty-state';
import {
  checkInTodayAction,
  checkOutTodayAction,
} from '@/features/field-ops/actions';
import type { FieldCheckInRow } from '@/types/field-ops';
import {
  SITE_REPORT_STATUS_LABELS,
  type SiteReportRow,
  type SiteReportStatus,
} from '@/types/site-reports';
import {
  formatNigeriaDate,
  formatNigeriaTime,
  getNigeriaTodayIso,
} from '@/lib/datetime';
import { cn } from '@/lib/utils';

const noopSubscribe = () => () => {};

function useTodayIso(): string {
  return useSyncExternalStore(
    noopSubscribe,
    () => getNigeriaTodayIso(),
    () => ''
  );
}

function statusBadgeClass(status: SiteReportStatus): string {
  switch (status) {
    case 'draft':
      return 'border-slate-300 bg-slate-100 text-slate-700';
    case 'submitted_for_review':
      return 'border-brand-gold/60 bg-brand-gold-soft text-brand-navy';
    case 'admin_verified':
      return 'border-indigo-200 bg-indigo-50 text-indigo-800';
    case 'approved':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'returned':
      return 'border-red-200 bg-red-50 text-red-700';
  }
}

export function SupervisorDashboard({
  fullName,
  checkIns,
  reports,
  setupRequired,
  reportsReady = true,
  assignmentsReady = false,
  assignments = [],
  projectsReady = false,
  projects = [],
  expensesReady = false,
  expenseRequests = [],
}: {
  fullName: string;
  checkIns: FieldCheckInRow[];
  reports: SiteReportRow[];
  setupRequired: boolean;
  reportsReady?: boolean;
  assignmentsReady?: boolean;
  assignments?: { id: string; status: string; target_date: string }[];
  projectsReady?: boolean;
  projects?: { id: string; status: string }[];
  expensesReady?: boolean;
  expenseRequests?: { id: string; status: string }[];
}) {
  const router = useRouter();
  const todayIso = useTodayIso();
  const activeProjectsCount = projects.filter((p) => p.status === 'active').length;
  const completedProjectsCount = projects.filter((p) => p.status === 'completed').length;
  const pendingExpCount = expenseRequests.filter((e) => e.status === 'submitted').length;
  const approvedUnpaidExpCount = expenseRequests.filter((e) => e.status === 'approved').length;

  const [siteLocation, setSiteLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const todayCheckIn = todayIso
    ? checkIns.find((row) => row.work_date === todayIso) ?? null
    : null;

  const draftCount = reports.filter((r) => r.status === 'draft').length;
  const awaitingAdminCount = reports.filter(
    (r) => r.status === 'submitted_for_review'
  ).length;
  const pendingCeoCount = reports.filter(
    (r) => r.status === 'admin_verified'
  ).length;
  const inReviewCount = awaitingAdminCount + pendingCeoCount;
  const returnedCount = reports.filter((r) => r.status === 'returned').length;
  const approvedCount = reports.filter((r) => r.status === 'approved').length;

  const todayAssignmentsCount = assignments.filter(
    (a) => (!todayIso || a.target_date === todayIso) && a.status !== 'cancelled'
  ).length;
  const openAssignmentsCount = assignments.filter(
    (a) =>
      a.status === 'assigned' ||
      a.status === 'in_progress' ||
      a.status === 'returned'
  ).length;
  const awaitingAdminAssignmentsCount = assignments.filter(
    (a) => a.status === 'submitted_for_review'
  ).length;
  const pendingCeoAssignmentsCount = assignments.filter(
    (a) => a.status === 'admin_verified'
  ).length;
  const approvedAssignmentsCount = assignments.filter(
    (a) => a.status === 'completed'
  ).length;

  async function handleCheckIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!todayIso) return;
    if (siteLocation.trim().length < 2) {
      toast.error('Enter the site name or location before checking in.');
      return;
    }

    setSubmitting(true);
    const result = await checkInTodayAction({
      workDate: todayIso,
      siteLocation,
      notes,
    });
    setSubmitting(false);

    if (!result.ok) {
      toast.error(result.error ?? 'Could not check in.');
      return;
    }

    toast.success('Checked in for today.');
    setSiteLocation('');
    setNotes('');
    router.refresh();
  }

  async function handleCheckOut() {
    if (!todayCheckIn) return;
    setSubmitting(true);
    const result = await checkOutTodayAction({
      checkInId: todayCheckIn.id,
      notes: notes.trim() ? notes : undefined,
    });
    setSubmitting(false);

    if (!result.ok) {
      toast.error(result.error ?? 'Could not check out.');
      return;
    }

    toast.success('Checked out. Shift recorded.');
    setNotes('');
    router.refresh();
  }

  if (setupRequired) {
    return (
      <Card className="border-amber-300 bg-amber-50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-amber-900">
            <AlertTriangle className="size-5" aria-hidden="true" />
            Phase 05 Database Migration Required
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-amber-900">
          <p>
            Run{' '}
            <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">
              supabase/migrations/20261229000003_phase05_site_supervisor.sql
            </code>{' '}
            in your Supabase SQL Editor, then refresh this page to enable live
            daily check-ins.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Mobile-first Hero Banner */}
      <Card className="border-brand-navy bg-brand-navy text-white">
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-gold">
              <HardHat className="size-4" aria-hidden="true" />
              <span>Field Operations</span>
              {todayIso ? <span className="text-slate-300">&middot; {todayIso}</span> : null}
            </div>
            <h1 className="font-heading text-2xl font-extrabold tracking-tight text-white">
              Welcome, {fullName}
            </h1>
            <p className="text-sm text-slate-300">
              Log attendance, capture site photos or videos, and submit daily
              reports for Admin verification and CEO approval.
            </p>
          </div>
          <Link
            href="/portal/field-reports"
            className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-md bg-brand-gold px-5 text-sm font-bold text-brand-navy transition-colors hover:bg-brand-gold/90"
          >
            <Plus className="size-4" aria-hidden="true" />
            New Site Report
          </Link>
        </CardContent>
      </Card>

      {/* Daily Check-In / Check-Out */}
      <Card className="border-border">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="size-4 text-brand-navy" aria-hidden="true" />
            Today&apos;s Site Check-In
          </CardTitle>
        </CardHeader>
        <CardContent>
          {todayCheckIn ? (
            <div className="space-y-4">
              <div className="grid gap-3 rounded-lg border border-border bg-secondary/40 p-4 text-sm sm:grid-cols-3">
                <div>
                  <p className="text-xs text-muted-foreground">Site Location</p>
                  <p className="mt-0.5 flex items-center gap-1.5 font-semibold text-brand-navy">
                    <MapPin className="size-3.5 text-brand-gold" aria-hidden="true" />
                    {todayCheckIn.site_location}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Checked In</p>
                  <p className="mt-0.5 font-semibold text-emerald-700">
                    {formatNigeriaTime(todayCheckIn.checked_in_at)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Checked Out</p>
                  <p className="mt-0.5 font-semibold text-brand-navy">
                    {todayCheckIn.checked_out_at
                      ? formatNigeriaTime(todayCheckIn.checked_out_at)
                      : 'On site'}
                  </p>
                </div>
              </div>

              {!todayCheckIn.checked_out_at ? (
                <div className="flex flex-col gap-3 sm:flex-row">
                  <input
                    type="text"
                    maxLength={500}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional end-of-shift note"
                    className="h-11 flex-1 rounded-md border border-input bg-white px-3 text-sm text-brand-navy focus:border-brand-navy focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleCheckOut()}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-brand-navy bg-white px-5 text-sm font-semibold text-brand-navy hover:bg-secondary disabled:opacity-50"
                  >
                    {submitting ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <LogOut className="size-4" aria-hidden="true" />
                    )}
                    Check Out
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="size-4" aria-hidden="true" />
                  Shift completed for {todayCheckIn.work_date}.
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleCheckIn} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={160}
                  value={siteLocation}
                  onChange={(e) => setSiteLocation(e.target.value)}
                  placeholder="Current site name / location"
                  aria-label="Current site name or location"
                  className="h-11 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy focus:border-brand-navy focus:outline-none"
                />
                <input
                  type="text"
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional morning note"
                  aria-label="Optional morning note"
                  className="h-11 w-full rounded-md border border-input bg-white px-3 text-sm text-brand-navy focus:border-brand-navy focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={submitting || !todayIso}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-brand-navy px-5 text-sm font-semibold text-white hover:bg-brand-navy-light disabled:opacity-50 sm:w-auto"
              >
                {submitting ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <LogIn className="size-4" aria-hidden="true" />
                )}
                Check In for Today
              </button>
            </form>
          )}
        </CardContent>
      </Card>

      {/* Live Report Counts (Phase 08 site_reports) */}
      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-brand-gold">
          Your Live Site Report Status
        </h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          <KpiCard
            label="Drafts"
            value={reportsReady ? draftCount : '\u2014'}
            note={reportsReady ? 'Finish & attach proof' : 'Run Phase 08 migration'}
            icon={ClipboardList}
            badge={reportsReady ? 'Live' : 'Phase 08'}
            tone={reportsReady ? 'default' : 'muted'}
          />
          <KpiCard
            label="In Review"
            value={reportsReady ? inReviewCount : '\u2014'}
            note={
              reportsReady
                ? `${awaitingAdminCount} Admin \u2022 ${pendingCeoCount} CEO`
                : 'Run Phase 08 migration'
            }
            icon={Clock}
            tone={
              reportsReady
                ? inReviewCount > 0
                  ? 'gold'
                  : 'default'
                : 'muted'
            }
            badge={reportsReady ? 'Live' : 'Phase 08'}
          />
          <KpiCard
            label="Returned"
            value={reportsReady ? returnedCount : '\u2014'}
            note={reportsReady ? 'Needs update' : 'Run Phase 08 migration'}
            icon={AlertTriangle}
            badge={reportsReady ? 'Live' : 'Phase 08'}
            tone={reportsReady ? 'default' : 'muted'}
          />
          <KpiCard
            label="Approved"
            value={reportsReady ? approvedCount : '\u2014'}
            note={reportsReady ? 'Approved site reports' : 'Run Phase 08 migration'}
            icon={CheckCircle2}
            badge={reportsReady ? 'Live' : 'Phase 08'}
            tone={reportsReady ? 'default' : 'muted'}
          />
        </div>
      </section>

      {/* Upcoming Modules (Zero Fake Data) */}
      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          Scheduled Field Modules
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Link href="/portal/assignments" className="block">
            <KpiCard
              label="Today's Assigned Targets"
              value={assignmentsReady ? todayAssignmentsCount : '\u2014'}
              note={
                assignmentsReady
                  ? `${openAssignmentsCount} open total`
                  : 'Run Phase 07 migration'
              }
              icon={ClipboardList}
              badge={assignmentsReady ? 'Live' : 'Phase 07'}
              tone={assignmentsReady ? 'default' : 'muted'}
            />
          </Link>
          <Link href="/portal/assignments" className="block">
            <KpiCard
              label="Approved Assignments"
              value={assignmentsReady ? approvedAssignmentsCount : '\u2014'}
              note={
                assignmentsReady
                  ? awaitingAdminAssignmentsCount + pendingCeoAssignmentsCount > 0
                    ? `${awaitingAdminAssignmentsCount} Admin \u2022 ${pendingCeoAssignmentsCount} CEO pending`
                    : 'CEO approved & closed'
                  : 'Run Phase 07 migration'
              }
              icon={CheckCircle2}
              badge={assignmentsReady ? 'Live' : 'Phase 07'}
              tone={assignmentsReady ? 'default' : 'muted'}
            />
          </Link>
          <Link href="/portal/projects" className="block">
            <KpiCard
              label="Assigned Projects"
              value={projectsReady ? projects.length : '\u2014'}
              note={
                projectsReady
                  ? `${activeProjectsCount} active \u2022 ${completedProjectsCount} completed`
                  : 'Run Phase 09 migration'
              }
              icon={FolderKanban}
              badge={projectsReady ? 'Live' : 'Phase 09'}
              tone={projectsReady ? 'default' : 'muted'}
            />
          </Link>
          <Link href="/portal/expenses" className="block">
            <KpiCard
              label="Expense Requests"
              value={expensesReady ? expenseRequests.length : '\u2014'}
              note={
                expensesReady
                  ? `${pendingExpCount} awaiting \u2022 ${approvedUnpaidExpCount} approved unpaid`
                  : 'Run Phase 11 migration'
              }
              icon={Receipt}
              badge={expensesReady ? 'Live' : 'Phase 11'}
              tone={
                expensesReady && pendingExpCount > 0
                  ? 'gold'
                  : expensesReady
                    ? 'default'
                    : 'muted'
              }
            />
          </Link>
        </div>
      </section>

      {/* Recent Site Reports */}
      <Card className="border-border">
        <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
          <CardTitle className="text-base">Recent Site Reports</CardTitle>
          <Link
            href="/portal/field-reports"
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand-navy hover:text-brand-gold"
          >
            Open workspace
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </CardHeader>
        <CardContent>
          {!reportsReady ? (
            <p className="py-4 text-sm text-amber-800">
              Run the Phase 08 migration in Supabase SQL Editor to enable daily
              site reports here.
            </p>
          ) : reports.length === 0 ? (
            <EmptyState
              icon={<HardHat className="size-5" aria-hidden="true" />}
              title="No site reports submitted yet"
              description="Tap New Site Report above to log completed work, attach site photos or videos, and submit to Admin."
            />
          ) : (
            <div className="divide-y divide-border">
              {reports.slice(0, 6).map((report) => (
                <Link
                  key={report.id}
                  href={`/portal/field-reports/${report.id}`}
                  className="flex flex-col gap-1.5 py-3 transition-colors hover:bg-secondary/40 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-muted-foreground">
                        {report.report_code}
                      </span>
                      <p className="truncate text-sm font-semibold text-brand-navy">
                        {report.title}
                      </p>
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {formatNigeriaDate(report.report_date)} &middot;{' '}
                      {report.site_location} &middot; {report.headcount}{' '}
                      worker{report.headcount === 1 ? '' : 's'} &middot;{' '}
                      {report.work_completed_summary}
                    </p>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      'w-fit shrink-0 text-[11px] font-semibold',
                      statusBadgeClass(report.status)
                    )}
                  >
                    {SITE_REPORT_STATUS_LABELS[report.status]}
                  </Badge>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Mandatory Approval Chain Reminder */}
      <div className="flex items-start gap-3 rounded-lg border border-brand-gold/40 bg-brand-gold-soft/50 p-4 text-xs text-brand-navy">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p className="leading-relaxed">
          <span className="font-bold">Mandatory Review Flow:</span> Reports you
          submit route to{' '}
          <span className="font-semibold">Admin Verification</span> first before
          escalating to{' '}
          <span className="font-semibold">CEO Final Approval</span>. Submitted
          reports lock automatically unless returned for corrections.
        </p>
      </div>
    </div>
  );
}