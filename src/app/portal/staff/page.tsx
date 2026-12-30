import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PortalShell } from '@/components/dashboard/portal-shell';
import { LoadingState } from '@/components/shared/loading-state';
import { PageHeader } from '@/components/shared/page-header';
import { StaffDirectoryClient } from '@/features/staff/components/staff-directory-client';
import { requireRoleForPage } from '@/lib/permissions/guards';
import { isAdminClientConfigured } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import type { FieldCheckInRow } from '@/types/field-ops';
import type { DepartmentRow, StaffProfileRow } from '@/types/staff';

export const metadata: Metadata = {
  title: 'Staff & Supervisors',
};

export const instant = false;

function isMissingTableError(code?: string): boolean {
  return code === '42P01' || code === 'PGRST205';
}

async function StaffDirectoryContent() {
  const { profile, permissions } = await requireRoleForPage(['CEO', 'ADMIN']);
  const supabase = await createClient();

  const [staffRes, deptRes, checkInsRes, historyCheckRes] = await Promise.all([
    supabase
      .from('profiles')
      .select('*')
      .order('full_name', { ascending: true }),
    supabase
      .from('departments')
      .select('*')
      .order('name', { ascending: true }),
    supabase
      .from('field_check_ins')
      .select('*')
      .order('work_date', { ascending: false })
      .order('checked_in_at', { ascending: false })
      .limit(100),
    supabase.from('staff_history_logs').select('id').limit(1),
  ]);

  const setupRequired = isMissingTableError(historyCheckRes.error?.code);
  const attendanceReady = !isMissingTableError(checkInsRes.error?.code);

  return (
    <PortalShell
      fullName={profile.full_name}
      role={profile.role_code}
      permissions={permissions}
    >
      <div className="space-y-6">
        <PageHeader
          title="Staff & Site Supervisor Management"
          description="Live employee directory, departments, HR records, and daily site attendance."
        />
        <StaffDirectoryClient
          viewerRole={profile.role_code}
          staff={(staffRes.data ?? []) as StaffProfileRow[]}
          departments={(deptRes.data ?? []) as DepartmentRow[]}
          checkIns={(checkInsRes.data ?? []) as FieldCheckInRow[]}
          setupRequired={setupRequired}
          attendanceReady={attendanceReady}
          canProvisionUsers={isAdminClientConfigured()}
        />
      </div>
    </PortalShell>
  );
}

export default function StaffDirectoryPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <LoadingState rows={5} />
        </div>
      }
    >
      <StaffDirectoryContent />
    </Suspense>
  );
}