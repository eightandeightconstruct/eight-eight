import type { UserRole } from '@/types/roles';

export type ProjectStatus = 'planning' | 'active' | 'on_hold' | 'completed';

export const PROJECT_STATUSES: readonly ProjectStatus[] = [
  'planning',
  'active',
  'on_hold',
  'completed',
];

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  planning: 'Planning',
  active: 'Active',
  on_hold: 'On Hold',
  completed: 'Completed',
};

export interface ProjectRow {
  id: string;
  project_code: string;
  name: string;
  client_name: string | null;
  site_location: string;
  description: string | null;
  status: ProjectStatus;
  department_id: string | null;
  manager_id: string | null;
  created_by: string;
  start_date: string;
  target_end_date: string | null;
  budget_ngn: number | string;
  created_at: string;
  updated_at: string;
}

export interface ProjectMemberRow {
  id: string;
  project_id: string;
  profile_id: string;
  member_role: string;
  added_by: string | null;
  created_at: string;
}

export interface ProjectMemberView extends ProjectMemberRow {
  fullName: string;
  roleCode: UserRole;
}

export interface ProjectSummaryView extends ProjectRow {
  managerName: string | null;
  departmentName: string | null;
  memberCount: number;
  assignmentCount: number;
  reportCount: number;
}