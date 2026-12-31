import { AlertTriangle } from 'lucide-react';
import { PortalShell } from '@/components/dashboard/portal-shell';
import { getAllPublicProjectsForPortal } from '@/lib/public-projects';
import { WebsiteMediaWorkbench } from '@/features/website-media/components/website-media-workbench';
import { requirePermissionForPage } from '@/lib/permissions/guards';
import {
  createAdminClient,
  isAdminClientConfigured,
} from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import type { UserRole } from '@/types/roles';
import type {
  MediaAccessStaffRow,
  MediaStaffOption,
  WebsiteMediaItem,
} from '@/types/website-media';

export const instant = false;

export default async function WebsiteMediaPage() {
  const session = await requirePermissionForPage('website.manage_media');
  const { userId, profile, permissions } = session;
  const isCeo = profile.role_code === 'CEO';

  const supabase = await createClient();
  const directoryClient = isAdminClientConfigured()
    ? createAdminClient()
    : supabase;

  const [mediaRes, staffRes, accessRes] = await Promise.all([
    supabase
      .from('website_media')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false }),
    directoryClient
      .from('profiles')
      .select('id, full_name, email, role_code, job_title, account_status')
      .eq('account_status', 'active')
      .order('full_name'),
    isCeo
      ? directoryClient
          .from('user_permissions')
          .select('user_id, granted')
          .eq('permission_key', 'website.manage_media')
      : Promise.resolve({ data: [] as Array<{ user_id: string; granted: boolean }> }),
  ]);

  const error = mediaRes.error;
  const missingMigration = Boolean(
    error &&
      (error.code === 'PGRST205' ||
        error.code === '42P01' ||
        error.code === '42703' ||
        error.message.toLowerCase().includes('website_media') ||
        error.message.toLowerCase().includes('assigned_staff_id'))
  );

  const items = (Array.isArray(mediaRes.data) ? mediaRes.data : []) as WebsiteMediaItem[];
  const rawProfiles = (Array.isArray(staffRes.data) ? staffRes.data : []) as Array<{
    id: string;
    full_name: string;
    email: string;
    role_code: UserRole;
    job_title: string | null;
    account_status: string;
  }>;

  const staffOptions: MediaStaffOption[] = rawProfiles.map((p) => ({
    id: p.id,
    fullName: p.full_name,
    roleCode: p.role_code,
    jobTitle: p.job_title,
  }));

  const grantedSet = new Set<string>();
  if (isCeo && Array.isArray(accessRes.data)) {
    for (const row of accessRes.data) {
      if (row.granted) grantedSet.add(String(row.user_id));
    }
  }

  const accessRows: MediaAccessStaffRow[] = isCeo
    ? rawProfiles
        .filter((p) => p.role_code !== 'CEO')
        .map((p) => ({
          id: p.id,
          fullName: p.full_name,
          email: p.email,
          roleCode: p.role_code as Exclude<UserRole, 'CEO'>,
          jobTitle: p.job_title,
          accountStatus: p.account_status,
          hasAccess: grantedSet.has(p.id),
        }))
    : [];

  const { items: publicProjectRows } = await getAllPublicProjectsForPortal();
  const projectOptions = publicProjectRows.map((p) => ({
    slug: p.slug,
    title: p.title,
  }));

  return (
    <PortalShell
      fullName={profile.full_name}
      role={profile.role_code}
      permissions={permissions}
    >
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Website Media
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Upload, assign to staff, and manage photos and videos displayed on the public Eight&amp;Eight website.
          </p>
        </div>

        {error ? (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 size-5 shrink-0" />
            <div>
              <p className="font-semibold">
                {missingMigration
                  ? 'Database migration required'
                  : 'Could not load website media'}
              </p>
              <p className="mt-1 text-xs">
                {missingMigration ? (
                  <>
                    Run{' '}
                    <code>
                      supabase/migrations/20261230000185_phase18b_website_media_access.sql
                    </code>{' '}
                    in Supabase SQL Editor, then refresh this page.
                  </>
                ) : (
                  error.message
                )}
              </p>
            </div>
          </div>
        ) : (
          <WebsiteMediaWorkbench
            initialItems={items}
            projectOptions={projectOptions}
            staffOptions={staffOptions}
            currentUserId={userId}
            isCeo={isCeo}
            initialAccessRows={accessRows}
          />
        )}
      </div>
    </PortalShell>
  );
}