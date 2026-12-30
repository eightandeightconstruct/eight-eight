import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PortalShell } from '@/components/dashboard/portal-shell';
import { LoadingState } from '@/components/shared/loading-state';
import { PageHeader } from '@/components/shared/page-header';
import {
  PermissionMatrix,
  type AdminAccountView,
  type PermissionHistoryView,
} from '@/features/permissions/components/permission-matrix';
import {
  buildEmptyPermissionMap,
  type PermissionKey,
} from '@/lib/permissions/catalog';
import { requireRoleForPage } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import type {
  PermissionChangeLogRow,
  ProfileRow,
  UserPermissionRow,
} from '@/types/database';

export const metadata: Metadata = {
  title: 'Admin Permission Management',
};

export const instant = false;

async function PermissionsContent() {
  const { profile, permissions } = await requireRoleForPage(['CEO']);
  const supabase = await createClient();

  const [profilesRes, overridesRes, logsRes] = await Promise.all([
    supabase
      .from('profiles')
      .select(
        'id, email, full_name, phone, job_title, role_code, department_id, account_status, avatar_path, created_at, updated_at'
      )
      .order('full_name'),
    supabase
      .from('user_permissions')
      .select('user_id, permission_key, granted, updated_by, updated_at'),
    supabase
      .from('permission_change_logs')
      .select(
        'id, target_user_id, permission_key, previous_value, new_value, changed_by, reason, changed_at'
      )
      .order('changed_at', { ascending: false })
      .limit(50),
  ]);

  const allProfiles = (profilesRes.data ?? []) as ProfileRow[];
  const overrides = (overridesRes.data ?? []) as UserPermissionRow[];
  const logs = (logsRes.data ?? []) as PermissionChangeLogRow[];

  const profileNameMap = new Map<string, string>();
  for (const row of allProfiles) {
    profileNameMap.set(row.id, row.full_name);
  }

  const adminAccounts: AdminAccountView[] = allProfiles
    .filter((row) => row.role_code === 'ADMIN')
    .map((admin) => {
      const adminPermissions = buildEmptyPermissionMap(false);
      for (const override of overrides) {
        if (override.user_id !== admin.id) continue;
        const key = override.permission_key as PermissionKey;
        if (key in adminPermissions) {
          adminPermissions[key] = Boolean(override.granted);
        }
      }
      return {
        id: admin.id,
        fullName: admin.full_name,
        email: admin.email,
        accountStatus: admin.account_status,
        permissions: adminPermissions,
      };
    });

  const history: PermissionHistoryView[] = logs.map((entry) => ({
    id: entry.id,
    targetName: profileNameMap.get(entry.target_user_id) ?? entry.target_user_id,
    changedByName: profileNameMap.get(entry.changed_by) ?? entry.changed_by,
    permissionKey: entry.permission_key,
    previousValue: entry.previous_value,
    newValue: entry.new_value,
    changedAt: entry.changed_at,
  }));

  return (
    <PortalShell
      fullName={profile.full_name}
      role={profile.role_code}
      permissions={permissions}
    >
      <div className="space-y-8">
        <PageHeader
          title="Admin Permission Management"
          description="Control individual Admin (Manager + Secretary) financial, document, procurement, and inventory permissions. Each toggle takes effect immediately and is strictly independent."
        />
        <PermissionMatrix initialAdmins={adminAccounts} history={history} />
      </div>
    </PortalShell>
  );
}

export default function PermissionsSettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <LoadingState rows={6} />
        </div>
      }
    >
      <PermissionsContent />
    </Suspense>
  );
}