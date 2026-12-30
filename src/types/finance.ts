import type { UserRole } from '@/types/roles';

export type TransactionDirection = 'income' | 'expense';

export type TransactionStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'authorised'
  | 'paid'
  | 'voided';

export type PaymentMethod =
  | 'bank_transfer'
  | 'cash'
  | 'pos'
  | 'cheque'
  | 'card'
  | 'other';

export type TransactionSourceModule =
  | 'equipment_purchase'
  | 'equipment_maintenance'
  | 'equipment_assignment'
  | 'procurement_po'
  | 'assignment_expense'
  | 'project_expense'
  | 'expense_request'
  | 'invoice_payment'
  | 'project_income'
  | 'general_expense'
  | 'general_income';

export type ExpenseRequestStatus =
  | 'draft'
  | 'submitted'
  | 'approved'
  | 'returned'
  | 'rejected'
  | 'paid'
  | 'cancelled';

export const TRANSACTION_STATUS_LABELS: Record<TransactionStatus, string> = {
  draft: 'Draft',
  pending_approval: 'Pending Approval',
  approved: 'Approved (Unpaid)',
  authorised: 'Authorised (Ready)',
  paid: 'Paid / Settled',
  voided: 'Voided',
};

export const TRANSACTION_SOURCE_MODULE_LABELS: Record<TransactionSourceModule, string> = {
  equipment_purchase: 'Equipment Purchase',
  equipment_maintenance: 'Equipment Maintenance',
  equipment_assignment: 'Equipment Mobilization',
  procurement_po: 'Procurement PO',
  assignment_expense: 'Field Assignment',
  project_expense: 'Project Expense',
  expense_request: 'Expense Request',
  invoice_payment: 'Invoice / Receipt',
  project_income: 'Project Income',
  general_expense: 'General Expense',
  general_income: 'General Income',
};

export const EXPENSE_REQUEST_STATUS_LABELS: Record<ExpenseRequestStatus, string> = {
  draft: 'Draft',
  submitted: 'Awaiting Approval',
  approved: 'Approved — Unpaid',
  returned: 'Returned',
  rejected: 'Rejected',
  paid: 'Disbursed / Paid',
  cancelled: 'Cancelled',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  bank_transfer: 'Bank Transfer',
  cash: 'Cash',
  pos: 'POS',
  cheque: 'Cheque',
  card: 'Corporate Card',
  other: 'Other',
};

export interface FinancialTransactionRow {
  id: string;
  tx_code: string;
  direction: TransactionDirection;
  status: TransactionStatus;
  category: string;
  title: string;
  description: string | null;
  amount_ngn: number | string;
  transaction_date: string;
  counterparty: string | null;
  payment_method: PaymentMethod | null;
  payment_reference: string | null;
  project_id: string | null;
  assignment_id?: string | null;
  equipment_id?: string | null;
  department_id: string | null;
  expense_request_id: string | null;
  source_module?: TransactionSourceModule | null;
  source_ref_code?: string | null;
  source_record_id?: string | null;
  receipt_path: string | null;
  receipt_name: string | null;
  created_by: string;
  prepared_at: string | null;
  approved_by: string | null;
  approved_at: string | null;
  approval_note: string | null;
  authorised_by: string | null;
  authorised_at: string | null;
  authorisation_note: string | null;
  paid_by: string | null;
  paid_at: string | null;
  paid_date: string | null;
  payment_note: string | null;
  voided_by: string | null;
  voided_at: string | null;
  void_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface FinancialTransactionView extends FinancialTransactionRow {
  creatorName: string;
  approverName: string | null;
  authoriserName: string | null;
  payerName: string | null;
  projectCode: string | null;
  projectName: string | null;
  assignmentTitle?: string | null;
  equipmentCode?: string | null;
  equipmentName?: string | null;
  departmentName: string | null;
  receiptSignedUrl: string | null;
}

export interface ExpenseRequestRow {
  id: string;
  request_code: string;
  title: string;
  category: string;
  description: string;
  amount_ngn: number | string;
  approved_amount_ngn: number | string | null;
  needed_by_date: string;
  project_id: string | null;
  assignment_id: string | null;
  department_id: string | null;
  payee_name: string | null;
  payment_details: string | null;
  receipt_path: string | null;
  receipt_name: string | null;
  status: ExpenseRequestStatus;
  requested_by: string;
  submitted_at: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  paid_by: string | null;
  paid_at: string | null;
  paid_date: string | null;
  payment_method: PaymentMethod | null;
  payment_reference: string | null;
  payment_note: string | null;
  linked_transaction_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExpenseRequestView extends ExpenseRequestRow {
  requesterName: string;
  reviewerName: string | null;
  payerName: string | null;
  projectCode: string | null;
  projectName: string | null;
  assignmentTitle: string | null;
  departmentName: string | null;
  receiptSignedUrl: string | null;
}

export interface FinanceHistoryRow {
  id: string;
  entity_type: 'transaction' | 'expense_request';
  entity_id: string;
  actor_id: string | null;
  actor_role: UserRole | null;
  action: string;
  from_status: string | null;
  to_status: string | null;
  note: string | null;
  created_at: string;
}

export interface ProjectFinanceSummary {
  budget_ngn: number;
  total_income_ngn: number;
  total_paid_expense_ngn: number;
  total_committed_expense_ngn: number;
  pending_requests_count: number;
  pending_requests_ngn: number;
  remaining_budget_ngn: number;
}