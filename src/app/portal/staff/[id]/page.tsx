import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PortalShell } from '@/components/dashboard/portal-shell';
import { LoadingState } from '@/components/shared/loading-state';
import { StaffDetailClient } from '@/features/staff/components/staff-detail-client';
import { requireRoleForPage } from '@/lib/permissions/guards';
import { isAdminClientConfigured } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import type { FieldCheckInRow } from '@/types/field-ops';
import type {
  DepartmentRow,
  StaffHistoryLogRow,
  StaffProfileRow,
} from '@/types/staff';

export const metadata: Metadata = {
  title: 'Staff Profile',
};

export const instant = false;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function StaffDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ profile, permissions }, { id }] = await Promise.all([
    requireRoleForPage(['CEO', 'ADMIN']),
    params,
  ]);

  if (!UUID_REGEX.test(id)) {
    notFound();
  }

  const supabase = await createClient();
  const [targetRes, deptsRes, historyRes, allNamesRes, checkInsRes, reportsRes] =
    await Promise.all([
      supabase.from('profiles').select('*').eq('id', id).maybeSingle(),
      supabase.from('departments').select('*').order('name', { ascending: true }),
      supabase
        .from('staff_history_logs')
        .select('*')
        .eq('staff_id', id)
        .order('created_at', { ascending: false })
        .limit(50),
      supabase.from('profiles').select('id, full_name'),
      supabase
        .from('field_check_ins')
        .select('*')
        .eq('supervisor_id', id)
        .order('work_date', { ascending: false })
        .limit(10),
      supabase
        .from('site_reports')
        .select('id', { count: 'exact', head: true })
        .eq('submitted_by', id),
    ]);

  if (!targetRes.data) {
    notFound();
  }

  const staff = targetRes.data as StaffProfileRow;
  const actorNames: Record<string, string> = {};
  for (const row of (allNamesRes.data ?? []) as { id: string; full_name: string }[]) {
    actorNames[row.id] = row.full_name;
  }

  return (
    <PortalShell
      fullName={profile.full_name}
      role={profile.role_code}
      permissions={permissions}
    >
      <StaffDetailClient
        key={staff.updated_at ?? staff.id}
        viewerId={profile.id}
        viewerRole={profile.role_code}
        staff={staff}
        departments={(deptsRes.data ?? []) as DepartmentRow[]}
        history={(historyRes.data ?? []) as StaffHistoryLogRow[]}
        actorNames={actorNames}
        checkIns={(checkInsRes.data ?? []) as FieldCheckInRow[]}
        fieldReportsCount={reportsRes.count ?? 0}
        canResetPassword={isAdminClientConfigured()}
      />
    </PortalShell>
  );
}

export default function StaffDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <LoadingState rows={5} />
        </div>
      }
    >
      <StaffDetailContent params={params} />
    </Suspense>
  );
}