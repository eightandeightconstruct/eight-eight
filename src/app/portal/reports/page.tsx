import Link from 'next/link';
import { AlertTriangle, Lock } from 'lucide-react';
import { PortalShell } from '@/components/dashboard/portal-shell';
import { AnalyticsWorkbench } from '@/features/analytics/components/analytics-workbench';
import {
  isValidUuid,
  normalizeSnapshot,
  resolvePresetRange,
  todayWatIso,
} from '@/lib/analytics-utils';
import { requireRoleForPage } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';

export const instant = false;

function singleParam(val: string | string[] | undefined): string | undefined {
  if (typeof val === 'string') return val.trim() || undefined;
  if (Array.isArray(val) && typeof val[0] === 'string') return val[0].trim() || undefined;
  return undefined;
}

function isMissingRpcError(code?: string | null, message?: string | null): boolean {
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    Boolean(message && message.toLowerCase().includes('get_analytics_snapshot'))
  );
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireRoleForPage(['CEO', 'ADMIN']);
  const { profile, permissions } = session;
  const isCeo = profile.role_code === 'CEO';
  const allowed = isCeo || Boolean(permissions['finance.view_reports']);

  if (!allowed) {
    return (
      <PortalShell
        fullName={profile.full_name}
        role={profile.role_code}
        permissions={permissions}
      >
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Analytics & Reports
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Executive financial summaries, project profitability, fleet cost, and compliance reporting.
            </p>
          </div>
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
            <Lock className="mt-0.5 size-5 shrink-0" />
            <div>
              <p className="font-semibold">Reports permission required</p>
              <p className="mt-1 text-xs">
                Ask the CEO to enable <strong>View Financial Reports (finance.view_reports)</strong> for your role under Permissions.
              </p>
              <Link
                href="/portal/dashboard"
                className="mt-3 inline-flex rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Back to Dashboard
              </Link>
            </div>
          </div>
        </div>
      </PortalShell>
    );
  }

  const sp = await searchParams;
  const todayIso = todayWatIso();
  const range = resolvePresetRange(
    singleParam(sp.preset),
    singleParam(sp.from),
    singleParam(sp.to),
    todayIso
  );
  const rawProject = singleParam(sp.projectId);
  const projectId = isValidUuid(rawProject) ? rawProject : null;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('get_analytics_snapshot', {
    p_from_date: range.fromDate,
    p_to_date: range.toDate,
    p_project_id: projectId,
  });

  if (error) {
    const missing = isMissingRpcError(error.code, error.message);
    return (
      <PortalShell
        fullName={profile.full_name}
        role={profile.role_code}
        permissions={permissions}
      >
        <div className="space-y-4">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Analytics & Reports
          </h1>
          <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 size-5 shrink-0" />
            <div>
              <p className="font-semibold">
                {missing ? 'Database setup required' : 'Could not load analytics'}
              </p>
              <p className="mt-1 text-xs">
                {missing ? (
                  <>
                    Run <code>supabase/migrations/20261230000170_phase17_analytics_reports.sql</code> in Supabase SQL Editor, then refresh this page.
                  </>
                ) : (
                  error.message
                )}
              </p>
            </div>
          </div>
        </div>
      </PortalShell>
    );
  }

  const snapshot = normalizeSnapshot(data);

  return (
    <PortalShell
      fullName={profile.full_name}
      role={profile.role_code}
      permissions={permissions}
    >
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Analytics & Reports
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Cross-module financial position, project profitability, equipment cost, operations health, and exportable executive packs.
          </p>
        </div>

        <AnalyticsWorkbench
          snapshot={snapshot}
          preset={range.preset}
          periodLabel={range.label}
          selectedProjectId={projectId ?? ''}
        />
      </div>
    </PortalShell>
  );
}