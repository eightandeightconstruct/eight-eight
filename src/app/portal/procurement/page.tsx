import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { AlertTriangle, ArrowRight, Package } from 'lucide-react';
import { PortalShell } from '@/components/dashboard/portal-shell';
import { LoadingState } from '@/components/shared/loading-state';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent } from '@/components/ui/card';
import {
  ProcurementWorkbench,
  type ProcurementProjectOption,
  type ProcurementSkuOption,
  type ProcurementTab,
  type SettledExpenseOption,
} from '@/features/procurement/components/procurement-workbench';
import { isMissingProcurementTableError } from '@/lib/procurement-utils';
import { requireRoleForPage } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import type { PaymentMethod } from '@/types/finance';
import type {
  InventoryItemRow,
  PurchaseOrderItemRow,
  PurchaseOrderPaymentRow,
  PurchaseOrderPaymentView,
  PurchaseOrderRow,
  PurchaseOrderView,
  VendorRow,
} from '@/types/procurement';

export const metadata: Metadata = {
  title: 'Procurement',
};

export const instant = false;

interface ProcurementPageProps {
  searchParams: Promise<{ tab?: string | string[]; projectId?: string | string[] }>;
}

function firstParam(value?: string | string[]): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

function resolveTab(raw: string): ProcurementTab {
  return raw === 'vendors' ? 'vendors' : 'pos';
}

