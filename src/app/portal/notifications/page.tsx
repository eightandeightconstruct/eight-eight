import type { Metadata } from 'next';
import { AlertTriangle } from 'lucide-react';
import { PortalShell } from '@/components/dashboard/portal-shell';
import { NotificationsInbox } from '@/features/notifications/components/notifications-inbox';
import { requireRoleForPage } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import type { NotificationItem } from '@/types/notifications';

export const metadata: Metadata = {
  title: 'Notifications',
};

export const instant = false;

export default async function NotificationsPage() {
  const session = await requireRoleForPage(['CEO', 'ADMIN', 'SITE_SUPERVISOR']);
  const { profile, permissions } = session;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('notifications')
    .select(
      'id, recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id, is_read, read_at, created_at'
    )
    .order('created_at', { ascending: false })
    .limit(100);

  const missingTable = Boolean(
    error &&
      (error.code === 'PGRST205' ||
        error.code === '42P01' ||
        error.message.toLowerCase().includes('notifications'))
  );

  const items = (Array.isArray(data) ? data : []) as NotificationItem[];

  return (
    <PortalShell
      fullName={profile.full_name}
      role={profile.role_code}
      permissions={permissions}
    >
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            In-app alerts for website inquiries, quotation requests, permission updates, and assigned media.
          </p>
        </div>

        {error ? (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 size-5 shrink-0" />
            <div>
              <p className="font-semibold">
                {missingTable
                  ? 'Database migration required'
                  : 'Could not load notifications'}
              </p>
              <p className="mt-1 text-xs">
                {missingTable ? (
                  <>
                    Run{' '}
                    <code>
                      supabase/migrations/20261231000200_phase20_notifications.sql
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
          <NotificationsInbox initialItems={items} />
        )}
      </div>
    </PortalShell>
  );
}