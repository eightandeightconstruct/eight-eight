export type FieldReportStatus =
  | 'draft'
  | 'submitted_to_admin'
  | 'admin_approved'
  | 'admin_rejected'
  | 'ceo_approved'
  | 'ceo_rejected';

export const FIELD_REPORT_STATUS_LABELS: Record<FieldReportStatus, string> = {
  draft: 'Draft',
  submitted_to_admin: 'Pending Admin Review',
  admin_approved: 'Admin Approved',
  admin_rejected: 'Returned by Admin',
  ceo_approved: 'CEO Approved',
  ceo_rejected: 'Returned by CEO',
};

export const WEATHER_OPTIONS = [
  'Sunny',
  'Cloudy',
  'Rainy',
  'Stormy',
  'Harmattan / Dusty',
] as const;

export interface FieldCheckInRow {
  id: string;
  supervisor_id: string;
  work_date: string;
  site_location: string;
  checked_in_at: string;
  checked_out_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface SiteFieldReportRow {
  id: string;
  supervisor_id: string;
  report_date: string;
  site_location: string;
  work_completed: string;
  workforce_count: number;
  weather_condition: string | null;
  materials_used: string | null;
  issues_or_blockers: string | null;
  safety_incident: boolean;
  safety_notes: string | null;
  status: FieldReportStatus;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SiteFieldReportPhotoRow {
  id: string;
  report_id: string;
  supervisor_id: string;
  storage_path: string;
  original_filename: string;
  mime_type: 'image/jpeg' | 'image/png' | 'image/webp';
  size_bytes: number;
  caption: string | null;
  created_at: string;
}

export interface SiteFieldReportPhotoView extends SiteFieldReportPhotoRow {
  signedUrl: string | null;
}

export interface SiteFieldReportView extends SiteFieldReportRow {
  supervisorName: string;
  photos: SiteFieldReportPhotoView[];
}