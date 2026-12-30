export type DatePreset =
  | 'this_month'
  | 'last_30'
  | 'this_quarter'
  | 'this_year'
  | 'all_time'
  | 'custom';

export interface AnalyticsMeta {
  today_wat: string;
  from_date: string | null;
  to_date: string | null;
  project_id: string | null;
  generated_at: string;
}

export interface AnalyticsProjectLookup {
  id: string;
  project_code: string;
  name: string;
  status: string;
}

export interface AnalyticsFinanceSummary {
  cash_in_ngn: number;
  cash_out_ngn: number;
  committed_expense_ngn: number;
  pending_income_ngn: number;
  paid_tx_count: number;
  pending_tx_count: number;
  voided_tx_count: number;
  voided_total_ngn: number;
}

export interface AnalyticsMonthlyRow {
  month_key: string;
  income_ngn: number;
  expense_ngn: number;
  tx_count: number;
}

export interface AnalyticsCategoryBreakdownRow {
  category: string;
  paid_ngn: number;
  committed_ngn: number;
  tx_count: number;
}

export interface AnalyticsSourceBreakdownRow {
  source_module: string;
  paid_ngn: number;
  committed_ngn: number;
  tx_count: number;
}

export interface AnalyticsBillingSummary {
  billed_period_ngn: number;
  invoice_collected_period_ngn: number;
  issued_invoices_count: number;
  draft_invoices_count: number;
  open_receivables_ngn: number;
  open_invoices_count: number;
  overdue_receivables_ngn: number;
  overdue_invoices_count: number;
  receipts_issued_ngn: number;
  receipts_issued_count: number;
  quotes_count: number;
  quotes_converted_count: number;
  quotes_total_ngn: number;
}

export interface AnalyticsExpenseRequestRow {
  status: string;
  req_count: number;
  total_ngn: number;
}

export interface AnalyticsProjectRow {
  id: string;
  project_code: string;
  name: string;
  client_name: string | null;
  status: string;
  budget_ngn: number;
  billed_ngn: number;
  invoiced_paid_ngn: number;
  open_receivable_ngn: number;
  cash_in_ngn: number;
  cash_out_ngn: number;
  committed_ngn: number;
}

export interface AnalyticsOverheadRow {
  cash_in_ngn: number;
  cash_out_ngn: number;
  committed_ngn: number;
  billed_ngn: number;
  invoiced_paid_ngn: number;
  open_receivable_ngn: number;
}

export interface AnalyticsStatusCount {
  status: string;
  cnt: number;
}

export interface AnalyticsEquipmentAssetRow {
  id: string;
  asset_code: string;
  name: string;
  category: string;
  status: string;
  purchase_cost_ngn: number;
  period_maint_ngn: number;
  lifetime_maint_ngn: number;
  period_downtime_hours: number;
  period_logs_count: number;
  period_mob_ngn: number;
  lifetime_mob_ngn: number;
  next_service_due_date: string | null;
  insurance_expiry_date: string | null;
  certification_expiry_date: string | null;
  needs_attention: boolean;
}

export interface AnalyticsEquipmentSummary {
  total_active: number;
  total_purchase_ngn: number;
  period_maint_ngn: number;
  lifetime_maint_ngn: number;
  period_mob_ngn: number;
  period_downtime_hours: number;
  needs_attention_count: number;
  by_status: AnalyticsStatusCount[];
  assets: AnalyticsEquipmentAssetRow[];
}

export interface AnalyticsOperationsSummary {
  assignments_total: number;
  assignments_overdue_open: number;
  assignments_by_status: AnalyticsStatusCount[];
  site_reports_total: number;
  site_reports_headcount: number;
  site_reports_by_status: AnalyticsStatusCount[];
}

export interface AnalyticsExpiringDocRow {
  id: string;
  doc_code: string;
  title: string;
  category: string;
  visibility: string;
  expiry_date: string;
}

export interface AnalyticsDocumentsSummary {
  active_count: number;
  archived_count: number;
  expired_count: number;
  expiring_soon_count: number;
  expiring_rows: AnalyticsExpiringDocRow[];
}

export interface AnalyticsSupplySummary {
  active_po_count: number;
  po_total_ngn: number;
  po_balance_due_ngn: number;
  active_sku_count: number;
  low_stock_count: number;
  stock_value_ngn: number;
}

export interface AnalyticsTxExportRow {
  tx_code: string;
  effective_date: string;
  direction: string;
  status: string;
  category: string;
  source_module: string;
  source_ref_code: string | null;
  title: string;
  counterparty: string | null;
  payment_method: string | null;
  payment_reference: string | null;
  project_code: string | null;
  amount_ngn: number;
}

export interface AnalyticsInvoiceExportRow {
  invoice_code: string;
  status: string;
  title: string;
  client_name: string | null;
  project_code: string | null;
  issue_date: string;
  due_date: string | null;
  total_ngn: number;
  amount_paid_ngn: number;
  balance_due_ngn: number;
}

export interface AnalyticsSnapshot {
  meta: AnalyticsMeta;
  projects_lookup: AnalyticsProjectLookup[];
  finance: AnalyticsFinanceSummary;
  monthly_cashflow: AnalyticsMonthlyRow[];
  expense_by_category: AnalyticsCategoryBreakdownRow[];
  expense_by_source: AnalyticsSourceBreakdownRow[];
  billing: AnalyticsBillingSummary;
  expense_requests: AnalyticsExpenseRequestRow[];
  project_profitability: AnalyticsProjectRow[];
  overhead: AnalyticsOverheadRow;
  equipment: AnalyticsEquipmentSummary;
  operations: AnalyticsOperationsSummary;
  documents: AnalyticsDocumentsSummary;
  supply: AnalyticsSupplySummary;
  transactions_export: AnalyticsTxExportRow[];
  invoices_export: AnalyticsInvoiceExportRow[];
}

export interface CompanyPrintHeader {
  company_name: string;
  tagline: string | null;
  rc_number: string | null;
  tax_id: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
}