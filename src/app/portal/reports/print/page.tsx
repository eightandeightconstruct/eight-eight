import Link from 'next/link';
import { ArrowLeft, Lock } from 'lucide-react';
import { PrintReportButton } from '@/features/analytics/components/print-report-button';
import {
  formatNgn,
  formatWatDateTime,
  humanizeCode,
  isValidUuid,
  normalizeSnapshot,
  resolvePresetRange,
  todayWatIso,
} from '@/lib/analytics-utils';
import { requireRoleForPage } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import type { CompanyPrintHeader } from '@/types/analytics';

export const instant = false;

function singleParam(val: string | string[] | undefined): string | undefined {
  if (typeof val === 'string') return val.trim() || undefined;
  if (Array.isArray(val) && typeof val[0] === 'string') return val[0].trim() || undefined;
  return undefined;
}

export default async function PrintReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireRoleForPage(['CEO', 'ADMIN']);
  const { profile, permissions } = session;
  const isCeo = profile.role_code === 'CEO';
  if (!isCeo && !permissions['finance.view_reports']) {
    return (
      <div className="mx-auto max-w-2xl p-8">
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          <Lock className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="font-semibold">Permission denied</p>
            <p className="mt-1 text-xs">finance.view_reports is required to print executive reports.</p>
          </div>
        </div>
      </div>
    );
  }

  const sp = await searchParams;
  const todayIso = todayWatIso();
  const range = resolvePresetRange(
    singleParam(sp.preset),
    singleParam(sp.from),
    singleParam(sp.to),
    todayIso
  );
  const rawProject = singleParam(sp.projectId);
  const projectId = isValidUuid(rawProject) ? rawProject : null;

  const supabase = await createClient();
  const [rpcRes, headerRes] = await Promise.all([
    supabase.rpc('get_analytics_snapshot', {
      p_from_date: range.fromDate,
      p_to_date: range.toDate,
      p_project_id: projectId,
    }),
    supabase
      .from('company_billing_settings')
      .select('company_name, tagline, rc_number, tax_id, address, phone, email, website')
      .limit(1)
      .maybeSingle(),
  ]);

  const backQs = new URLSearchParams({ preset: range.preset });
  if (range.preset === 'custom') {
    if (range.fromDate) backQs.set('from', range.fromDate);
    if (range.toDate) backQs.set('to', range.toDate);
  }
  if (projectId) backQs.set('projectId', projectId);

  if (rpcRes.error) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-8 text-sm">
        <Link href={`/portal/reports?${backQs.toString()}`} className="inline-flex items-center gap-1 text-sky-700 hover:underline">
          <ArrowLeft className="size-4" />
          Back to Analytics & Reports
        </Link>
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-900">
          Could not generate report pack: {rpcRes.error.message}
        </div>
      </div>
    );
  }

  const snap = normalizeSnapshot(rpcRes.data);
  const header = (headerRes.data as CompanyPrintHeader | null) ?? {
    company_name: 'Eight & Eight Construction',
    tagline: null,
    rc_number: null,
    tax_id: null,
    address: null,
    phone: null,
    email: null,
    website: null,
  };
  const netCash = snap.finance.cash_in_ngn - snap.finance.cash_out_ngn;
  const projectLabel = projectId
    ? snap.projects_lookup.find((p) => p.id === projectId)?.name ?? 'Selected Project'
    : 'All Projects (incl. Company Overhead)';

  return (
    <div className="min-h-screen bg-slate-100 py-6 print:bg-white print:py-0">
      <div className="mx-auto max-w-4xl space-y-4 px-4 print:max-w-none print:px-0">
        {/* Toolbar (hidden on print) */}
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs print:hidden">
          <Link
            href={`/portal/reports?${backQs.toString()}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900"
          >
            <ArrowLeft className="size-3.5" />
            Back to Analytics & Reports
          </Link>
          <PrintReportButton />
        </div>

        {/* Printable Document */}
        <article className="space-y-6 rounded-2xl border border-slate-200 bg-white p-8 shadow-sm print:rounded-none print:border-0 print:p-4 print:shadow-none">
          <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#0f2342] pb-4">
            <div>
              <h1 className="text-xl font-bold text-[#0f2342]">{header.company_name}</h1>
              {header.tagline ? <p className="text-xs text-slate-600">{header.tagline}</p> : null}
              <p className="mt-1 text-[11px] text-slate-500">
                {[header.rc_number ? `RC: ${header.rc_number}` : null, header.tax_id ? `TIN: ${header.tax_id}` : null, header.phone, header.email]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {header.address ? <p className="text-[11px] text-slate-500">{header.address}</p> : null}
            </div>
            <div className="text-right text-xs">
              <p className="font-bold uppercase tracking-wider text-[#0f2342]">Executive Report Pack</p>
              <p className="mt-1 text-slate-700">Period: <strong>{range.label}</strong></p>
              <p className="text-slate-700">Scope: <strong>{projectLabel}</strong></p>
              <p className="mt-1 text-[11px] text-slate-500">
                Generated {formatWatDateTime(snap.meta.generated_at)} WAT
                <br />
                Prepared for {profile.full_name} ({profile.role_code})
              </p>
            </div>
          </header>

          {/* Financial Snapshot */}
          <section className="space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">1. Financial Summary</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[10px] font-semibold uppercase text-slate-500">Cash In (Paid)</p>
                <p className="mt-1 text-sm font-bold tabular-nums text-emerald-700">{formatNgn(snap.finance.cash_in_ngn)}</p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[10px] font-semibold uppercase text-slate-500">Cash Out (Paid)</p>
                <p className="mt-1 text-sm font-bold tabular-nums text-red-700">{formatNgn(snap.finance.cash_out_ngn)}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-[10px] font-semibold uppercase text-slate-500">Net Cash Position</p>
                <p className="mt-1 text-sm font-bold tabular-nums text-[#0f2342]">{formatNgn(netCash)}</p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <p className="text-[10px] font-semibold uppercase text-slate-500">Committed / Pending</p>
                <p className="mt-1 text-sm font-bold tabular-nums text-amber-700">{formatNgn(snap.finance.committed_expense_ngn)}</p>
              </div>
            </div>
            <p className="text-[11px] text-slate-600">
              Billed in Period: <strong>{formatNgn(snap.billing.billed_period_ngn)}</strong> ({snap.billing.issued_invoices_count} invoices) ·
              Open Receivables (all-time): <strong>{formatNgn(snap.billing.open_receivables_ngn)}</strong> ({snap.billing.overdue_invoices_count} overdue) ·
              Receipts Issued: <strong>{formatNgn(snap.billing.receipts_issued_ngn)}</strong>
            </p>
          </section>

          {/* Project Profitability */}
          <section className="space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">2. Project Profitability</h2>
            <table className="w-full border-collapse text-left text-[11px]">
              <thead>
                <tr className="border-y border-slate-300 bg-slate-50 font-bold text-slate-700">
                  <th className="px-2 py-1.5">Project</th>
                  <th className="px-2 py-1.5 text-right">Budget</th>
                  <th className="px-2 py-1.5 text-right">Billed</th>
                  <th className="px-2 py-1.5 text-right">Cash In</th>
                  <th className="px-2 py-1.5 text-right">Cash Out</th>
                  <th className="px-2 py-1.5 text-right">Net Cash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {snap.project_profitability.map((p) => (
                  <tr key={p.id}>
                    <td className="px-2 py-1.5"><strong>{p.project_code}</strong> — {p.name}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{formatNgn(p.budget_ngn)}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{formatNgn(p.billed_ngn)}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{formatNgn(p.cash_in_ngn)}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{formatNgn(p.cash_out_ngn)}</td>
                    <td className="px-2 py-1.5 text-right font-bold tabular-nums">{formatNgn(p.cash_in_ngn - p.cash_out_ngn)}</td>
                  </tr>
                ))}
                {!projectId ? (
                  <tr className="bg-slate-50 font-medium">
                    <td className="px-2 py-1.5"><strong>OVERHEAD</strong> — Unassigned</td>
                    <td className="px-2 py-1.5 text-right">—</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{formatNgn(snap.overhead.billed_ngn)}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{formatNgn(snap.overhead.cash_in_ngn)}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{formatNgn(snap.overhead.cash_out_ngn)}</td>
                    <td className="px-2 py-1.5 text-right font-bold tabular-nums">{formatNgn(snap.overhead.cash_in_ngn - snap.overhead.cash_out_ngn)}</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </section>

          {/* Expense Breakdown */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">3. Expenses by Category</h2>
              <table className="w-full border-collapse text-left text-[11px]">
                <thead>
                  <tr className="border-y border-slate-300 bg-slate-50 font-bold text-slate-700">
                    <th className="px-2 py-1">Category</th>
                    <th className="px-2 py-1 text-right">Paid</th>
                    <th className="px-2 py-1 text-right">Pending</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {snap.expense_by_category.map((r) => (
                    <tr key={r.category}>
                      <td className="px-2 py-1">{r.category}</td>
                      <td className="px-2 py-1 text-right tabular-nums">{formatNgn(r.paid_ngn)}</td>
                      <td className="px-2 py-1 text-right tabular-nums">{formatNgn(r.committed_ngn)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">4. Expenses by Parent Tag</h2>
              <table className="w-full border-collapse text-left text-[11px]">
                <thead>
                  <tr className="border-y border-slate-300 bg-slate-50 font-bold text-slate-700">
                    <th className="px-2 py-1">Source Module</th>
                    <th className="px-2 py-1 text-right">Paid</th>
                    <th className="px-2 py-1 text-right">Pending</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {snap.expense_by_source.map((r) => (
                    <tr key={r.source_module}>
                      <td className="px-2 py-1">{humanizeCode(r.source_module)}</td>
                      <td className="px-2 py-1 text-right tabular-nums">{formatNgn(r.paid_ngn)}</td>
                      <td className="px-2 py-1 text-right tabular-nums">{formatNgn(r.committed_ngn)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Equipment & Ops */}
          <section className="space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">5. Fleet, Operations & Compliance</h2>
            <div className="grid grid-cols-2 gap-3 text-[11px] sm:grid-cols-4">
              <div className="rounded border border-slate-200 p-2.5">
                <p className="text-slate-500">Active Fleet Cost</p>
                <p className="mt-0.5 font-bold tabular-nums">{formatNgn(snap.equipment.total_purchase_ngn)}</p>
                <p className="text-slate-500">{snap.equipment.total_active} assets</p>
              </div>
              <div className="rounded border border-slate-200 p-2.5">
                <p className="text-slate-500">Maint. (Period)</p>
                <p className="mt-0.5 font-bold tabular-nums">{formatNgn(snap.equipment.period_maint_ngn)}</p>
                <p className="text-slate-500">{snap.equipment.period_downtime_hours.toFixed(1)} hrs down</p>
              </div>
              <div className="rounded border border-slate-200 p-2.5">
                <p className="text-slate-500">Assignments / Site Reports</p>
                <p className="mt-0.5 font-bold">{snap.operations.assignments_total} / {snap.operations.site_reports_total}</p>
                <p className="text-slate-500">{snap.operations.assignments_overdue_open} overdue open</p>
              </div>
              <div className="rounded border border-slate-200 p-2.5">
                <p className="text-slate-500">Documents Health</p>
                <p className="mt-0.5 font-bold">{snap.documents.active_count} active</p>
                <p className="text-slate-500">{snap.documents.expired_count} expired · {snap.documents.expiring_soon_count} ≤30d</p>
              </div>
            </div>
          </section>

          <footer className="border-t border-slate-200 pt-3 text-[10px] text-slate-500">
            Internal management report generated from live Eight & Eight portal records. Confidential.
          </footer>
        </article>
      </div>
    </div>
  );
}