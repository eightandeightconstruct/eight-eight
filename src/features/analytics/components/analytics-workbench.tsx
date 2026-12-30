'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Briefcase,
  ClipboardList,
  Download,
  FileText,
  Package,
  Printer,
  Receipt,
  Search,
  Truck,
  Wallet,
} from 'lucide-react';
import {
  ExpenseBreakdownPie,
  MonthlyCashflowChart,
  ProjectBudgetChart,
} from '@/features/analytics/components/analytics-charts';
import {
  CHART_COLORS,
  DATE_PRESETS,
  downloadCsv,
  fillMonthlySeries,
  formatMonthKey,
  formatNgn,
  formatWatDate,
  formatWatDateTime,
  humanizeCode,
} from '@/lib/analytics-utils';
import type { AnalyticsSnapshot, DatePreset } from '@/types/analytics';

type TabKey = 'overview' | 'projects' | 'equipment' | 'operations' | 'ledger';

interface Props {
  snapshot: AnalyticsSnapshot;
  preset: DatePreset;
  periodLabel: string;
  selectedProjectId: string;
}

export function AnalyticsWorkbench({
  snapshot,
  preset,
  periodLabel,
  selectedProjectId,
}: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>('overview');
  const [expenseMode, setExpenseMode] = useState<'category' | 'source'>('category');
  const [customFrom, setCustomFrom] = useState(snapshot.meta.from_date ?? '');
  const [customTo, setCustomTo] = useState(snapshot.meta.to_date ?? '');
  const [ledgerSearch, setLedgerSearch] = useState('');

  const netCash = snapshot.finance.cash_in_ngn - snapshot.finance.cash_out_ngn;
  const marginPct =
    snapshot.finance.cash_in_ngn > 0
      ? (netCash / snapshot.finance.cash_in_ngn) * 100
      : null;

  const monthlySeries = useMemo(
    () =>
      fillMonthlySeries(
        snapshot.monthly_cashflow,
        snapshot.meta.from_date,
        snapshot.meta.to_date
      ),
    [snapshot.monthly_cashflow, snapshot.meta.from_date, snapshot.meta.to_date]
  );

  const expenseSlices = useMemo(() => {
    const raw =
      expenseMode === 'category'
        ? snapshot.expense_by_category.map((r) => ({
            name: r.category,
            paid: r.paid_ngn,
            committed: r.committed_ngn,
            count: r.tx_count,
          }))
        : snapshot.expense_by_source.map((r) => ({
            name: humanizeCode(r.source_module),
            paid: r.paid_ngn,
            committed: r.committed_ngn,
            count: r.tx_count,
          }));

    return raw.map((r, i) => ({
      name: r.name,
      value: r.paid,
      committed: r.committed,
      count: r.count,
      fill: CHART_COLORS[i % CHART_COLORS.length] ?? '#0f2342',
    }));
  }, [expenseMode, snapshot.expense_by_category, snapshot.expense_by_source]);

  const projectChartData = useMemo(
    () =>
      snapshot.project_profitability.slice(0, 8).map((p) => ({
        label: p.project_code,
        budget: p.budget_ngn,
        billed: p.billed_ngn,
        spent: p.cash_out_ngn,
      })),
    [snapshot.project_profitability]
  );

  const filteredTx = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    if (!q) return snapshot.transactions_export;
    return snapshot.transactions_export.filter((t) =>
      [
        t.tx_code,
        t.title,
        t.category,
        t.source_module,
        t.source_ref_code ?? '',
        t.counterparty ?? '',
        t.project_code ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [snapshot.transactions_export, ledgerSearch]);

  const selectedProjectLabel = useMemo(() => {
    if (!selectedProjectId) return 'All Projects';
    const found = snapshot.projects_lookup.find((p) => p.id === selectedProjectId);
    return found ? `${found.project_code} — ${found.name}` : 'Selected Project';
  }, [selectedProjectId, snapshot.projects_lookup]);

  function buildUrl(
    base: string,
    nextPreset: DatePreset,
    nextFrom: string | null,
    nextTo: string | null,
    nextProjectId: string
  ): string {
    const qs = new URLSearchParams();
    qs.set('preset', nextPreset);
    if (nextPreset === 'custom') {
      if (nextFrom) qs.set('from', nextFrom);
      if (nextTo) qs.set('to', nextTo);
    }
    if (nextProjectId) qs.set('projectId', nextProjectId);
    return `${base}?${qs.toString()}`;
  }

  function applyFilter(
    nextPreset: DatePreset,
    nextFrom: string | null = null,
    nextTo: string | null = null,
    nextProjectId: string = selectedProjectId
  ) {
    router.push(buildUrl('/portal/reports', nextPreset, nextFrom, nextTo, nextProjectId));
  }

  const printHref = buildUrl(
    '/portal/reports/print',
    preset,
    snapshot.meta.from_date,
    snapshot.meta.to_date,
    selectedProjectId
  );

  const fileSlug = `${preset}_${selectedProjectId ? 'project' : 'company'}_${snapshot.meta.today_wat}`;

  function exportSummaryCsv() {
    const rows: Array<Array<string | number>> = [
      ['Metric', 'Value', 'Notes'],
      ['Period', periodLabel, `${snapshot.meta.from_date ?? 'Beginning'} to ${snapshot.meta.to_date ?? 'Present'}`],
      ['Scope', selectedProjectLabel, ''],
      ['Cash In (NGN)', snapshot.finance.cash_in_ngn, `${snapshot.finance.paid_tx_count} total paid txns`],
      ['Cash Out (NGN)', snapshot.finance.cash_out_ngn, ''],
      ['Net Cash Position (NGN)', netCash, marginPct !== null ? `${marginPct.toFixed(1)}% margin` : 'N/A'],
      ['Committed Expenses (NGN)', snapshot.finance.committed_expense_ngn, `${snapshot.finance.pending_tx_count} pending txns`],
      ['Billed Invoices in Period (NGN)', snapshot.billing.billed_period_ngn, `${snapshot.billing.issued_invoices_count} issued`],
      ['Open Receivables All-Time (NGN)', snapshot.billing.open_receivables_ngn, `${snapshot.billing.overdue_invoices_count} overdue`],
      ['Receipts Issued (NGN)', snapshot.billing.receipts_issued_ngn, `${snapshot.billing.receipts_issued_count} receipts`],
      ['Quotations Value (NGN)', snapshot.billing.quotes_total_ngn, `${snapshot.billing.quotes_converted_count}/${snapshot.billing.quotes_count} converted`],
      ['Equipment Fleet Value (NGN)', snapshot.equipment.total_purchase_ngn, `${snapshot.equipment.total_active} active assets`],
      ['Equipment Maintenance Period (NGN)', snapshot.equipment.period_maint_ngn, `${snapshot.equipment.period_downtime_hours} hrs downtime`],
      ['Equipment Mobilization Period (NGN)', snapshot.equipment.period_mob_ngn, ''],
      ['', '', ''],
      ['Expense Category', 'Paid (NGN)', 'Committed (NGN)'],
      ...snapshot.expense_by_category.map((r) => [r.category, r.paid_ngn, r.committed_ngn]),
      ['', '', ''],
      ['Expense Source Module', 'Paid (NGN)', 'Committed (NGN)'],
      ...snapshot.expense_by_source.map((r) => [humanizeCode(r.source_module), r.paid_ngn, r.committed_ngn]),
    ];
    downloadCsv(`eightandeight_executive_summary_${fileSlug}.csv`, ['Section / Metric', 'Primary', 'Secondary / Notes'], rows);
  }

  function exportCashflowCsv() {
    downloadCsv(
      `eightandeight_cashflow_${fileSlug}.csv`,
      ['Month', 'Cash In (NGN)', 'Cash Out (NGN)', 'Net (NGN)'],
      monthlySeries.map((m) => [formatMonthKey(m.monthKey), m.income, m.expense, m.net])
    );
  }

  function exportProjectsCsv() {
    const rows: Array<Array<string | number | null>> = [
      ...snapshot.project_profitability.map((p) => [
        p.project_code,
        p.name,
        p.client_name ?? '',
        humanizeCode(p.status),
        p.budget_ngn,
        p.billed_ngn,
        p.open_receivable_ngn,
        p.cash_in_ngn,
        p.cash_out_ngn,
        p.committed_ngn,
        p.cash_in_ngn - p.cash_out_ngn,
      ]),
      [
        'OVERHEAD',
        'Unassigned / Company Overhead',
        '',
        '—',
        0,
        snapshot.overhead.billed_ngn,
        snapshot.overhead.open_receivable_ngn,
        snapshot.overhead.cash_in_ngn,
        snapshot.overhead.cash_out_ngn,
        snapshot.overhead.committed_ngn,
        snapshot.overhead.cash_in_ngn - snapshot.overhead.cash_out_ngn,
      ],
    ];
    downloadCsv(
      `eightandeight_projects_${fileSlug}.csv`,
      ['Code', 'Project', 'Client', 'Status', 'Budget (NGN)', 'Billed (NGN)', 'Open Receivable (NGN)', 'Cash In (NGN)', 'Cash Out (NGN)', 'Committed (NGN)', 'Net Cash (NGN)'],
      rows
    );
  }

  function exportEquipmentCsv() {
    downloadCsv(
      `eightandeight_equipment_${fileSlug}.csv`,
      ['Asset Code', 'Asset Name', 'Category', 'Status', 'Purchase Cost (NGN)', 'Period Maint (NGN)', 'Lifetime Maint (NGN)', 'Period Mobilization (NGN)', 'Lifetime Total Cost (NGN)', 'Period Downtime (hrs)', 'Needs Attention'],
      snapshot.equipment.assets.map((a) => [
        a.asset_code,
        a.name,
        humanizeCode(a.category),
        humanizeCode(a.status),
        a.purchase_cost_ngn,
        a.period_maint_ngn,
        a.lifetime_maint_ngn,
        a.period_mob_ngn,
        a.purchase_cost_ngn + a.lifetime_maint_ngn + a.lifetime_mob_ngn,
        a.period_downtime_hours,
        a.needs_attention ? 'Yes' : 'No',
      ])
    );
  }

  function exportTransactionsCsv() {
    downloadCsv(
      `eightandeight_ledger_${fileSlug}.csv`,
      ['TX Code', 'Date', 'Direction', 'Status', 'Category', 'Source Tag', 'Ref Code', 'Title', 'Counterparty', 'Method', 'Reference', 'Project', 'Amount (NGN)'],
      snapshot.transactions_export.map((t) => [
        t.tx_code,
        t.effective_date,
        t.direction,
        humanizeCode(t.status),
        t.category,
        humanizeCode(t.source_module),
        t.source_ref_code ?? '',
        t.title,
        t.counterparty ?? '',
        t.payment_method ? humanizeCode(t.payment_method) : '',
        t.payment_reference ?? '',
        t.project_code ?? 'Overhead',
        t.amount_ngn,
      ])
    );
  }

  function exportInvoicesCsv() {
    downloadCsv(
      `eightandeight_invoices_${fileSlug}.csv`,
      ['Invoice Code', 'Status', 'Title', 'Client', 'Project', 'Issue Date', 'Due Date', 'Total (NGN)', 'Paid (NGN)', 'Balance Due (NGN)'],
      snapshot.invoices_export.map((i) => [
        i.invoice_code,
        humanizeCode(i.status),
        i.title,
        i.client_name ?? '',
        i.project_code ?? '',
        i.issue_date,
        i.due_date ?? '',
        i.total_ngn,
        i.amount_paid_ngn,
        i.balance_due_ngn,
      ])
    );
  }

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: 'overview', label: 'Overview & Cashflow' },
    { key: 'projects', label: `Projects (${snapshot.project_profitability.length})` },
    { key: 'equipment', label: `Equipment (${snapshot.equipment.total_active})` },
    { key: 'operations', label: 'Ops, Docs & Supply' },
    { key: 'ledger', label: `Ledger & Invoices (${snapshot.transactions_export.length})` },
  ];

  const totalPaidExpenses = expenseSlices.reduce((s, r) => s + r.value, 0);

  return (
    <div className="space-y-5">
      {/* Filters & Export Toolbar */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {DATE_PRESETS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => {
                  if (p.key === 'custom') {
                    applyFilter('custom', customFrom || snapshot.meta.today_wat, customTo || snapshot.meta.today_wat);
                  } else {
                    applyFilter(p.key);
                  }
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  preset === p.key
                    ? 'bg-[#0f2342] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedProjectId}
              onChange={(e) =>
                applyFilter(preset, snapshot.meta.from_date, snapshot.meta.to_date, e.target.value)
              }
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
            >
              <option value="">All Projects (incl. Overhead)</option>
              {snapshot.projects_lookup.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.project_code} — {p.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={exportSummaryCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="size-3.5" />
              Summary CSV
            </button>

            <Link
              href={printHref}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f2342] px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Printer className="size-3.5" />
              Print Pack
            </Link>
          </div>
        </div>

        {preset === 'custom' ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              applyFilter('custom', customFrom || null, customTo || null, selectedProjectId);
            }}
            className="flex flex-wrap items-end gap-3 border-t border-slate-100 pt-3"
          >
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">From (WAT)</label>
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">To (WAT)</label>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Apply Range
            </button>
          </form>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
          <span className="flex flex-wrap items-center gap-2">
            <span>
              Showing <strong className="text-slate-700">{periodLabel}</strong> · Scope:{' '}
              <strong className="text-slate-700">{selectedProjectLabel}</strong>
            </span>
            {preset !== 'all_time' ? (
              <button
                type="button"
                onClick={() => applyFilter('all_time')}
                className="font-semibold text-sky-700 hover:underline"
              >
                Switch to All Time to match Finance
              </button>
            ) : (
              <span className="font-medium text-emerald-700">
                {selectedProjectId
                  ? 'Matches project Finance ledger'
                  : 'Matches all-time Finance ledger'}
              </span>
            )}
          </span>
          <span>Updated {formatWatDateTime(snapshot.meta.generated_at)} WAT</span>
        </div>
      </div>

      {/* Primary KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl bg-[#0f2342] p-5 text-white shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-300">
            <span>Net Cash Position</span>
            <Wallet className="size-4 text-amber-400" />
          </div>
          <p className="mt-3 text-2xl font-bold tabular-nums">{formatNgn(netCash)}</p>
          <p className="mt-1 text-xs text-slate-300">
            {marginPct !== null
              ? `${marginPct.toFixed(1)}% net margin on paid inflows`
              : 'No paid inflows in period'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <span>Cash In (Paid)</span>
            <ArrowUpRight className="size-4 text-emerald-600" />
          </div>
          <p className="mt-3 text-2xl font-bold tabular-nums text-emerald-700">
            {formatNgn(snapshot.finance.cash_in_ngn)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Billed: {formatNgn(snapshot.billing.billed_period_ngn)} ({snapshot.billing.issued_invoices_count} inv)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <span>Cash Out (Paid)</span>
            <ArrowDownRight className="size-4 text-red-600" />
          </div>
          <p className="mt-3 text-2xl font-bold tabular-nums text-red-700">
            {formatNgn(snapshot.finance.cash_out_ngn)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Committed: {formatNgn(snapshot.finance.committed_expense_ngn)} ({snapshot.finance.pending_tx_count} pending)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <span>Open Receivables</span>
            <Receipt className="size-4 text-sky-600" />
          </div>
          <p className="mt-3 text-2xl font-bold tabular-nums text-slate-900">
            {formatNgn(snapshot.billing.open_receivables_ngn)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {snapshot.billing.open_invoices_count} unpaid all-time ·{' '}
            <span className={snapshot.billing.overdue_invoices_count > 0 ? 'font-semibold text-red-600' : ''}>
              {snapshot.billing.overdue_invoices_count} overdue
            </span>
          </p>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              tab === t.key
                ? 'bg-[#0f2342] text-white'
                : 'bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB: OVERVIEW */}
      {tab === 'overview' ? (
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <BarChart3 className="size-4 text-slate-600" />
                    Monthly Cashflow (Paid)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Actual inflows vs. outflows by payment date (WAT).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={exportCashflowCsv}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="size-3" />
                  CSV
                </button>
              </div>
              <MonthlyCashflowChart data={monthlySeries} />
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Expense Breakdown</h2>
                  <p className="text-xs text-slate-500">Paid spend share.</p>
                </div>
                <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setExpenseMode('category')}
                    className={`rounded-md px-2 py-1 ${
                      expenseMode === 'category' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    Category
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpenseMode('source')}
                    className={`rounded-md px-2 py-1 ${
                      expenseMode === 'source' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    Parent Tag
                  </button>
                </div>
              </div>
              <ExpenseBreakdownPie data={expenseSlices} />
              {expenseSlices.length > 0 ? (
                <div className="mt-3 max-h-40 space-y-1.5 overflow-y-auto text-xs">
                  {expenseSlices.map((s) => {
                    const pct = totalPaidExpenses > 0 ? (s.value / totalPaidExpenses) * 100 : 0;
                    return (
                      <div key={s.name} className="flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-2 truncate text-slate-700">
                          <span
                            className="inline-block size-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: s.fill }}
                          />
                          <span className="truncate">{s.name}</span>
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums text-slate-900">
                          {formatNgn(s.value)}{' '}
                          <span className="font-normal text-slate-400">({pct.toFixed(0)}%)</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </div>

          {/* Commercial & Request Funnel */}
          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Billing & Quotes (Period)
              </h3>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-600">Receipts Issued</dt>
                  <dd className="font-semibold tabular-nums text-slate-900">
                    {formatNgn(snapshot.billing.receipts_issued_ngn)} ({snapshot.billing.receipts_issued_count})
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">Draft Invoices</dt>
                  <dd className="font-semibold text-slate-900">{snapshot.billing.draft_invoices_count}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">Quotations Value</dt>
                  <dd className="font-semibold tabular-nums text-slate-900">
                    {formatNgn(snapshot.billing.quotes_total_ngn)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">Quote Conversion</dt>
                  <dd className="font-semibold text-slate-900">
                    {snapshot.billing.quotes_converted_count} / {snapshot.billing.quotes_count}
                    {snapshot.billing.quotes_count > 0
                      ? ` (${Math.round((snapshot.billing.quotes_converted_count / snapshot.billing.quotes_count) * 100)}%)`
                      : ''}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">Voided Ledger Entries</dt>
                  <dd className="font-semibold tabular-nums text-slate-500">
                    {snapshot.finance.voided_tx_count} ({formatNgn(snapshot.finance.voided_total_ngn)})
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Expense Requests (Period)
              </h3>
              {snapshot.expense_requests.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">No expense requests in this range.</p>
              ) : (
                <div className="mt-3 space-y-2 text-xs">
                  {snapshot.expense_requests.map((er) => (
                    <div key={er.status} className="flex items-center justify-between">
                      <span className="text-slate-700">
                        {humanizeCode(er.status)}{' '}
                        <span className="text-slate-400">({er.req_count})</span>
                      </span>
                      <span className="font-semibold tabular-nums text-slate-900">
                        {formatNgn(er.total_ngn)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Committed Spend by Source
              </h3>
              {snapshot.expense_by_source.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">No expenses recorded in this range.</p>
              ) : (
                <div className="mt-3 space-y-2 text-xs">
                  {snapshot.expense_by_source.map((es) => (
                    <div key={es.source_module} className="flex items-center justify-between gap-2">
                      <span className="truncate text-slate-700">{humanizeCode(es.source_module)}</span>
                      <span className="shrink-0 text-right tabular-nums">
                        <strong className="text-slate-900">{formatNgn(es.paid_ngn)}</strong>
                        {es.committed_ngn > 0 ? (
                          <span className="ml-1 text-[10px] text-amber-700">
                            +{formatNgn(es.committed_ngn)} pend.
                          </span>
                        ) : null}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB: PROJECTS */}
      {tab === 'projects' ? (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Briefcase className="size-4 text-slate-600" />
                  Budget vs. Billed vs. Spend (Top Projects)
                </h2>
                <p className="text-xs text-slate-500">
                  Compare contract budgets against period invoices and paid expenses.
                </p>
              </div>
              <button
                type="button"
                onClick={exportProjectsCsv}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="size-3" />
                Export Projects CSV
              </button>
            </div>
            <ProjectBudgetChart data={projectChartData} />
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Project</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Budget</th>
                    <th className="px-4 py-3 text-right">Billed (Period)</th>
                    <th className="px-4 py-3 text-right">Open Receivable</th>
                    <th className="px-4 py-3 text-right">Cash In</th>
                    <th className="px-4 py-3 text-right">Cash Out</th>
                    <th className="px-4 py-3 text-right">Committed</th>
                    <th className="px-4 py-3 text-right">Net Cash</th>
                    <th className="px-4 py-3 text-right">Budget Used</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {snapshot.project_profitability.map((p) => {
                    const net = p.cash_in_ngn - p.cash_out_ngn;
                    const usedPct =
                      p.budget_ngn > 0
                        ? ((p.cash_out_ngn + p.committed_ngn) / p.budget_ngn) * 100
                        : null;
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="font-mono text-[11px] text-slate-500">{p.project_code}</div>
                          <div className="font-semibold text-slate-900">{p.name}</div>
                          {p.client_name ? (
                            <div className="text-[11px] text-slate-500">{p.client_name}</div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                            {humanizeCode(p.status)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                          {formatNgn(p.budget_ngn)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                          {formatNgn(p.billed_ngn)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                          {formatNgn(p.open_receivable_ngn)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-emerald-700">
                          {formatNgn(p.cash_in_ngn)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-red-700">
                          {formatNgn(p.cash_out_ngn)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-amber-700">
                          {formatNgn(p.committed_ngn)}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-bold tabular-nums ${
                            net >= 0 ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {formatNgn(net)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                          {usedPct !== null ? `${usedPct.toFixed(1)}%` : '—'}
                        </td>
                      </tr>
                    );
                  })}

                  {/* Unassigned Overhead Reconciliation Row */}
                  {!selectedProjectId ? (
                    <tr className="bg-slate-50 font-medium">
                      <td className="px-4 py-3">
                        <div className="font-mono text-[11px] text-slate-500">OVERHEAD</div>
                        <div className="font-semibold text-slate-800">Unassigned / Company Overhead</div>
                      </td>
                      <td className="px-4 py-3 text-slate-400">—</td>
                      <td className="px-4 py-3 text-right text-slate-400">—</td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                        {formatNgn(snapshot.overhead.billed_ngn)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                        {formatNgn(snapshot.overhead.open_receivable_ngn)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-emerald-700">
                        {formatNgn(snapshot.overhead.cash_in_ngn)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-red-700">
                        {formatNgn(snapshot.overhead.cash_out_ngn)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-amber-700">
                        {formatNgn(snapshot.overhead.committed_ngn)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-bold tabular-nums ${
                          snapshot.overhead.cash_in_ngn - snapshot.overhead.cash_out_ngn >= 0
                            ? 'text-emerald-700'
                            : 'text-red-700'
                        }`}
                      >
                        {formatNgn(snapshot.overhead.cash_in_ngn - snapshot.overhead.cash_out_ngn)}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-400">—</td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB: EQUIPMENT */}
      {tab === 'equipment' ? (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Active Fleet Book Cost
              </p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
                {formatNgn(snapshot.equipment.total_purchase_ngn)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {snapshot.equipment.total_active} active asset{snapshot.equipment.total_active === 1 ? '' : 's'}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Maintenance (Period)
              </p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-amber-700">
                {formatNgn(snapshot.equipment.period_maint_ngn)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Lifetime: {formatNgn(snapshot.equipment.lifetime_maint_ngn)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Mobilization & Downtime
              </p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
                {formatNgn(snapshot.equipment.period_mob_ngn)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {snapshot.equipment.period_downtime_hours.toFixed(1)} hrs downtime in period
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Compliance / Service ≤30d
              </p>
              <p
                className={`mt-2 text-2xl font-bold tabular-nums ${
                  snapshot.equipment.needs_attention_count > 0 ? 'text-red-700' : 'text-emerald-700'
                }`}
              >
                {snapshot.equipment.needs_attention_count}
              </p>
              <p className="mt-1 text-xs text-slate-500">Assets needing attention</p>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Truck className="size-4 text-slate-600" />
                Fleet Cost & Compliance Breakdown
              </h2>
              <button
                type="button"
                onClick={exportEquipmentCsv}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="size-3" />
                Export Equipment CSV
              </button>
            </div>
            {snapshot.equipment.assets.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-slate-500">No active equipment found.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-4 py-3">Asset</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Purchase Cost</th>
                      <th className="px-4 py-3 text-right">Maint. (Period)</th>
                      <th className="px-4 py-3 text-right">Mob. (Period)</th>
                      <th className="px-4 py-3 text-right">Total Lifetime Cost</th>
                      <th className="px-4 py-3 text-right">Downtime</th>
                      <th className="px-4 py-3">Compliance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {snapshot.equipment.assets.map((a) => (
                      <tr key={a.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="font-mono text-[11px] text-slate-500">{a.asset_code}</div>
                          <div className="font-semibold text-slate-900">{a.name}</div>
                          <div className="text-[11px] text-slate-500">{humanizeCode(a.category)}</div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                            {humanizeCode(a.status)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-800">
                          {formatNgn(a.purchase_cost_ngn)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-amber-700">
                          {formatNgn(a.period_maint_ngn)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                          {formatNgn(a.period_mob_ngn)}
                        </td>
                        <td className="px-4 py-3 text-right font-bold tabular-nums text-slate-900">
                          {formatNgn(a.purchase_cost_ngn + a.lifetime_maint_ngn + a.lifetime_mob_ngn)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-600">
                          {a.period_downtime_hours.toFixed(1)} hrs
                        </td>
                        <td className="px-4 py-3">
                          {a.needs_attention ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-800">
                              <AlertTriangle className="size-3" />
                              Due ≤30d
                            </span>
                          ) : (
                            <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                              OK
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* TAB: OPERATIONS, DOCS & SUPPLY */}
      {tab === 'operations' ? (
        <div className="space-y-5">
          {selectedProjectId ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
              Note: Work Assignments and Site Reports are shown company-wide because those records are linked by department/assignment rather than project. Documents and Purchase Orders reflect your selected project filter.
            </div>
          ) : null}

          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <ClipboardList className="size-4" />
                  Work Assignments
                </h3>
                <Link href="/portal/assignments" className="text-[11px] font-semibold text-sky-700 hover:underline">
                  Open
                </Link>
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
                {snapshot.operations.assignments_total}
              </p>
              <p className="text-xs text-slate-500">
                Overdue open (all-time):{' '}
                <strong className={snapshot.operations.assignments_overdue_open > 0 ? 'text-red-600' : 'text-emerald-700'}>
                  {snapshot.operations.assignments_overdue_open}
                </strong>
              </p>
              <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs">
                {snapshot.operations.assignments_by_status.length === 0 ? (
                  <p className="text-slate-400">None in this range.</p>
                ) : (
                  snapshot.operations.assignments_by_status.map((s) => (
                    <div key={s.status} className="flex justify-between">
                      <span className="text-slate-600">{humanizeCode(s.status)}</span>
                      <span className="font-semibold text-slate-900">{s.cnt}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <FileText className="size-4" />
                  Site Reports
                </h3>
                <Link href="/portal/field-reports" className="text-[11px] font-semibold text-sky-700 hover:underline">
                  Open
                </Link>
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
                {snapshot.operations.site_reports_total}
              </p>
              <p className="text-xs text-slate-500">
                Total reported headcount: <strong>{snapshot.operations.site_reports_headcount}</strong>
              </p>
              <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs">
                {snapshot.operations.site_reports_by_status.length === 0 ? (
                  <p className="text-slate-400">None in this range.</p>
                ) : (
                  snapshot.operations.site_reports_by_status.map((s) => (
                    <div key={s.status} className="flex justify-between">
                      <span className="text-slate-600">{humanizeCode(s.status)}</span>
                      <span className="font-semibold text-slate-900">{s.cnt}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <Package className="size-4" />
                  Supply Snapshot (Light)
                </h3>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                Lightweight preview until Procurement & Inventory rollout is revisited.
              </p>
              <dl className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-600">Active POs (Period)</dt>
                  <dd className="font-semibold text-slate-900">{snapshot.supply.active_po_count}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">PO Value (Period)</dt>
                  <dd className="font-semibold tabular-nums text-slate-900">{formatNgn(snapshot.supply.po_total_ngn)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">PO Balance Due</dt>
                  <dd className="font-semibold tabular-nums text-amber-700">{formatNgn(snapshot.supply.po_balance_due_ngn)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">Active SKUs / Low Stock</dt>
                  <dd className="font-semibold text-slate-900">
                    {snapshot.supply.active_sku_count} / {snapshot.supply.low_stock_count}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">Stock Valuation</dt>
                  <dd className="font-semibold tabular-nums text-slate-900">{formatNgn(snapshot.supply.stock_value_ngn)}</dd>
                </div>
              </dl>
            </div>
          </div>

          {/* Documents Compliance Panel */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Company Documents Vault Health</h2>
                <p className="text-xs text-slate-500">
                  {snapshot.documents.active_count} active · {snapshot.documents.archived_count} archived ·{' '}
                  <span className="font-semibold text-amber-700">{snapshot.documents.expiring_soon_count} expiring ≤30d</span> ·{' '}
                  <span className="font-semibold text-red-700">{snapshot.documents.expired_count} expired</span>
                </p>
              </div>
              <Link
                href="/portal/documents"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Open Vault
              </Link>
            </div>

            {snapshot.documents.expiring_rows.length === 0 ? (
              <p className="mt-4 text-xs text-emerald-700">No active documents expired or expiring within 30 days.</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-3 py-2">Code</th>
                      <th className="px-3 py-2">Title</th>
                      <th className="px-3 py-2">Category</th>
                      <th className="px-3 py-2">Expiry Date</th>
                      <th className="px-3 py-2">State</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {snapshot.documents.expiring_rows.map((d) => {
                      const isExpired = d.expiry_date < snapshot.meta.today_wat;
                      return (
                        <tr key={d.id}>
                          <td className="px-3 py-2 font-mono text-[11px] text-slate-500">{d.doc_code}</td>
                          <td className="px-3 py-2 font-semibold text-slate-900">{d.title}</td>
                          <td className="px-3 py-2 text-slate-600">{humanizeCode(d.category)}</td>
                          <td className="px-3 py-2 text-slate-700">{formatWatDate(d.expiry_date)}</td>
                          <td className="px-3 py-2">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                isExpired
                                  ? 'border-red-200 bg-red-50 text-red-800'
                                  : 'border-amber-200 bg-amber-50 text-amber-800'
                              }`}
                            >
                              {isExpired ? 'Expired' : 'Expiring ≤30d'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* TAB: LEDGER & INVOICES */}
      {tab === 'ledger' ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="relative min-w-[240px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 size-3.5 text-slate-400" />
              <input
                type="text"
                value={ledgerSearch}
                onChange={(e) => setLedgerSearch(e.target.value)}
                placeholder="Filter period transactions by code, title, tag, payee, project..."
                className="w-full rounded-lg border border-slate-300 py-2 pl-8 pr-3 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={exportTransactionsCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="size-3.5" />
                Transactions CSV ({snapshot.transactions_export.length})
              </button>
              <button
                type="button"
                onClick={exportInvoicesCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="size-3.5" />
                Invoices CSV ({snapshot.invoices_export.length})
              </button>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[840px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">TX Code</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Title & Parent Tag</th>
                    <th className="px-4 py-3">Project</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTx.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                        No transactions match this filter.
                      </td>
                    </tr>
                  ) : (
                    filteredTx.map((t) => (
                      <tr key={t.tx_code} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600">{t.tx_code}</td>
                        <td className="px-4 py-2.5 text-slate-700">{formatWatDate(t.effective_date)}</td>
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-slate-900">{t.title}</div>
                          <div className="text-[11px] text-slate-500">
                            {t.category} · {humanizeCode(t.source_module)}
                            {t.source_ref_code ? ` · ${t.source_ref_code}` : ''}
                            {t.counterparty ? ` · ${t.counterparty}` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">{t.project_code ?? 'Overhead'}</td>
                        <td className="px-4 py-2.5">
                          <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                            {humanizeCode(t.status)}
                          </span>
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-semibold tabular-nums ${
                            t.status === 'voided'
                              ? 'text-slate-400 line-through'
                              : t.direction === 'income'
                                ? 'text-emerald-700'
                                : 'text-red-700'
                          }`}
                        >
                          {t.direction === 'income' ? '+' : '-'}
                          {formatNgn(t.amount_ngn)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {snapshot.transactions_export.length === 500 ? (
              <p className="border-t border-slate-100 px-4 py-2 text-[11px] text-slate-500">
                Showing the latest 500 transactions in this range. Narrow the date range to inspect earlier entries.
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}