function pickStr(row: Record<string, unknown>, keys: readonly string[]): string {
  for (const key of keys) {
    const val = row[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }
  return '';
}

async function ProcurementContent({ searchParams }: ProcurementPageProps) {
  const { profile, permissions } = await requireRoleForPage(['CEO', 'ADMIN']);

  const isCeo = profile.role_code === 'CEO';
  const canManageProcurement = isCeo || Boolean(permissions['procurement.manage']);
  if (!canManageProcurement) {
    redirect('/portal/unauthorized');
  }

  const canReceiveGoods =
    isCeo ||
    Boolean(permissions['procurement.manage']) ||
    Boolean(permissions['inventory.manage']);
  const canRecordPayments = isCeo || Boolean(permissions['finance.release_money']);

  const sp = await searchParams;
  const initialTab = resolveTab(firstParam(sp.tab));
  const defaultProjectId = firstParam(sp.projectId);

  const supabase = await createClient();

  const [
    vendorsRes,
    posRes,
    poItemsRes,
    poPaymentsRes,
    invRes,
    expenseTxRes,
    projectsRes,
    profilesRes,
  ] = await Promise.all([
    supabase.from('vendors').select('*').order('name', { ascending: true }).limit(200),
    supabase
      .from('purchase_orders')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200),
    supabase
      .from('purchase_order_items')
      .select('*')
      .order('sort_order', { ascending: true }),
    supabase
      .from('purchase_order_payments')
      .select('*')
      .eq('status', 'active')
      .order('created_at', { ascending: true }),
    supabase
      .from('inventory_items')
      .select('id, sku, name, unit, unit_cost_ngn, is_active')
      .eq('is_active', true)
      .order('name', { ascending: true })
      .limit(300),
    supabase
      .from('financial_transactions')
      .select(
        'id, tx_code, title, counterparty, amount_ngn, payment_method, payment_reference, transaction_date, paid_date, project_id'
      )
      .eq('direction', 'expense')
      .eq('status', 'paid')
      .order('transaction_date', { ascending: false })
      .limit(200),
    supabase
      .from('projects')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200),
    supabase.from('profiles').select('id, full_name').limit(200),
  ]);

  const missingTable =
    isMissingProcurementTableError(vendorsRes.error?.code) ||
    isMissingProcurementTableError(posRes.error?.code);

  const vendors = missingTable ? [] : ((vendorsRes.data ?? []) as VendorRow[]);
  const vendorMap = new Map<string, VendorRow>();
  for (const v of vendors) vendorMap.set(v.id, v);

  const profileMap = new Map<string, string>();
  for (const p of (profilesRes.data ?? []) as Array<{ id: string; full_name: string }>) {
    profileMap.set(p.id, p.full_name);
  }

  const projectOptions: ProcurementProjectOption[] = [];
  const projectMap = new Map<string, { code: string; name: string }>();
  for (const raw of (projectsRes.data ?? []) as Record<string, unknown>[]) {
    const id = String(raw.id ?? '');
    if (!id) continue;
    const code = pickStr(raw, ['project_code', 'code']);
    const name = pickStr(raw, ['name', 'title', 'project_name']) || 'Untitled Project';
    projectOptions.push({ id, code, name });
    projectMap.set(id, { code, name });
  }

  const skuOptions: ProcurementSkuOption[] = (
    (invRes.data ?? []) as Pick<
      InventoryItemRow,
      'id' | 'sku' | 'name' | 'unit' | 'unit_cost_ngn'
    >[]
  ).map((s) => ({
    id: s.id,
    sku: s.sku,
    name: s.name,
    unit: s.unit,
    unitCostNgn: Number(s.unit_cost_ngn ?? 0),
  }));

  const txMap = new Map<
    string,
    {
      id: string;
      tx_code: string;
      title: string;
      counterparty: string | null;
      amount_ngn: number | string;
      payment_method: PaymentMethod | null;
      payment_reference: string | null;
      transaction_date: string;
      paid_date: string | null;
      project_id: string | null;
    }
  >();
  for (const tx of (expenseTxRes.data ?? []) as Array<{
    id: string;
    tx_code: string;
    title: string;
    counterparty: string | null;
    amount_ngn: number | string;
    payment_method: PaymentMethod | null;
    payment_reference: string | null;
    transaction_date: string;
    paid_date: string | null;
    project_id: string | null;
  }>) {
    txMap.set(tx.id, tx);
  }

  const itemsByPo = new Map<string, PurchaseOrderItemRow[]>();
  for (const item of (poItemsRes.data ?? []) as PurchaseOrderItemRow[]) {
    const list = itemsByPo.get(item.purchase_order_id) ?? [];
    list.push(item);
    itemsByPo.set(item.purchase_order_id, list);
  }

  const allocatedByTxId = new Map<string, number>();
  const paymentsByPo = new Map<string, PurchaseOrderPaymentView[]>();
  for (const pay of (poPaymentsRes.data ?? []) as PurchaseOrderPaymentRow[]) {
    const amt = Number(pay.amount_ngn ?? 0);
    allocatedByTxId.set(pay.transaction_id, (allocatedByTxId.get(pay.transaction_id) ?? 0) + amt);
    const tx = txMap.get(pay.transaction_id);
    const list = paymentsByPo.get(pay.purchase_order_id) ?? [];
    list.push({
      ...pay,
      txCode: tx?.tx_code ?? null,
      txDate: tx?.paid_date ?? tx?.transaction_date ?? null,
      paymentMethod: tx?.payment_method ?? null,
      paymentReference: tx?.payment_reference ?? null,
    });
    paymentsByPo.set(pay.purchase_order_id, list);
  }

  const poViews: PurchaseOrderView[] = missingTable
    ? []
    : ((posRes.data ?? []) as PurchaseOrderRow[]).map((po) => {
        const vendor = vendorMap.get(po.vendor_id);
        const proj = po.project_id ? projectMap.get(po.project_id) : undefined;
        return {
          ...po,
          vendorName: vendor?.name ?? 'Unknown Vendor',
          vendorCode: vendor?.vendor_code ?? null,
          projectCode: proj?.code ?? null,
          projectName: proj?.name ?? null,
          creatorName: profileMap.get(po.created_by) ?? 'Staff',
          approverName: po.approved_by ? profileMap.get(po.approved_by) ?? 'CEO' : null,
          items: itemsByPo.get(po.id) ?? [],
          payments: paymentsByPo.get(po.id) ?? [],
        };
      });

  const settledExpenses: SettledExpenseOption[] = Array.from(txMap.values()).map((tx) => {
    const amountNgn = Number(tx.amount_ngn ?? 0);
    const allocatedNgn = allocatedByTxId.get(tx.id) ?? 0;
    const proj = tx.project_id ? projectMap.get(tx.project_id) : undefined;
    return {
      id: tx.id,
      txCode: tx.tx_code,
      title: tx.title,
      counterparty: tx.counterparty,
      amountNgn,
      allocatedNgn,
      availableNgn: Math.max(0, Math.round((amountNgn - allocatedNgn) * 100) / 100),
      paymentMethod: tx.payment_method,
      paymentReference: tx.payment_reference,
      paidDate: tx.paid_date ?? tx.transaction_date,
      projectId: tx.project_id,
      projectCode: proj?.code ?? null,
    };
  });

  return (
    <PortalShell
      fullName={profile.full_name}
      role={profile.role_code}
      permissions={permissions}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <PageHeader
            title="Procurement"
            description="Manage suppliers, draft and approve purchase orders (CEO-only approval), receive deliveries into warehouse stock, and link or record supplier payments."
          />
          <Link
            href="/portal/inventory"
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-md border border-border bg-white px-4 text-sm font-semibold text-brand-navy hover:bg-secondary/50"
          >
            <Package className="size-4" aria-hidden="true" />
            Open Inventory
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>

        {missingTable ? (
          <Card className="border-amber-300 bg-amber-50">
            <CardContent className="flex items-start gap-3 py-5 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold">Phase 13 migration not applied yet</p>
                <p>
                  Run{' '}
                  <code className="rounded bg-amber-100 px-1.5 py-0.5 text-xs">
                    supabase/migrations/20261230000013_phase13_procurement_inventory.sql
                  </code>{' '}
                  in Supabase SQL Editor first.
                </p>
              </div>
            </CardContent>
          </Card>
        ) : (
          <ProcurementWorkbench
            initialTab={initialTab}
            defaultProjectId={defaultProjectId}
            vendors={vendors}
            purchaseOrders={poViews}
            settledExpenses={settledExpenses}
            projects={projectOptions}
            inventorySkus={skuOptions}
            isCeo={isCeo}
            canManageProcurement={canManageProcurement}
            canReceiveGoods={canReceiveGoods}
            canRecordPayments={canRecordPayments}
          />
        )}
      </div>
    </PortalShell>
  );
}

export default function ProcurementPage(props: ProcurementPageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <LoadingState rows={6} />
        </div>
      }
    >
      <ProcurementContent {...props} />
    </Suspense>
  );
}