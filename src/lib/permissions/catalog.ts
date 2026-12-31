export const PERMISSION_KEYS = [
  'finance.view_dashboard',
  'finance.view_transactions',
  'finance.calculate',
  'finance.view_reports',
  'finance.prepare_transaction',
  'finance.record_expenses',
  'finance.record_transaction',
  'finance.manage_transactions',
  'finance.approve_expense_requests',
  'finance.approve_payments',
  'finance.authorise_payments',
  'finance.release_money',
  'documents.generate_invoices',
  'documents.generate_receipts',
  'documents.generate_quotations',
  'procurement.manage',
  'inventory.manage',
  'equipment.manage',
  'documents.manage',
  'website.manage_media',
] as const;

export type PermissionKey = (typeof PERMISSION_KEYS)[number];

export interface PermissionDefinition {
  key: PermissionKey;
  label: string;
  description: string;
  category:
    | 'Financial Visibility & Calculation'
    | 'Financial Operations & Controls'
    | 'Document Generators'
    | 'Operations & Supply';
  isFinancial: boolean;
}

export const PERMISSION_CATALOG: readonly PermissionDefinition[] = [
  {
    key: 'finance.view_dashboard',
    label: 'View Financial Dashboard',
    description: 'Access financial overview totals, KPIs, and performance charts.',
    category: 'Financial Visibility & Calculation',
    isFinancial: true,
  },
  {
    key: 'finance.view_transactions',
    label: 'View Transactions',
    description: 'View company and project financial transaction ledgers.',
    category: 'Financial Visibility & Calculation',
    isFinancial: true,
  },
  {
    key: 'finance.calculate',
    label: 'Calculate Finances',
    description: 'Run financial calculations, summaries, and reconciliations.',
    category: 'Financial Visibility & Calculation',
    isFinancial: true,
  },
  {
    key: 'finance.view_reports',
    label: 'View Financial Reports',
    description: 'Access and export financial summary and profitability reports.',
    category: 'Financial Visibility & Calculation',
    isFinancial: true,
  },
  {
    key: 'finance.prepare_transaction',
    label: 'Prepare Transactions',
    description: 'Draft transaction entries prior to formal recording or approval.',
    category: 'Financial Operations & Controls',
    isFinancial: true,
  },
  {
    key: 'finance.record_expenses',
    label: 'Record Expenses',
    description: 'Log operational and project expense entries.',
    category: 'Financial Operations & Controls',
    isFinancial: true,
  },
  {
    key: 'finance.record_transaction',
    label: 'Record Transactions',
    description: 'Commit actual paid/received financial transaction records.',
    category: 'Financial Operations & Controls',
    isFinancial: true,
  },
  {
    key: 'finance.manage_transactions',
    label: 'Manage Transactions',
    description: 'Edit metadata and organize transaction records within audit rules.',
    category: 'Financial Operations & Controls',
    isFinancial: true,
  },
  {
    key: 'finance.approve_expense_requests',
    label: 'Approve Expense Requests',
    description: 'Approve or reject expense requests submitted by Site Supervisors.',
    category: 'Financial Operations & Controls',
    isFinancial: true,
  },
  {
    key: 'finance.approve_payments',
    label: 'Approve Payments',
    description: 'Approve pending transactions or payments (does not release funds).',
    category: 'Financial Operations & Controls',
    isFinancial: true,
  },
  {
    key: 'finance.authorise_payments',
    label: 'Authorise Payments',
    description: 'Authorise approved payments for execution (separate from release).',
    category: 'Financial Operations & Controls',
    isFinancial: true,
  },
  {
    key: 'finance.release_money',
    label: 'Release Money',
    description: 'Execute or confirm disbursement of authorised company funds.',
    category: 'Financial Operations & Controls',
    isFinancial: true,
  },
  {
    key: 'documents.generate_invoices',
    label: 'Generate Invoices',
    description: 'Create, issue, and export client invoices.',
    category: 'Document Generators',
    isFinancial: true,
  },
  {
    key: 'documents.generate_receipts',
    label: 'Generate Receipts',
    description: 'Generate payment receipts linked to actual recorded payments.',
    category: 'Document Generators',
    isFinancial: true,
  },
  {
    key: 'documents.generate_quotations',
    label: 'Generate Quotations',
    description: 'Prepare and issue formal project quotations.',
    category: 'Document Generators',
    isFinancial: true,
  },
  {
    key: 'procurement.manage',
    label: 'Manage Procurement',
    description: 'Manage suppliers, purchase requests, and purchase orders.',
    category: 'Operations & Supply',
    isFinancial: false,
  },
  {
    key: 'inventory.manage',
    label: 'Manage Inventory',
    description: 'Manage material stock levels, allocations, and transfers.',
    category: 'Operations & Supply',
    isFinancial: false,
  },
  {
    key: 'equipment.manage',
    label: 'Manage Equipment',
    description: 'Manage equipment assets, site checkouts/returns, meter readings, and maintenance logs.',
    category: 'Operations & Supply',
    isFinancial: false,
  },
  {
    key: 'documents.manage',
    label: 'Manage Documents',
    description: 'Upload, organize, version, and archive company and project vault documents.',
    category: 'Operations & Supply',
    isFinancial: false,
  },
  {
    key: 'website.manage_media',
    label: 'Manage Website Media',
    description: 'Upload, edit, publish, hide, delete, and assign public website photos and videos.',
    category: 'Operations & Supply',
    isFinancial: false,
  },
] as const;

export const PERMISSION_CATEGORIES = [
  'Financial Visibility & Calculation',
  'Financial Operations & Controls',
  'Document Generators',
  'Operations & Supply',
] as const;

export function buildEmptyPermissionMap(defaultValue = false): Record<PermissionKey, boolean> {
  const map = {} as Record<PermissionKey, boolean>;
  for (const key of PERMISSION_KEYS) {
    map[key] = defaultValue;
  }
  return map;
}

export function getPermissionLabel(key: string): string {
  const found = PERMISSION_CATALOG.find((item) => item.key === key);
  return found ? found.label : key;
}