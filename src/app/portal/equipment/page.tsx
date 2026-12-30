import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { AlertTriangle } from 'lucide-react';
import { PortalShell } from '@/components/dashboard/portal-shell';
import { LoadingState } from '@/components/shared/loading-state';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent } from '@/components/ui/card';
import {
  EquipmentWorkbench,
  type EquipmentHistoryItem,
  type EquipmentOptionProfile,
  type EquipmentOptionProject,
  type EquipmentOptionVendor,
  type LinkableExpenseOption,
} from '@/features/equipment/components/equipment-workbench';
import {
  getComplianceAlertState,
  getServiceAlertState,
  isAssignmentOverdue,
  isMissingEquipmentTableError,
  todayWatIso,
} from '@/lib/equipment-utils';
import { requireRoleForPage } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import type {
  EquipmentAssetRow,
  EquipmentAssetView,
  EquipmentAssignmentRow,
  EquipmentAssignmentView,
  EquipmentHistoryRow,
  EquipmentMaintenanceLogRow,
  EquipmentMaintenanceLogView,
} from '@/types/equipment';

export const metadata: Metadata = {
  title: 'Equipment',
};

export const instant = false;

const PROJECT_CODE_COL = 'project_code';
const PROJECT_NAME_COL = 'name';

function chunkArray<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

