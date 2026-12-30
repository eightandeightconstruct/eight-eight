'use client';
import { formatNigeriaDateTime } from '@/lib/datetime';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/shared/empty-state';
import { Switch } from '@/components/ui/switch';
import { toggleAdminPermissionAction } from '@/features/permissions/actions';
import {
  getPermissionLabel,
  PERMISSION_CATALOG,
  PERMISSION_CATEGORIES,
  type PermissionKey,
} from '@/lib/permissions/catalog';

export interface AdminAccountView {
  id: string;
  fullName: string;
  email: string;
  accountStatus: string;
  permissions: Record<PermissionKey, boolean>;
}

export interface PermissionHistoryView {
  id: string;
  targetName: string;
  changedByName: string;
  permissionKey: string;
  previousValue: boolean;
  newValue: boolean;
  changedAt: string;
}

export function PermissionMatrix({
  initialAdmins,
  history,
}: {
  initialAdmins: AdminAccountView[];
  history: PermissionHistoryView[];
}) {
  const router = useRouter();
  const [admins, setAdmins] = useState<AdminAccountView[]>(initialAdmins);
  const [selectedId, setSelectedId] = useState<string>(initialAdmins[0]?.id ?? '');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const selectedAdmin =
    admins.find((admin) => admin.id === selectedId) ?? admins[0] ?? null;

  async function handleToggle(
    targetUserId: string,
    permissionKey: PermissionKey,
    nextValue: boolean
  ) {
    const busyToken = `${targetUserId}:${permissionKey}`;
    setBusyKey(busyToken);

    const result = await toggleAdminPermissionAction({
      targetUserId,
      permissionKey,
      granted: nextValue,
    });

    setBusyKey(null);

    if (!result.ok) {
      toast.error(result.error ?? 'Failed to update permission.');
      return;
    }

    setAdmins((prev) =>
      prev.map((admin) =>
        admin.id === targetUserId
          ? {
              ...admin,
              permissions: {
                ...admin.permissions,
                [permissionKey]: Boolean(result.granted),
              },
            }
          : admin
      )
    );

    toast.success(
      `${getPermissionLabel(permissionKey)} ${nextValue ? 'enabled' : 'disabled'}.`
    );
    router.refresh();
  }

  return (
    <div className="space-y-8">
      {!selectedAdmin ? (
        <EmptyState
          icon={<ShieldCheck className="size-5" aria-hidden="true" />}
          title="No Admin accounts registered yet"
          description="Create an Admin (Manager & Secretary) account in Supabase Auth and assign role_code = 'ADMIN' in public.profiles to manage granular permissions here."
        />
      ) : (
        <div className="space-y-6">
          {admins.length > 1 ? (
            <div className="flex flex-wrap gap-2">
              {admins.map((admin) => {
                const active = admin.id === selectedAdmin.id;
                return (
                  <button
                    key={admin.id}
                    type="button"
                    onClick={() => setSelectedId(admin.id)}
                    className={
                      active
                        ? 'rounded-md border border-brand-navy bg-brand-navy px-3.5 py-2 text-sm font-semibold text-white'
                        : 'rounded-md border border-border bg-white px-3.5 py-2 text-sm font-medium text-brand-charcoal hover:bg-secondary'
                    }
                  >
                    {admin.fullName}
                  </button>
                );
              })}
            </div>
          ) : null}

          <Card className="border-border">
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>{selectedAdmin.fullName}</CardTitle>
                <p className="text-sm text-muted-foreground">{selectedAdmin.email}</p>
              </div>
              <Badge variant="outline" className="w-fit border-brand-navy/20 bg-brand-navy/5 text-brand-navy">
                ADMIN &middot; {selectedAdmin.accountStatus}
              </Badge>
            </CardHeader>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            {PERMISSION_CATEGORIES.map((category) => {
              const items = PERMISSION_CATALOG.filter(
                (perm) => perm.category === category
              );
              return (
                <Card key={category} className="border-border">
                  <CardHeader>
                    <CardTitle className="text-base">{category}</CardTitle>
                  </CardHeader>
                  <CardContent className="divide-y divide-border">
                    {items.map((perm) => {
                      const granted = Boolean(selectedAdmin.permissions[perm.key]);
                      const isBusy = busyKey === `${selectedAdmin.id}:${perm.key}`;
                      return (
                        <div
                          key={perm.key}
                          className="flex items-start justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
                        >
                          <div className="space-y-0.5">
                            <p className="text-sm font-medium text-brand-navy">
                              {perm.label}
                            </p>
                            <p className="text-xs leading-relaxed text-muted-foreground">
                              {perm.description}
                            </p>
                            <p className="font-mono text-[11px] text-muted-foreground/80">
                              {perm.key}
                            </p>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <Switch
                              checked={granted}
                              disabled={isBusy}
                              ariaLabel={`Toggle ${perm.label} for ${selectedAdmin.fullName}`}
                              onCheckedChange={(checked) =>
                                void handleToggle(selectedAdmin.id, perm.key, checked)
                              }
                            />
                            <span className="text-[11px] font-medium text-muted-foreground">
                              {isBusy ? 'Saving...' : granted ? 'Enabled' : 'Disabled'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      <Card className="border-border">
        <CardHeader>
          <CardTitle className="text-lg">Permission Change History</CardTitle>
          <p className="text-xs text-muted-foreground">
            Immutable audit log recording who changed each Admin permission, previous and new values, and timestamp.
          </p>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No permission changes recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs uppercase tracking-wider text-muted-foreground">
                    <th className="py-2.5 pr-4 font-semibold">Admin Account</th>
                    <th className="py-2.5 pr-4 font-semibold">Permission</th>
                    <th className="py-2.5 pr-4 font-semibold">Change</th>
                    <th className="py-2.5 pr-4 font-semibold">Changed By</th>
                    <th className="py-2.5 font-semibold">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {history.map((entry) => (
                    <tr key={entry.id}>
                      <td className="py-3 pr-4 font-medium text-brand-navy">
                        {entry.targetName}
                      </td>
                      <td className="py-3 pr-4">
                        <span className="block">{getPermissionLabel(entry.permissionKey)}</span>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {entry.permissionKey}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        <span className="text-muted-foreground">
                          {entry.previousValue ? 'Enabled' : 'Disabled'}
                        </span>
                        {' → '}
                        <span className={entry.newValue ? 'font-semibold text-emerald-700' : 'font-semibold text-red-700'}>
                          {entry.newValue ? 'Enabled' : 'Disabled'}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-muted-foreground">
                        {entry.changedByName}
                      </td>
                      <td className="py-3 text-xs text-muted-foreground">
                        {formatNigeriaDateTime(entry.changedAt)}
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
  );
}