export const USER_ROLES = ['CEO', 'ADMIN', 'SITE_SUPERVISOR'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const ROLE_LABELS: Record<UserRole, string> = {
  CEO: 'CEO (Super Admin)',
  ADMIN: 'Admin (Manager & Secretary)',
  SITE_SUPERVISOR: 'Site Supervisor',
};

export function isUserRole(value: unknown): value is UserRole {
  return (
    typeof value === 'string' &&
    (USER_ROLES as readonly string[]).includes(value)
  );
}