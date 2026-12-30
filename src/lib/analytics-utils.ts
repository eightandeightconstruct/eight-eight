import type {
  AnalyticsMonthlyRow,
  AnalyticsSnapshot,
  DatePreset,
} from '@/types/analytics';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const DATE_PRESETS: ReadonlyArray<{ key: DatePreset; label: string }> = [
  { key: 'this_month', label: 'This Month' },
  { key: 'last_30', label: 'Last 30 Days' },
  { key: 'this_quarter', label: 'This Quarter' },
  { key: 'this_year', label: 'This Year' },
  { key: 'all_time', label: 'All Time' },
  { key: 'custom', label: 'Custom' },
];

export const CHART_COLORS = [
  '#0f2342',
  '#0284c7',
  '#059669',
  '#d97706',
  '#7c3aed',
  '#dc2626',
  '#0d9488',
  '#475569',
] as const;

export function todayWatIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function isValidIsoDate(val?: string | null): val is string {
  return typeof val === 'string' && ISO_DATE_RE.test(val.trim());
}

export function isValidUuid(val?: string | null): val is string {
  return typeof val === 'string' && UUID_RE.test(val.trim());
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function shiftIsoDays(iso: string, deltaDays: number): string {
  const [y = 1970, m = 1, d = 1] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function resolvePresetRange(
  presetInput: string | undefined,
  customFrom: string | undefined,
  customTo: string | undefined,
  todayIso: string
): {
  preset: DatePreset;
  fromDate: string | null;
  toDate: string | null;
  label: string;
} {
  const [y = 2026, m = 1] = todayIso.split('-').map(Number);
  const allowed = new Set<DatePreset>([
    'this_month',
    'last_30',
    'this_quarter',
    'this_year',
    'all_time',
    'custom',
  ]);
  const preset: DatePreset = allowed.has(presetInput as DatePreset)
    ? (presetInput as DatePreset)
    : 'all_time';

  if (preset === 'this_month') {
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return {
      preset,
      fromDate: `${y}-${pad2(m)}-01`,
      toDate: `${y}-${pad2(m)}-${pad2(lastDay)}`,
      label: `${formatMonthKey(`${y}-${pad2(m)}`)}`,
    };
  }
  if (preset === 'last_30') {
    const fromDate = shiftIsoDays(todayIso, -29);
    return {
      preset,
      fromDate,
      toDate: todayIso,
      label: `${formatWatDate(fromDate)} – ${formatWatDate(todayIso)}`,
    };
  }
  if (preset === 'this_quarter') {
    const qIndex = Math.floor((m - 1) / 3);
    const startM = qIndex * 3 + 1;
    const endM = startM + 2;
    const lastDay = new Date(Date.UTC(y, endM, 0)).getUTCDate();
    return {
      preset,
      fromDate: `${y}-${pad2(startM)}-01`,
      toDate: `${y}-${pad2(endM)}-${pad2(lastDay)}`,
      label: `Q${qIndex + 1} ${y}`,
    };
  }
  if (preset === 'all_time') {
    return {
      preset,
      fromDate: null,
      toDate: null,
      label: 'All Time',
    };
  }
  if (preset === 'custom') {
    let f = isValidIsoDate(customFrom) ? customFrom.trim() : null;
    let t = isValidIsoDate(customTo) ? customTo.trim() : null;
    if (f && t && f > t) {
      const tmp = f;
      f = t;
      t = tmp;
    }
    const label =
      f && t
        ? `${formatWatDate(f)} – ${formatWatDate(t)}`
        : f
          ? `From ${formatWatDate(f)}`
          : t
            ? `Up to ${formatWatDate(t)}`
            : 'All Time';
    return { preset, fromDate: f, toDate: t, label };
  }

  return {
    preset: 'this_year',
    fromDate: `${y}-01-01`,
    toDate: `${y}-12-31`,
    label: `FY ${y}`,
  };
}

export function formatNgn(amount: number | null | undefined): string {
  const safe = Number(amount ?? 0);
  if (!Number.isFinite(safe)) return '₦0.00';
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function formatNgnCompact(amount: number | null | undefined): string {
  const safe = Number(amount ?? 0);
  if (!Number.isFinite(safe)) return '₦0';
  const abs = Math.abs(safe);
  const sign = safe < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}₦${(abs / 1_000_000_000).toFixed(1)}B`;
  if (abs >= 1_000_000) return `${sign}₦${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}₦${(abs / 1_000).toFixed(0)}K`;
  return `${sign}₦${abs.toFixed(0)}`;
}

export function formatWatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return iso;
  const dt = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0)
  );
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}

export function formatWatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(dt);
}

export function formatMonthKey(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 15, 12, 0, 0));
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}

export function formatMonthShort(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 15, 12, 0, 0));
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos',
    month: 'short',
    year: '2-digit',
  }).format(dt);
}

export function humanizeCode(raw: string | null | undefined): string {
  if (!raw) return 'Other';
  const map: Record<string, string> = {
    manual: 'Direct / Manual Entry',
    equipment_purchase: 'Equipment Purchase',
    equipment_maintenance: 'Equipment Maintenance',
    equipment_assignment: 'Equipment Mobilization',
    equipment_mobilization: 'Equipment Mobilization',
    procurement_po: 'Procurement PO',
    purchase_order: 'Procurement PO',
    expense_request: 'Expense Request',
    invoice_payment: 'Invoice Payment',
    invoice: 'Invoice / Receipt',
    pending_approval: 'Pending Approval',
    partially_paid: 'Partially Paid',
    in_maintenance: 'In Maintenance',
    out_of_service: 'Out of Service',
    in_progress: 'In Progress',
    under_review: 'Under Review',
    changes_requested: 'Changes Requested',
  };
  const key = raw.trim().toLowerCase();
  if (map[key]) return map[key];
  return raw
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function fillMonthlySeries(
  rows: AnalyticsMonthlyRow[],
  fromDate: string | null,
  toDate: string | null
): Array<{ monthKey: string; label: string; income: number; expense: number; net: number }> {
  const byKey = new Map<string, AnalyticsMonthlyRow>();
  for (const r of rows) {
    byKey.set(r.month_key, {
      month_key: r.month_key,
      income_ngn: Number(r.income_ngn ?? 0),
      expense_ngn: Number(r.expense_ngn ?? 0),
      tx_count: Number(r.tx_count ?? 0),
    });
  }

  if (fromDate && toDate && isValidIsoDate(fromDate) && isValidIsoDate(toDate)) {
    const [fy = 2026, fm = 1] = fromDate.split('-').map(Number);
    const [ty = 2026, tm = 1] = toDate.split('-').map(Number);
    const monthsSpan = (ty - fy) * 12 + (tm - fm) + 1;
    if (monthsSpan > 0 && monthsSpan <= 18) {
      const out: Array<{ monthKey: string; label: string; income: number; expense: number; net: number }> = [];
      let y = fy;
      let m = fm;
      for (let i = 0; i < monthsSpan; i += 1) {
        const key = `${y}-${pad2(m)}`;
        const hit = byKey.get(key);
        const income = hit ? hit.income_ngn : 0;
        const expense = hit ? hit.expense_ngn : 0;
        out.push({
          monthKey: key,
          label: formatMonthShort(key),
          income,
          expense,
          net: income - expense,
        });
        m += 1;
        if (m > 12) {
          m = 1;
          y += 1;
        }
      }
      return out;
    }
  }

  return Array.from(byKey.values())
    .sort((a, b) => a.month_key.localeCompare(b.month_key))
    .map((r) => ({
      monthKey: r.month_key,
      label: formatMonthShort(r.month_key),
      income: r.income_ngn,
      expense: r.expense_ngn,
      net: r.income_ngn - r.expense_ngn,
    }));
}

export function normalizeSnapshot(raw: unknown): AnalyticsSnapshot {
  const obj = (raw ?? {}) as Partial<AnalyticsSnapshot>;
  const f = (obj.finance ?? {}) as Partial<AnalyticsSnapshot['finance']>;
  const b = (obj.billing ?? {}) as Partial<AnalyticsSnapshot['billing']>;
  const oh = (obj.overhead ?? {}) as Partial<AnalyticsSnapshot['overhead']>;
  const eq = (obj.equipment ?? {}) as Partial<AnalyticsSnapshot['equipment']>;
  const op = (obj.operations ?? {}) as Partial<AnalyticsSnapshot['operations']>;
  const dc = (obj.documents ?? {}) as Partial<AnalyticsSnapshot['documents']>;
  const sp = (obj.supply ?? {}) as Partial<AnalyticsSnapshot['supply']>;

  return {
    meta: {
      today_wat: obj.meta?.today_wat ?? todayWatIso(),
      from_date: obj.meta?.from_date ?? null,
      to_date: obj.meta?.to_date ?? null,
      project_id: obj.meta?.project_id ?? null,
      generated_at: obj.meta?.generated_at ?? new Date().toISOString(),
    },
    projects_lookup: Array.isArray(obj.projects_lookup) ? obj.projects_lookup : [],
    finance: {
      cash_in_ngn: Number(f.cash_in_ngn ?? 0),
      cash_out_ngn: Number(f.cash_out_ngn ?? 0),
      committed_expense_ngn: Number(f.committed_expense_ngn ?? 0),
      pending_income_ngn: Number(f.pending_income_ngn ?? 0),
      paid_tx_count: Number(f.paid_tx_count ?? 0),
      pending_tx_count: Number(f.pending_tx_count ?? 0),
      voided_tx_count: Number(f.voided_tx_count ?? 0),
      voided_total_ngn: Number(f.voided_total_ngn ?? 0),
    },
    monthly_cashflow: (Array.isArray(obj.monthly_cashflow) ? obj.monthly_cashflow : []).map((r) => ({
      month_key: r.month_key,
      income_ngn: Number(r.income_ngn ?? 0),
      expense_ngn: Number(r.expense_ngn ?? 0),
      tx_count: Number(r.tx_count ?? 0),
    })),
    expense_by_category: (Array.isArray(obj.expense_by_category) ? obj.expense_by_category : []).map((r) => ({
      category: r.category,
      paid_ngn: Number(r.paid_ngn ?? 0),
      committed_ngn: Number(r.committed_ngn ?? 0),
      tx_count: Number(r.tx_count ?? 0),
    })),
    expense_by_source: (Array.isArray(obj.expense_by_source) ? obj.expense_by_source : []).map((r) => ({
      source_module: r.source_module,
      paid_ngn: Number(r.paid_ngn ?? 0),
      committed_ngn: Number(r.committed_ngn ?? 0),
      tx_count: Number(r.tx_count ?? 0),
    })),
    billing: {
      billed_period_ngn: Number(b.billed_period_ngn ?? 0),
      invoice_collected_period_ngn: Number(b.invoice_collected_period_ngn ?? 0),
      issued_invoices_count: Number(b.issued_invoices_count ?? 0),
      draft_invoices_count: Number(b.draft_invoices_count ?? 0),
      open_receivables_ngn: Number(b.open_receivables_ngn ?? 0),
      open_invoices_count: Number(b.open_invoices_count ?? 0),
      overdue_receivables_ngn: Number(b.overdue_receivables_ngn ?? 0),
      overdue_invoices_count: Number(b.overdue_invoices_count ?? 0),
      receipts_issued_ngn: Number(b.receipts_issued_ngn ?? 0),
      receipts_issued_count: Number(b.receipts_issued_count ?? 0),
      quotes_count: Number(b.quotes_count ?? 0),
      quotes_converted_count: Number(b.quotes_converted_count ?? 0),
      quotes_total_ngn: Number(b.quotes_total_ngn ?? 0),
    },
    expense_requests: (Array.isArray(obj.expense_requests) ? obj.expense_requests : []).map((r) => ({
      status: r.status,
      req_count: Number(r.req_count ?? 0),
      total_ngn: Number(r.total_ngn ?? 0),
    })),
    project_profitability: (Array.isArray(obj.project_profitability) ? obj.project_profitability : []).map((p) => ({
      ...p,
      budget_ngn: Number(p.budget_ngn ?? 0),
      billed_ngn: Number(p.billed_ngn ?? 0),
      invoiced_paid_ngn: Number(p.invoiced_paid_ngn ?? 0),
      open_receivable_ngn: Number(p.open_receivable_ngn ?? 0),
      cash_in_ngn: Number(p.cash_in_ngn ?? 0),
      cash_out_ngn: Number(p.cash_out_ngn ?? 0),
      committed_ngn: Number(p.committed_ngn ?? 0),
    })),
    overhead: {
      cash_in_ngn: Number(oh.cash_in_ngn ?? 0),
      cash_out_ngn: Number(oh.cash_out_ngn ?? 0),
      committed_ngn: Number(oh.committed_ngn ?? 0),
      billed_ngn: Number(oh.billed_ngn ?? 0),
      invoiced_paid_ngn: Number(oh.invoiced_paid_ngn ?? 0),
      open_receivable_ngn: Number(oh.open_receivable_ngn ?? 0),
    },
    equipment: {
      total_active: Number(eq.total_active ?? 0),
      total_purchase_ngn: Number(eq.total_purchase_ngn ?? 0),
      period_maint_ngn: Number(eq.period_maint_ngn ?? 0),
      lifetime_maint_ngn: Number(eq.lifetime_maint_ngn ?? 0),
      period_mob_ngn: Number(eq.period_mob_ngn ?? 0),
      period_downtime_hours: Number(eq.period_downtime_hours ?? 0),
      needs_attention_count: Number(eq.needs_attention_count ?? 0),
      by_status: (Array.isArray(eq.by_status) ? eq.by_status : []).map((s) => ({
        status: s.status,
        cnt: Number(s.cnt ?? 0),
      })),
      assets: (Array.isArray(eq.assets) ? eq.assets : []).map((a) => ({
        ...a,
        purchase_cost_ngn: Number(a.purchase_cost_ngn ?? 0),
        period_maint_ngn: Number(a.period_maint_ngn ?? 0),
        lifetime_maint_ngn: Number(a.lifetime_maint_ngn ?? 0),
        period_downtime_hours: Number(a.period_downtime_hours ?? 0),
        period_logs_count: Number(a.period_logs_count ?? 0),
        period_mob_ngn: Number(a.period_mob_ngn ?? 0),
        lifetime_mob_ngn: Number(a.lifetime_mob_ngn ?? 0),
      })),
    },
    operations: {
      assignments_total: Number(op.assignments_total ?? 0),
      assignments_overdue_open: Number(op.assignments_overdue_open ?? 0),
      assignments_by_status: (Array.isArray(op.assignments_by_status) ? op.assignments_by_status : []).map((s) => ({
        status: s.status,
        cnt: Number(s.cnt ?? 0),
      })),
      site_reports_total: Number(op.site_reports_total ?? 0),
      site_reports_headcount: Number(op.site_reports_headcount ?? 0),
      site_reports_by_status: (Array.isArray(op.site_reports_by_status) ? op.site_reports_by_status : []).map((s) => ({
        status: s.status,
        cnt: Number(s.cnt ?? 0),
      })),
    },
    documents: {
      active_count: Number(dc.active_count ?? 0),
      archived_count: Number(dc.archived_count ?? 0),
      expired_count: Number(dc.expired_count ?? 0),
      expiring_soon_count: Number(dc.expiring_soon_count ?? 0),
      expiring_rows: Array.isArray(dc.expiring_rows) ? dc.expiring_rows : [],
    },
    supply: {
      active_po_count: Number(sp.active_po_count ?? 0),
      po_total_ngn: Number(sp.po_total_ngn ?? 0),
      po_balance_due_ngn: Number(sp.po_balance_due_ngn ?? 0),
      active_sku_count: Number(sp.active_sku_count ?? 0),
      low_stock_count: Number(sp.low_stock_count ?? 0),
      stock_value_ngn: Number(sp.stock_value_ngn ?? 0),
    },
    transactions_export: (Array.isArray(obj.transactions_export) ? obj.transactions_export : []).map((t) => ({
      ...t,
      amount_ngn: Number(t.amount_ngn ?? 0),
    })),
    invoices_export: (Array.isArray(obj.invoices_export) ? obj.invoices_export : []).map((i) => ({
      ...i,
      total_ngn: Number(i.total_ngn ?? 0),
      amount_paid_ngn: Number(i.amount_paid_ngn ?? 0),
      balance_due_ngn: Number(i.balance_due_ngn ?? 0),
    })),
  };
}

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCsv(
  fileName: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
): void {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  const csv = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}