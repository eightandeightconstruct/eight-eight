export type ContactInquiryStatus = 'new' | 'reviewed' | 'archived';
export type QuotationRequestStatus = 'new' | 'reviewing' | 'quoted' | 'closed';

export interface AuditLogRow {
  id: string;
  actor_id: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown> | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export interface ContactInquiryRow {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  subject: string;
  message: string;
  status: ContactInquiryStatus;
  reviewed_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface QuotationRequestRow {
  id: string;
  full_name: string;
  company: string | null;
  email: string;
  phone: string;
  service_category: string;
  project_location: string;
  estimated_budget: string | null;
  target_timeline: string | null;
  project_scope: string;
  status: QuotationRequestStatus;
  reviewed_by: string | null;
  created_at: string;
  updated_at: string;
}