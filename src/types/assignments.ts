export type AssignmentPriority = 'low' | 'normal' | 'high' | 'urgent';

export type AssignmentStatus =
  | 'assigned'
  | 'in_progress'
  | 'submitted_for_review'
  | 'admin_verified'
  | 'completed'
  | 'returned'
  | 'cancelled';

export type EvidenceMediaType = 'image' | 'video';

export const ASSIGNMENT_PRIORITY_LABELS: Record<AssignmentPriority, string> = {
  low: 'Low',
  normal: 'Normal',
  high: 'High',
  urgent: 'Urgent',
};

export const ASSIGNMENT_STATUS_LABELS: Record<AssignmentStatus, string> = {
  assigned: 'Assigned',
  in_progress: 'In Progress',
  submitted_for_review: 'Awaiting Review',
  admin_verified: 'Verified — Pending CEO',
  completed: 'Completed',
  returned: 'Returned',
  cancelled: 'Cancelled',
};

export interface WorkAssignmentRow {
  id: string;
  title: string;
  description: string | null;
  site_location: string;
  project_id?: string | null;
  department_id: string | null;
  assigned_to: string;
  assigned_by: string;
  target_date: string;
  due_time: string | null;
  priority: AssignmentPriority;
  status: AssignmentStatus;
  daily_target_summary: string | null;
  target_metric_label: string | null;
  target_quantity: number | string | null;
  completed_quantity: number | string;
  require_evidence?: boolean;
  supervisor_note: string | null;
  review_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  verified_by?: string | null;
  verified_at?: string | null;
  started_at: string | null;
  submitted_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AssignmentTargetRow {
  id: string;
  assignment_id: string;
  title: string;
  unit: string | null;
  target_value: number | string | null;
  actual_value: number | string;
  is_completed: boolean;
  completed_at: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface AssignmentEvidenceRow {
  id: string;
  assignment_id: string;
  uploaded_by: string;
  storage_path: string;
  media_type: EvidenceMediaType;
  mime_type: string;
  file_name: string;
  file_size_bytes: number;
  caption: string | null;
  created_at: string;
}

export interface AssignmentEvidenceView extends AssignmentEvidenceRow {
  uploaderName: string;
  signedUrl: string | null;
}

export interface AssignmentSummaryView extends WorkAssignmentRow {
  assigneeName: string;
  assignerName: string;
  departmentName: string | null;
  projectCode?: string | null;
  projectName?: string | null;
  totalTargets: number;
  completedTargets: number;
  evidenceCount: number;
  reportCount?: number;
}