async function EquipmentContent() {
  const { profile, permissions } = await requireRoleForPage(['CEO', 'ADMIN']);

  const isCeo = profile.role_code === 'CEO';
  const allowed = isCeo || Boolean(permissions['equipment.manage']);
  if (!allowed) {
    redirect('/portal/unauthorized');
  }
  const canRecordExpense = isCeo || Boolean(permissions['finance.release_money']);

  const supabase = await createClient();
  const [assetsRes, asnRes, maintRes, histRes, projRes, profRes, vendRes] = await Promise.all([
    supabase
      .from('equipment_assets')
      .select('*')
      .order('asset_code', { ascending: true }),
    supabase
      .from('equipment_assignments')
      .select('*')
      .order('checked_out_date', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('equipment_maintenance_logs')
      .select('*')
      .order('created_at', { ascending: false }),
    supabase
      .from('equipment_history')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(400),
    supabase
      .from('projects')
      .select(`id, ${PROJECT_CODE_COL}, ${PROJECT_NAME_COL}`)
      .order(PROJECT_NAME_COL, { ascending: true }),
    supabase
      .from('profiles')
      .select('id, full_name, role_code')
      .order('full_name', { ascending: true }),
    supabase
      .from('vendors')
      .select('id, name')
      .order('name', { ascending: true }),
  ]);

  const missingTable =
    isMissingEquipmentTableError(assetsRes.error?.code) ||
    isMissingEquipmentTableError(asnRes.error?.code) ||
    isMissingEquipmentTableError(maintRes.error?.code) ||
    isMissingEquipmentTableError(histRes.error?.code);

  if (missingTable) {
    return (
      <PortalShell
        fullName={profile.full_name}
        role={profile.role_code}
        permissions={permissions}
      >
        <div className="space-y-6">
          <PageHeader
            title="Equipment & Fleet Management"
            description="Track heavy plant, marine vessels, vehicles, site checkouts/returns, usage meters, compliance expiries, and maintenance logs."
          />
          <Card className="border-amber-300 bg-amber-50">
            <CardContent className="flex items-start gap-3 py-5 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold">Phase 14 migration not applied yet</p>
                <p>
                  Run{' '}
                  <code className="rounded bg-amber-100 px-1.5 py-0.5 text-xs">
                    supabase/migrations/20261230000014_phase14_equipment.sql
                  </code>{' '}
                  in Supabase SQL Editor first.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </PortalShell>
    );
  }

  const loadError =
    assetsRes.error?.message || asnRes.error?.message || maintRes.error?.message || '';
  if (loadError) {
    return (
      <PortalShell
        fullName={profile.full_name}
        role={profile.role_code}
        permissions={permissions}
      >
        <div className="space-y-6">
          <PageHeader
            title="Equipment & Fleet Management"
            description="Track heavy plant, marine vessels, vehicles, site checkouts/returns, usage meters, compliance expiries, and maintenance logs."
          />
          <Card className="border-red-300 bg-red-50">
            <CardContent className="flex items-start gap-3 py-5 text-sm text-red-900">
              <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold">Could not load equipment records</p>
                <p className="text-xs">{loadError}</p>
              </div>
            </CardContent>
          </Card>
        </div>
      </PortalShell>
    );
  }

  const assetRows = (assetsRes.data ?? []) as EquipmentAssetRow[];
  const asnRows = (asnRes.data ?? []) as EquipmentAssignmentRow[];
  const maintRows = (maintRes.data ?? []) as EquipmentMaintenanceLogRow[];
  const histRows = (histRes.data ?? []) as EquipmentHistoryRow[];

  const projList: EquipmentOptionProject[] = (
    (projRes.data ?? []) as unknown as Record<string, unknown>[]
  ).map((r) => ({
    id: String(r.id ?? ''),
    code: String(r[PROJECT_CODE_COL] ?? ''),
    name: String(r[PROJECT_NAME_COL] ?? 'Unnamed Project'),
  }));

  const profList: EquipmentOptionProfile[] = (
    (profRes.data ?? []) as Array<{ id: string; full_name: string; role_code: string }>
  ).map((r) => ({
    id: r.id,
    fullName: r.full_name,
    roleCode: r.role_code,
  }));

  const vendorList: EquipmentOptionVendor[] = (
    (vendRes.data ?? []) as Array<{ id: string; name: string }>
  ).map((r) => ({ id: r.id, name: r.name }));

  const projectMap = new Map(projList.map((p) => [p.id, p]));
  const profileMap = new Map(profList.map((p) => [p.id, p.fullName]));
  const vendorMap = new Map(vendorList.map((v) => [v.id, v.name]));
  const assetMap = new Map(assetRows.map((a) => [a.id, a]));

  // Finance lookup across purchases, maintenance, and mobilization assignments
  const allLinkedTxIds = new Set<string>();
  for (const m of maintRows) {
    if (m.transaction_id) allLinkedTxIds.add(m.transaction_id);
  }
  for (const a of assetRows) {
    if (a.purchase_transaction_id) allLinkedTxIds.add(a.purchase_transaction_id);
  }
  for (const asn of asnRows) {
    if (asn.transaction_id) allLinkedTxIds.add(asn.transaction_id);
  }

  const txLookup = new Map<
    string,
    { txCode: string; status: string | null; paidDate: string | null }
  >();
  let linkableExpenses: LinkableExpenseOption[] = [];

  if (isCeo) {
    const [txRes, poPayRes, linkedRes] = await Promise.all([
      supabase
        .from('financial_transactions')
        .select('id, tx_code, title, amount_ngn, paid_date, transaction_date, counterparty, status')
        .eq('direction', 'expense')
        .eq('status', 'paid')
        .order('transaction_date', { ascending: false })
        .limit(200),
      supabase
        .from('purchase_order_payments')
        .select('transaction_id')
        .eq('status', 'active'),
      Promise.resolve({ data: [] as Array<{ id: string; tx_code: string; status: string; paid_date: string | null }> }),
    ]);

    const linkedBatches = await Promise.all(
      chunkArray(Array.from(allLinkedTxIds), 80).map((batch) =>
        supabase
          .from('financial_transactions')
          .select('id, tx_code, status, paid_date')
          .in('id', batch)
      )
    );

    const poLinkedIds = new Set(
      ((poPayRes.data ?? []) as Array<{ transaction_id: string }>).map(
        (r) => r.transaction_id
      )
    );

    for (const res of [linkedRes, ...linkedBatches]) {
      for (const tx of (res.data ?? []) as Array<{
        id: string;
        tx_code: string;
        status: string;
        paid_date: string | null;
      }>) {
        txLookup.set(tx.id, {
          txCode: tx.tx_code,
          status: tx.status,
          paidDate: tx.paid_date,
        });
      }
    }

    const txRows = (txRes.data ?? []) as Array<{
      id: string;
      tx_code: string;
      title: string;
      amount_ngn: number | string;
      paid_date: string | null;
      transaction_date: string | null;
      counterparty: string | null;
      status: string;
    }>;

    for (const tx of txRows) {
      if (!txLookup.has(tx.id)) {
        txLookup.set(tx.id, {
          txCode: tx.tx_code,
          status: tx.status,
          paidDate: tx.paid_date,
        });
      }
    }

    linkableExpenses = txRows
      .filter((tx) => !allLinkedTxIds.has(tx.id) && !poLinkedIds.has(tx.id))
      .map((tx) => ({
        id: tx.id,
        txCode: tx.tx_code,
        title: tx.title,
        amountNgn: Number(tx.amount_ngn ?? 0),
        paidDate: tx.paid_date ?? tx.transaction_date,
        counterparty: tx.counterparty,
      }));
  } else if (
    allLinkedTxIds.size > 0 &&
    Boolean(permissions['finance.view_transactions'] || permissions['finance.release_money'])
  ) {
    const adminBatches = await Promise.all(
      chunkArray(Array.from(allLinkedTxIds), 80).map((batch) =>
        supabase
          .from('financial_transactions')
          .select('id, tx_code, status, paid_date')
          .in('id', batch)
      )
    );
    for (const txRes of adminBatches) {
      for (const tx of (txRes.data ?? []) as Array<{
        id: string;
        tx_code: string;
        status: string;
        paid_date: string | null;
      }>) {
        txLookup.set(tx.id, {
          txCode: tx.tx_code,
          status: tx.status,
          paidDate: tx.paid_date,
        });
      }
    }
  }

  const todayIso = todayWatIso();

  // Map active assignments & maintenance totals per asset
  const activeAsnByAsset = new Map<string, EquipmentAssignmentRow>();
  for (const a of asnRows) {
    if (a.status === 'active') activeAsnByAsset.set(a.equipment_id, a);
  }

  const openMaintByAsset = new Map<string, number>();
  const maintCostByAsset = new Map<string, number>();
  for (const m of maintRows) {
    if (m.status === 'scheduled' || m.status === 'in_progress') {
      openMaintByAsset.set(m.equipment_id, (openMaintByAsset.get(m.equipment_id) ?? 0) + 1);
    }
    if (m.status === 'completed') {
      maintCostByAsset.set(
        m.equipment_id,
        (maintCostByAsset.get(m.equipment_id) ?? 0) + Number(m.actual_cost_ngn ?? 0)
      );
    }
  }

  const assets: EquipmentAssetView[] = assetRows.map((a) => {
    const proj = a.current_project_id ? projectMap.get(a.current_project_id) : undefined;
    const activeAsn = activeAsnByAsset.get(a.id);
    const custodianName =
      activeAsn?.custodian_name ??
      (a.assigned_to_profile_id ? profileMap.get(a.assigned_to_profile_id) ?? null : null);
    const purchaseTx = a.purchase_transaction_id
      ? txLookup.get(a.purchase_transaction_id)
      : undefined;

    return {
      ...a,
      currentProjectCode: proj?.code ?? null,
      currentProjectName: proj?.name ?? null,
      custodianName,
      vendorName: a.vendor_id ? vendorMap.get(a.vendor_id) ?? null : null,
      activeAssignmentId: activeAsn?.id ?? null,
      activeAssignmentCode: activeAsn?.assignment_code ?? null,
      expectedReturnDate: activeAsn?.expected_return_date ?? null,
      serviceAlertState: getServiceAlertState(a, todayIso),
      insuranceAlertState: getComplianceAlertState(a.insurance_expiry_date, todayIso),
      certificationAlertState: getComplianceAlertState(a.certification_expiry_date, todayIso),
      openMaintenanceCount: openMaintByAsset.get(a.id) ?? 0,
      totalMaintenanceCostNgn: maintCostByAsset.get(a.id) ?? 0,
      purchaseTxCode: purchaseTx?.txCode ?? null,
      purchaseTxStatus: purchaseTx?.status ?? null,
      purchaseTxPaidDate: purchaseTx?.paidDate ?? null,
    };
  });

  const assignments: EquipmentAssignmentView[] = asnRows.map((a) => {
    const asset = assetMap.get(a.equipment_id);
    const proj = a.project_id ? projectMap.get(a.project_id) : undefined;
    const txInfo = a.transaction_id ? txLookup.get(a.transaction_id) : undefined;
    return {
      ...a,
      assetCode: asset?.asset_code ?? null,
      assetName: asset?.name ?? null,
      assetMeterUnit: asset?.meter_unit ?? 'none',
      projectCode: proj?.code ?? null,
      projectName: proj?.name ?? null,
      checkedOutByName: profileMap.get(a.checked_out_by) ?? 'Staff',
      checkedInByName: a.checked_in_by ? profileMap.get(a.checked_in_by) ?? 'Staff' : null,
      isOverdue: isAssignmentOverdue(a.status, a.expected_return_date, todayIso),
      txCode: txInfo?.txCode ?? null,
      txStatus: txInfo?.status ?? null,
    };
  });

  const maintenanceLogs: EquipmentMaintenanceLogView[] = maintRows.map((m) => {
    const asset = assetMap.get(m.equipment_id);
    const txInfo = m.transaction_id ? txLookup.get(m.transaction_id) : undefined;
    return {
      ...m,
      assetCode: asset?.asset_code ?? null,
      assetName: asset?.name ?? null,
      assetMeterUnit: asset?.meter_unit ?? 'none',
      vendorName: m.vendor_id ? vendorMap.get(m.vendor_id) ?? null : null,
      txCode: txInfo?.txCode ?? null,
      txStatus: txInfo?.status ?? null,
      txPaidDate: txInfo?.paidDate ?? null,
      creatorName: profileMap.get(m.created_by) ?? 'Staff',
      completedByName: m.completed_by ? profileMap.get(m.completed_by) ?? 'Staff' : null,
    };
  });

  const history: EquipmentHistoryItem[] = histRows.map((h) => ({
    id: h.id,
    equipment_id: h.equipment_id,
    event_type: h.event_type,
    summary: h.summary,
    actorName: profileMap.get(h.actor_id) ?? 'Staff',
    created_at: h.created_at,
  }));

  return (
    <PortalShell
      fullName={profile.full_name}
      role={profile.role_code}
      permissions={permissions}
    >
      <div className="space-y-6">
        <PageHeader
          title="Equipment & Fleet Management"
          description="Track heavy plant, marine vessels, vehicles, site checkouts/returns, usage meters, compliance expiries, and maintenance logs."
        />
        <EquipmentWorkbench
          assets={assets}
          assignments={assignments}
          maintenanceLogs={maintenanceLogs}
          history={history}
          projects={projList}
          profiles={profList}
          vendors={vendorList}
          linkableExpenses={linkableExpenses}
          isCeo={isCeo}
          canRecordExpense={canRecordExpense}
          todayIso={todayIso}
        />
      </div>
    </PortalShell>
  );
}

export default function EquipmentPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
          <LoadingState rows={6} />
        </div>
      }
    >
      <EquipmentContent />
    </Suspense>
  );
}