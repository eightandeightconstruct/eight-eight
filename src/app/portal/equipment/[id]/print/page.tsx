import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';
import { ArrowLeft } from 'lucide-react';
import { LoadingState } from '@/components/shared/loading-state';
import { PrintAssetButton } from '@/features/equipment/components/print-asset-button';
import {
  formatMeterValue,
  getComplianceAlertState,
  getServiceAlertState,
  todayWatIso,
} from '@/lib/equipment-utils';
import { requireRoleForPage } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import {
  ASSIGNMENT_STATUS_LABELS,
  EQUIPMENT_CATEGORY_LABELS,
  EQUIPMENT_CONDITION_LABELS,
  EQUIPMENT_METER_UNIT_LABELS,
  EQUIPMENT_STATUS_LABELS,
  MAINTENANCE_STATUS_LABELS,
  MAINTENANCE_TYPE_LABELS,
  type EquipmentAssetRow,
  type EquipmentAssignmentRow,
  type EquipmentHistoryRow,
  type EquipmentMaintenanceLogRow,
} from '@/types/equipment';

export const metadata: Metadata = {
  title: 'Asset History Sheet',
};

export const instant = false;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROJECT_CODE_COL = 'project_code';
const PROJECT_NAME_COL = 'name';

function formatNgn(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return '₦0.00';
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return iso;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return new Intl.DateTimeFormat('en-NG', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

function formatTimestampWat(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-NG', {
    timeZone: 'Africa/Lagos',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

async function PrintAssetContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!UUID_RE.test(id)) {
    notFound();
  }

  const { profile, permissions } = await requireRoleForPage(['CEO', 'ADMIN']);
  const isCeo = profile.role_code === 'CEO';
  if (!isCeo && !permissions['equipment.manage']) {
    redirect('/portal/unauthorized');
  }

  const supabase = await createClient();
  const [assetRes, asnRes, maintRes, histRes, projRes, profRes, vendRes] = await Promise.all([
    supabase.from('equipment_assets').select('*').eq('id', id).maybeSingle(),
    supabase
      .from('equipment_assignments')
      .select('*')
      .eq('equipment_id', id)
      .order('checked_out_date', { ascending: false }),
    supabase
      .from('equipment_maintenance_logs')
      .select('*')
      .eq('equipment_id', id)
      .order('created_at', { ascending: false }),
    supabase
      .from('equipment_history')
      .select('*')
      .eq('equipment_id', id)
      .order('created_at', { ascending: false }),
    supabase.from('projects').select(`id, ${PROJECT_CODE_COL}, ${PROJECT_NAME_COL}`),
    supabase.from('profiles').select('id, full_name'),
    supabase.from('vendors').select('id, name'),
  ]);

  if (!assetRes.data) {
    notFound();
  }

  const asset = assetRes.data as EquipmentAssetRow;
  const assignments = (asnRes.data ?? []) as EquipmentAssignmentRow[];
  const maintenanceLogs = (maintRes.data ?? []) as EquipmentMaintenanceLogRow[];
  const history = (histRes.data ?? []) as EquipmentHistoryRow[];

  const projectMap = new Map<string, string>();
  for (const r of (projRes.data ?? []) as unknown as Record<string, unknown>[]) {
    const code = String(r[PROJECT_CODE_COL] ?? '');
    const name = String(r[PROJECT_NAME_COL] ?? 'Project');
    projectMap.set(String(r.id ?? ''), code ? `${code} — ${name}` : name);
  }
  const profileMap = new Map(
    ((profRes.data ?? []) as Array<{ id: string; full_name: string }>).map((p) => [
      p.id,
      p.full_name,
    ])
  );
  const vendorMap = new Map(
    ((vendRes.data ?? []) as Array<{ id: string; name: string }>).map((v) => [v.id, v.name])
  );

  const txIds = maintenanceLogs
    .map((m) => m.transaction_id)
    .filter((tid): tid is string => Boolean(tid));
  const txCodeMap = new Map<string, string>();
  if (txIds.length > 0 && (isCeo || permissions['finance.view_transactions'])) {
    const txRes = await supabase
      .from('financial_transactions')
      .select('id, tx_code')
      .in('id', txIds);
    for (const r of (txRes.data ?? []) as Array<{ id: string; tx_code: string }>) {
      txCodeMap.set(r.id, r.tx_code);
    }
  }

  const todayIso = todayWatIso();
  const serviceState = getServiceAlertState(asset, todayIso);
  const insuranceState = getComplianceAlertState(asset.insurance_expiry_date, todayIso);
  const certState = getComplianceAlertState(asset.certification_expiry_date, todayIso);

  const totalMaintCost = maintenanceLogs
    .filter((l) => l.status === 'completed')
    .reduce((sum, l) => sum + Number(l.actual_cost_ngn ?? 0), 0);
  const totalDowntime = maintenanceLogs
    .filter((l) => l.status === 'completed')
    .reduce((sum, l) => sum + Number(l.downtime_hours ?? 0), 0);

  return (
    <div className="min-h-screen bg-slate-100 py-8 print:bg-white print:py-0">
      <style>{'@page { size: A4 portrait; margin: 12mm; }'}</style>

      {/* Non-print toolbar */}
      <div className="mx-auto mb-4 flex max-w-[210mm] items-center justify-between px-4 print:hidden">
        <Link
          href="/portal/equipment"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-navy hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to Equipment
        </Link>
        <PrintAssetButton />
      </div>

      {/* Printable A4 sheet */}
      <article className="mx-auto max-w-[210mm] bg-white p-8 text-slate-900 shadow-lg print:max-w-none print:p-0 print:shadow-none">
        {/* Header */}
        <header className="flex items-start justify-between border-b-2 border-brand-navy pb-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-gold">
              Eight &amp; Eight Limited
            </p>
            <h1 className="mt-1 text-2xl font-bold text-brand-navy">
              Equipment Asset &amp; Maintenance Sheet
            </h1>
            <p className="mt-0.5 text-xs text-slate-500">
              Generated {formatDate(todayIso)} &middot; Prepared by {profile.full_name}
            </p>
          </div>
          <div className="text-right">
            <p className="font-mono text-lg font-bold text-brand-navy">{asset.asset_code}</p>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              {EQUIPMENT_STATUS_LABELS[asset.status]}
            </p>
            <p className="text-xs text-slate-500">
              Condition: {EQUIPMENT_CONDITION_LABELS[asset.condition]}
            </p>
          </div>
        </header>

        {/* Identification & specs */}
        <section className="mt-6">
          <h2 className="border-b border-slate-200 pb-1 text-xs font-bold uppercase tracking-wider text-brand-navy">
            1. Asset Identification &amp; Specifications
          </h2>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2.5 text-xs sm:grid-cols-3">
            <div>
              <dt className="text-slate-500">Asset Name</dt>
              <dd className="font-semibold">{asset.name}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Category</dt>
              <dd className="font-medium">{EQUIPMENT_CATEGORY_LABELS[asset.category]}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Make / Model</dt>
              <dd className="font-medium">
                {[asset.make, asset.model].filter(Boolean).join(' ') || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Serial Number</dt>
              <dd className="font-mono">{asset.serial_number || '—'}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Registration / Plate</dt>
              <dd className="font-mono">{asset.registration_number || '—'}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Year Manufactured</dt>
              <dd>{asset.year_manufactured ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Purchase Date</dt>
              <dd>{formatDate(asset.purchase_date)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Purchase Cost</dt>
              <dd className="font-semibold">{formatNgn(asset.purchase_cost_ngn)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Supplier / Vendor</dt>
              <dd>{asset.vendor_id ? vendorMap.get(asset.vendor_id) ?? '—' : '—'}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Home Location</dt>
              <dd>{asset.home_location || '—'}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Current Project</dt>
              <dd>
                {asset.current_project_id
                  ? projectMap.get(asset.current_project_id) ?? '—'
                  : 'Yard / Unassigned'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Usage Meter</dt>
              <dd className="font-semibold">
                {EQUIPMENT_METER_UNIT_LABELS[asset.meter_unit]}
                {asset.meter_unit !== 'none'
                  ? ` — ${formatMeterValue(asset.meter_reading, asset.meter_unit)}`
                  : ''}
              </dd>
            </div>
          </dl>
        </section>

        {/* Service & compliance */}
        <section className="mt-6">
          <h2 className="border-b border-slate-200 pb-1 text-xs font-bold uppercase tracking-wider text-brand-navy">
            2. Service Schedule &amp; Compliance
          </h2>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-xs sm:grid-cols-4">
            <div>
              <dt className="text-slate-500">Last Service Date</dt>
              <dd className="font-medium">{formatDate(asset.last_service_date)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Last Service Meter</dt>
              <dd>{formatMeterValue(asset.last_service_meter, asset.meter_unit)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Next Service Due</dt>
              <dd className="font-medium">
                {formatDate(asset.next_service_due_date)}
                {asset.next_service_due_meter
                  ? ` / ${formatMeterValue(asset.next_service_due_meter, asset.meter_unit)}`
                  : ''}
                <span className="ml-1 text-[10px] uppercase text-slate-500">({serviceState})</span>
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Total Logged Spend</dt>
              <dd className="font-semibold">
                {formatNgn(totalMaintCost)} ({totalDowntime} hrs down)
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Insurance Expiry</dt>
              <dd>
                {formatDate(asset.insurance_expiry_date)}{' '}
                <span className="text-[10px] uppercase text-slate-500">({insuranceState})</span>
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Certification Expiry</dt>
              <dd>
                {formatDate(asset.certification_expiry_date)}{' '}
                <span className="text-[10px] uppercase text-slate-500">({certState})</span>
              </dd>
            </div>
            {asset.notes ? (
              <div className="col-span-2">
                <dt className="text-slate-500">Notes</dt>
                <dd>{asset.notes}</dd>
              </div>
            ) : null}
          </dl>
        </section>

        {/* Assignments */}
        <section className="mt-6">
          <h2 className="border-b border-slate-200 pb-1 text-xs font-bold uppercase tracking-wider text-brand-navy">
            3. Site Assignment History ({assignments.length})
          </h2>
          {assignments.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">No site assignments recorded.</p>
          ) : (
            <table className="mt-2 w-full border-collapse text-[11px]">
              <thead>
                <tr className="border-b border-slate-300 text-left text-slate-600">
                  <th className="py-1.5 pr-2">Code</th>
                  <th className="py-1.5 pr-2">Project / Custodian</th>
                  <th className="py-1.5 pr-2">Out</th>
                  <th className="py-1.5 pr-2">Returned</th>
                  <th className="py-1.5 pr-2">Meter</th>
                  <th className="py-1.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {assignments.map((a) => (
                  <tr key={a.id}>
                    <td className="py-1.5 pr-2 font-mono">{a.assignment_code}</td>
                    <td className="py-1.5 pr-2">
                      {a.project_id ? projectMap.get(a.project_id) ?? '—' : '—'}
                      {a.custodian_name ? ` (${a.custodian_name})` : ''}
                    </td>
                    <td className="py-1.5 pr-2">{formatDate(a.checked_out_date)}</td>
                    <td className="py-1.5 pr-2">{formatDate(a.returned_date)}</td>
                    <td className="py-1.5 pr-2">
                      {formatMeterValue(a.checkout_meter, asset.meter_unit)} /{' '}
                      {formatMeterValue(a.return_meter, asset.meter_unit)}
                    </td>
                    <td className="py-1.5">{ASSIGNMENT_STATUS_LABELS[a.status]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {/* Maintenance */}
        <section className="mt-6">
          <h2 className="border-b border-slate-200 pb-1 text-xs font-bold uppercase tracking-wider text-brand-navy">
            4. Maintenance &amp; Repair Logs ({maintenanceLogs.length})
          </h2>
          {maintenanceLogs.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">No maintenance logs recorded.</p>
          ) : (
            <table className="mt-2 w-full border-collapse text-[11px]">
              <thead>
                <tr className="border-b border-slate-300 text-left text-slate-600">
                  <th className="py-1.5 pr-2">Code</th>
                  <th className="py-1.5 pr-2">Type &amp; Summary</th>
                  <th className="py-1.5 pr-2">Completed</th>
                  <th className="py-1.5 pr-2">TX Ref</th>
                  <th className="py-1.5 pr-2">Status</th>
                  <th className="py-1.5 text-right">Actual Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {maintenanceLogs.map((m) => (
                  <tr key={m.id}>
                    <td className="py-1.5 pr-2 font-mono">{m.maintenance_code}</td>
                    <td className="py-1.5 pr-2">
                      <span className="font-medium">{m.title}</span>
                      <span className="ml-1 text-slate-500">
                        ({MAINTENANCE_TYPE_LABELS[m.maintenance_type]})
                      </span>
                    </td>
                    <td className="py-1.5 pr-2">{formatDate(m.completed_date)}</td>
                    <td className="py-1.5 pr-2 font-mono">
                      {m.transaction_id ? txCodeMap.get(m.transaction_id) ?? 'Linked' : '—'}
                    </td>
                    <td className="py-1.5 pr-2">{MAINTENANCE_STATUS_LABELS[m.status]}</td>
                    <td className="py-1.5 text-right font-medium">
                      {formatNgn(m.actual_cost_ngn)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {/* Audit trail */}
        <section className="mt-6">
          <h2 className="border-b border-slate-200 pb-1 text-xs font-bold uppercase tracking-wider text-brand-navy">
            5. Audit Trail (Latest {Math.min(history.length, 25)})
          </h2>
          {history.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">No audit events recorded.</p>
          ) : (
            <ul className="mt-2 space-y-1 text-[11px]">
              {history.slice(0, 25).map((h) => (
                <li key={h.id} className="flex justify-between gap-4 border-b border-slate-100 py-1">
                  <span>{h.summary}</span>
                  <span className="shrink-0 text-slate-500">
                    {profileMap.get(h.actor_id) ?? 'Staff'} &middot;{' '}
                    {formatTimestampWat(h.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Sign-off */}
        <footer className="mt-10 grid grid-cols-2 gap-10 border-t border-slate-300 pt-6 text-xs text-slate-600">
          <div>
            <div className="h-8 border-b border-slate-400" />
            <p className="mt-1 font-medium">Equipment / Operations Officer &amp; Date</p>
          </div>
          <div>
            <div className="h-8 border-b border-slate-400" />
            <p className="mt-1 font-medium">Chief Executive Officer &amp; Date</p>
          </div>
        </footer>
      </article>
    </div>
  );
}

export default function PrintEquipmentAssetPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl px-4 py-12">
          <LoadingState rows={6} />
        </div>
      }
    >
      <PrintAssetContent params={params} />
    </Suspense>
  );
}