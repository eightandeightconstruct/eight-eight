import type { UserRole } from '@/types/roles';

export type AccountStatus = 'active' | 'suspended' | 'inactive';

export interface ProfileRow {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  job_title: string | null;
  role_code: UserRole;
  department_id: string | null;
  account_status: AccountStatus;
  avatar_path: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserPermissionRow {
  user_id: string;
  permission_key: string;
  granted: boolean;
  updated_by: string | null;
  updated_at: string;
}

export interface PermissionChangeLogRow {
  id: string;
  target_user_id: string;
  permission_key: string;
  previous_value: boolean;
  new_value: boolean;
  changed_by: string;
  reason: string | null;
  changed_at: string;
}