import { formatNigeriaDateTime } from '@/lib/datetime';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ScrollText } from 'lucide-react';
import { PortalShell } from '@/components/dashboard/portal-shell';
import { EmptyState } from '@/components/shared/empty-state';
import { LoadingState } from '@/components/shared/loading-state';
import { PageHeader } from '@/components/shared/page-header';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { requireRoleForPage } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import type { AuditLogRow } from '@/types/dashboard';
import type { ProfileRow } from '@/types/database';

export const metadata: Metadata = {
  title: 'Audit Logs',
};

export const instant = false;

async function AuditLogsContent() {
  const { profile, permissions } = await requireRoleForPage(['CEO']);
  const supabase = await createClient();

  const [logsRes, profilesRes] = await Promise.all([
    supabase
      .from('audit_logs')
      .select(
        'id, actor_id, actor_role, action, entity_type, entity_id, before_data, after_data, metadata, created_at'
      )
      .order('created_at', { ascending: false })
      .limit(100),
    supabase.from('profiles').select('id, full_name'),
  ]);

  const logs = (logsRes.data ?? []) as AuditLogRow[];
  const names = new Map<string, string>();
  for (const row of (profilesRes.data ?? []) as Pick<ProfileRow, 'id' | 'full_name'>[]) {
    names.set(row.id, row.full_name);
  }

  return (
    <PortalShell
      fullName={profile.full_name}
      role={profile.role_code}
      permissions={permissions}
    >
      <div className="space-y-6">
        <PageHeader
          title="System Audit Logs"
          description="Immutable executive record of critical permission, security, and operational events (CEO access only)."
        />

        <Card className="border-border">
          <CardHeader>
            <CardTitle className="text-base">Latest 100 Entries</CardTitle>
          </CardHeader>
          <CardContent>
            {logs.length === 0 ? (
              <EmptyState
                icon={<ScrollText className="size-5" aria-hidden="true" />}
                title="No audit logs recorded yet"
                description="Changes to Admin permissions and upcoming financial/operational actions will record here automatically."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
                      <th className="py-2.5 pr-4 font-semibold">Timestamp</th>
                      <th className="py-2.5 pr-4 font-semibold">Action</th>
                      <th className="py-2.5 pr-4 font-semibold">Actor</th>
                      <th className="py-2.5 pr-4 font-semibold">Entity</th>
                      <th className="py-2.5 font-semibold">Change Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {logs.map((entry) => (
                      <tr key={entry.id}>
                        <td className="py-3 pr-4 text-xs text-muted-foreground">
                          {formatNigeriaDateTime(entry.created_at)}
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs font-semibold text-brand-navy">
                          {entry.action}
                        </td>
                        <td className="py-3 pr-4">
                          <span className="block text-sm font-medium text-brand-navy">
                            {entry.actor_id
                              ? (names.get(entry.actor_id) ?? entry.actor_id)
                              : 'System'}
                          </span>
                          <Badge variant="outline" className="mt-0.5 text-[10px]">
                            {entry.actor_role ?? 'system'}
                          </Badge>
                        </td>
                        <td className="py-3 pr-4 text-xs text-muted-foreground">
                          {entry.entity_type}
                        </td>
                        <td className="max-w-xs truncate py-3 font-mono text-[11px] text-muted-foreground">
                          {entry.after_data ? JSON.stringify(entry.after_data) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </PortalShell>
  );
}

export default function AuditLogsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <LoadingState rows={5} />
        </div>
      }
    >
      <AuditLogsContent />
    </Suspense>
  );
}