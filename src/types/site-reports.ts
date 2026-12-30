import type { UserRole } from '@/types/roles';

export type SiteReportStatus =
  | 'draft'
  | 'submitted_for_review'
  | 'admin_verified'
  | 'approved'
  | 'returned';

export type SiteReportShift =
  | 'Day Shift'
  | 'Morning Shift'
  | 'Afternoon Shift'
  | 'Night Shift'
  | 'Full Day';

export type SiteReportMediaType = 'image' | 'video';

export const SITE_REPORT_SHIFTS: readonly SiteReportShift[] = [
  'Day Shift',
  'Morning Shift',
  'Afternoon Shift',
  'Night Shift',
  'Full Day',
];

export const SITE_REPORT_STATUS_LABELS: Record<SiteReportStatus, string> = {
  draft: 'Draft',
  submitted_for_review: 'Awaiting Admin Verify',
  admin_verified: 'Verified — Pending CEO',
  approved: 'Approved',
  returned: 'Returned',
};

export interface SiteReportRow {
  id: string;
  report_code: string;
  title: string;
  site_location: string;
  report_date: string;
  shift_label: SiteReportShift;
  weather_condition: string | null;
  headcount: number;
  assignment_id: string | null;
  project_id?: string | null;
  department_id: string | null;
  work_completed_summary: string;
  materials_used: string | null;
  equipment_notes: string | null;
  safety_incidents: string | null;
  blockers_or_risks: string | null;
  next_day_plan: string | null;
  require_evidence: boolean;
  status: SiteReportStatus;
  submitted_by: string;
  submitted_at: string | null;
  verified_by: string | null;
  verified_at: string | null;
  verify_note: string | null;
  approved_by: string | null;
  approved_at: string | null;
  approval_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface SiteReportEvidenceRow {
  id: string;
  report_id: string;
  uploaded_by: string;
  storage_path: string;
  media_type: SiteReportMediaType;
  mime_type: string;
  file_name: string;
  file_size_bytes: number;
  caption: string | null;
  created_at: string;
}

export interface SiteReportEvidenceView extends SiteReportEvidenceRow {
  uploaderName: string;
  signedUrl: string | null;
}

export interface SiteReportHistoryRow {
  id: string;
  report_id: string;
  actor_id: string | null;
  actor_role: UserRole | null;
  from_status: SiteReportStatus | null;
  to_status: SiteReportStatus;
  note: string | null;
  created_at: string;
}

export interface SiteReportHistoryView extends SiteReportHistoryRow {
  actorName: string;
}

export interface SiteReportSummaryView extends SiteReportRow {
  supervisorName: string;
  departmentName: string | null;
  assignmentTitle: string | null;
  projectCode?: string | null;
  projectName?: string | null;
  evidenceCount: number;
}