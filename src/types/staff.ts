import type { UserRole } from '@/types/roles';

export type EmploymentType = 'full_time' | 'part_time' | 'contract' | 'casual';

export const EMPLOYMENT_TYPE_LABELS: Record<EmploymentType, string> = {
  full_time: 'Full-Time',
  part_time: 'Part-Time',
  contract: 'Contract',
  casual: 'Casual / Daily',
};

export type StaffHistoryEventType =
  | 'hired'
  | 'profile_updated'
  | 'role_changed'
  | 'department_changed'
  | 'status_changed'
  | 'note';

export const STAFF_HISTORY_EVENT_LABELS: Record<StaffHistoryEventType, string> = {
  hired: 'Onboarded',
  profile_updated: 'Profile Updated',
  role_changed: 'Role Changed',
  department_changed: 'Department Changed',
  status_changed: 'Status Changed',
  note: 'HR Note',
};

export interface DepartmentRow {
  id: string;
  name: string;
  description?: string | null;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface StaffProfileRow {
  id: string;
  full_name: string;
  email: string;
  phone?: string | null;
  role_code: UserRole;
  job_title?: string | null;
  account_status: string;
  department_id?: string | null;
  employee_code?: string | null;
  employment_type?: EmploymentType | null;
  hire_date?: string | null;
  emergency_contact_name?: string | null;
  emergency_contact_phone?: string | null;
  address?: string | null;
  staff_notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface StaffHistoryLogRow {
  id: string;
  staff_id: string;
  actor_id: string | null;
  event_type: StaffHistoryEventType;
  summary: string;
  details: Record<string, unknown> | null;
  effective_date: string;
  created_at: string;
}