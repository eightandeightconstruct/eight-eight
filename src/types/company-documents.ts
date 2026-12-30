export const DOCUMENT_CATEGORY_VALUES = [
  'corporate_legal',
  'contracts_mous',
  'project_drawings_boq',
  'permits_approvals',
  'hse_safety',
  'equipment_manuals_certs',
  'vendor_supplier',
  'hr_policies',
  'financial_supporting',
  'correspondence',
  'other',
] as const;

export type DocumentCategory = (typeof DOCUMENT_CATEGORY_VALUES)[number];

export const DOCUMENT_VISIBILITY_VALUES = [
  'site_visible',
  'management_only',
  'ceo_only',
] as const;

export type DocumentVisibility = (typeof DOCUMENT_VISIBILITY_VALUES)[number];

export const DOCUMENT_STATUS_VALUES = ['active', 'archived'] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUS_VALUES)[number];

export const DOCUMENT_CATEGORY_LABELS: Record<DocumentCategory, string> = {
  corporate_legal: 'Corporate & Legal',
  contracts_mous: 'Contracts & MOUs',
  project_drawings_boq: 'Drawings & BOQs',
  permits_approvals: 'Permits & Approvals',
  hse_safety: 'HSE & Safety',
  equipment_manuals_certs: 'Equipment Manuals & Certs',
  vendor_supplier: 'Vendor & Supplier',
  hr_policies: 'HR & Policies',
  financial_supporting: 'Financial Supporting Docs',
  correspondence: 'Correspondence',
  other: 'Other',
};

export const DOCUMENT_VISIBILITY_LABELS: Record<DocumentVisibility, string> = {
  site_visible: 'Site Visible',
  management_only: 'Management Only',
  ceo_only: 'CEO Only',
};

export const MAX_DOCUMENT_BYTES = 26214400; // 25 MB

export const ALLOWED_DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/csv',
  'text/plain',
] as const;

export const DOCUMENT_ACCEPT_ATTR =
  '.pdf,.jpg,.jpeg,.png,.webp,.heic,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt';

export interface CompanyDocumentRow {
  id: string;
  doc_code: string;
  title: string;
  category: DocumentCategory;
  visibility: DocumentVisibility;
  status: DocumentStatus;
  description: string | null;
  document_number: string | null;
  issuer: string | null;
  issue_date: string | null;
  expiry_date: string | null;
  tags: string[];
  project_id: string | null;
  equipment_id: string | null;
  assignment_id: string | null;
  department_id: string | null;
  current_version: number;
  current_storage_path: string | null;
  current_file_name: string | null;
  current_mime_type: string | null;
  current_file_size_bytes: number | null;
  created_by: string | null;
  updated_by: string | null;
  archived_at: string | null;
  archived_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface CompanyDocumentView extends CompanyDocumentRow {
  projectLabel: string | null;
  projectCode: string | null;
  equipmentLabel: string | null;
  equipmentCode: string | null;
  assignmentTitle: string | null;
  departmentName: string | null;
  uploadedByName: string | null;
}

export interface CompanyDocumentVersionView {
  id: string;
  document_id: string;
  version_number: number;
  storage_path: string;
  file_name: string;
  mime_type: string;
  file_size_bytes: number;
  change_note: string | null;
  uploaded_by: string | null;
  uploadedByName: string | null;
  uploaded_at: string;
}

export interface CompanyDocumentHistoryView {
  id: string;
  document_id: string;
  action: string;
  summary: string;
  actor_role: string | null;
  actorName: string | null;
  created_at: string;
}

export interface LookupOption {
  id: string;
  label: string;
  code?: string | null;
}