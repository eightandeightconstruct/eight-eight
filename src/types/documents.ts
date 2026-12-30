import type { PaymentMethod } from '@/types/finance';
import type { UserRole } from '@/types/roles';

export type QuotationStatus =
  | 'draft'
  | 'sent'
  | 'accepted'
  | 'declined'
  | 'expired'
  | 'converted'
  | 'cancelled';

export type InvoiceStatus =
  | 'draft'
  | 'issued'
  | 'partially_paid'
  | 'paid'
  | 'voided';

export type ReceiptStatus = 'issued' | 'voided';

export const QUOTATION_STATUS_LABELS: Record<QuotationStatus, string> = {
  draft: 'Draft',
  sent: 'Sent',
  accepted: 'Accepted',
  declined: 'Declined',
  expired: 'Expired',
  converted: 'Converted to Invoice',
  cancelled: 'Cancelled',
};

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  draft: 'Draft (CEO Issue Pending)',
  issued: 'Issued — Unpaid',
  partially_paid: 'Partially Paid',
  paid: 'Paid in Full',
  voided: 'Voided',
};

export const RECEIPT_STATUS_LABELS: Record<ReceiptStatus, string> = {
  issued: 'Issued',
  voided: 'Voided',
};

export interface CompanyBillingSettingsRow {
  id: number;
  company_name: string;
  tagline: string | null;
  rc_number: string | null;
  tax_id: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  bank_name: string | null;
  account_name: string | null;
  account_number: string | null;
  sort_code: string | null;
  default_currency: string;
  default_vat_rate: number | string;
  default_payment_terms: string | null;
  default_footer_note: string | null;
  default_signatory_name: string | null;
  default_signatory_title: string | null;
  updated_by: string | null;
  updated_at: string;
}

export interface DocumentLineItemInput {
  description: string;
  unit: string;
  quantity: number;
  unitPriceNgn: number;
}

export interface QuotationRow {
  id: string;
  quote_code: string;
  status: QuotationStatus;
  title: string;
  client_name: string;
  client_company: string | null;
  client_email: string | null;
  client_phone: string | null;
  client_address: string | null;
  project_id: string | null;
  quotation_request_id: string | null;
  issue_date: string;
  valid_until: string | null;
  currency: string;
  seller_name: string;
  seller_tagline: string | null;
  seller_rc_number: string | null;
  seller_tax_id: string | null;
  seller_address: string | null;
  seller_phone: string | null;
  seller_email: string | null;
  seller_website: string | null;
  bank_name: string | null;
  bank_account_name: string | null;
  bank_account_number: string | null;
  bank_sort_code: string | null;
  signatory_name: string | null;
  signatory_title: string | null;
  subtotal_ngn: number | string;
  discount_ngn: number | string;
  vat_rate: number | string;
  vat_ngn: number | string;
  total_ngn: number | string;
  terms_and_conditions: string | null;
  notes: string | null;
  converted_invoice_id: string | null;
  created_by: string;
  sent_by: string | null;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface QuotationItemRow {
  id: string;
  quotation_id: string;
  sort_order: number;
  description: string;
  unit: string;
  quantity: number | string;
  unit_price_ngn: number | string;
  line_total_ngn: number | string;
  created_at: string;
}

export interface QuotationView extends QuotationRow {
  items: QuotationItemRow[];
  projectCode: string | null;
  projectName: string | null;
  creatorName: string;
}

export interface InvoiceRow {
  id: string;
  invoice_code: string;
  status: InvoiceStatus;
  title: string;
  client_name: string;
  client_company: string | null;
  client_email: string | null;
  client_phone: string | null;
  client_address: string | null;
  project_id: string | null;
  quotation_id: string | null;
  issue_date: string;
  due_date: string | null;
  currency: string;
  seller_name: string;
  seller_tagline: string | null;
  seller_rc_number: string | null;
  seller_tax_id: string | null;
  seller_address: string | null;
  seller_phone: string | null;
  seller_email: string | null;
  seller_website: string | null;
  bank_name: string | null;
  bank_account_name: string | null;
  bank_account_number: string | null;
  bank_sort_code: string | null;
  signatory_name: string | null;
  signatory_title: string | null;
  subtotal_ngn: number | string;
  discount_ngn: number | string;
  vat_rate: number | string;
  vat_ngn: number | string;
  total_ngn: number | string;
  amount_paid_ngn: number | string;
  balance_due_ngn: number | string;
  payment_terms: string | null;
  notes: string | null;
  created_by: string;
  issued_by: string | null;
  issued_at: string | null;
  paid_at: string | null;
  voided_by: string | null;
  voided_at: string | null;
  void_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface InvoiceItemRow {
  id: string;
  invoice_id: string;
  sort_order: number;
  description: string;
  unit: string;
  quantity: number | string;
  unit_price_ngn: number | string;
  line_total_ngn: number | string;
  created_at: string;
}

export interface InvoicePaymentRow {
  id: string;
  invoice_id: string;
  transaction_id: string;
  amount_ngn: number | string;
  status: 'active' | 'voided';
  note: string | null;
  linked_by: string;
  created_at: string;
}

export interface InvoicePaymentView extends InvoicePaymentRow {
  txCode: string | null;
  txDate: string | null;
  paymentMethod: PaymentMethod | null;
  paymentReference: string | null;
  receiptId: string | null;
  receiptCode: string | null;
}

export interface InvoiceView extends InvoiceRow {
  items: InvoiceItemRow[];
  payments: InvoicePaymentView[];
  projectCode: string | null;
  projectName: string | null;
  creatorName: string;
  issuerName: string | null;
}

export interface PaymentReceiptRow {
  id: string;
  receipt_code: string;
  status: ReceiptStatus;
  transaction_id: string;
  invoice_id: string | null;
  project_id: string | null;
  payer_name: string;
  received_for: string;
  amount_ngn: number | string;
  payment_method: PaymentMethod;
  payment_reference: string | null;
  payment_date: string;
  currency: string;
  seller_name: string;
  seller_tagline: string | null;
  seller_rc_number: string | null;
  seller_tax_id: string | null;
  seller_address: string | null;
  seller_phone: string | null;
  seller_email: string | null;
  seller_website: string | null;
  signatory_name: string | null;
  signatory_title: string | null;
  notes: string | null;
  issued_by: string;
  issued_at: string;
  voided_by: string | null;
  voided_at: string | null;
  void_reason: string | null;
  created_at: string;
}

export interface PaymentReceiptView extends PaymentReceiptRow {
  txCode: string | null;
  invoiceCode: string | null;
  projectCode: string | null;
  projectName: string | null;
  issuerName: string;
}

export interface BillingHistoryRow {
  id: string;
  entity_type: 'settings' | 'quotation' | 'invoice' | 'receipt';
  entity_id: string;
  actor_id: string | null;
  actor_role: UserRole | null;
  action: string;
  from_status: string | null;
  to_status: string | null;
  note: string | null;
  created_at: string;
}

export interface BillingHistoryView extends BillingHistoryRow {
  actorName: string;
}