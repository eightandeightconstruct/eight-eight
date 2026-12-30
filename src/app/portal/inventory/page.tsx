import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { AlertTriangle, ArrowRight, ShoppingCart } from 'lucide-react';
import { PortalShell } from '@/components/dashboard/portal-shell';
import { LoadingState } from '@/components/shared/loading-state';
import { PageHeader } from '@/components/shared/page-header';
import { Card, CardContent } from '@/components/ui/card';
import {
  InventoryWorkbench,
  type InventoryProjectOption,
  type InventoryTab,
} from '@/features/inventory/components/inventory-workbench';
import {
  getStockLevelState,
  isMissingProcurementTableError,
  roundMoney,
} from '@/lib/procurement-utils';
import { requireRoleForPage } from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import type {
  InventoryItemRow,
  InventoryItemView,
  StockMovementRow,
  StockMovementView,
} from '@/types/procurement';

export const metadata: Metadata = {
  title: 'Inventory',
};

export const instant = false;

interface InventoryPageProps {
  searchParams: Promise<{ tab?: string | string[] }>;
}

function firstParam(value?: string | string[]): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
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

async function InventoryContent({ searchParams }: InventoryPageProps) {
  const { profile, permissions } = await requireRoleForPage(['CEO', 'ADMIN']);

  const isCeo = profile.role_code === 'CEO';
  const canManageInventory = isCeo || Boolean(permissions['inventory.manage']);
  if (!canManageInventory) {
    redirect('/portal/unauthorized');
  }

  const sp = await searchParams;
  const initialTab: InventoryTab = firstParam(sp.tab) === 'ledger' ? 'ledger' : 'catalog';

  const supabase = await createClient();

  const [itemsRes, movesRes, projectsRes, posRes, profilesRes] = await Promise.all([
    supabase
      .from('inventory_items')
      .select('*')
      .order('name', { ascending: true })
      .limit(300),
    supabase
      .from('stock_movements')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(300),
    supabase
      .from('projects')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200),
    supabase.from('purchase_orders').select('id, po_code').limit(300),
    supabase.from('profiles').select('id, full_name').limit(200),
  ]);

  const missingTable =
    isMissingProcurementTableError(itemsRes.error?.code) ||
    isMissingProcurementTableError(movesRes.error?.code);

  const profileMap = new Map<string, string>();
  for (const p of (profilesRes.data ?? []) as Array<{ id: string; full_name: string }>) {
    profileMap.set(p.id, p.full_name);
  }

  const poMap = new Map<string, string>();
  for (const po of (posRes.data ?? []) as Array<{ id: string; po_code: string }>) {
    poMap.set(po.id, po.po_code);
  }

  const projectOptions: InventoryProjectOption[] = [];
  const projectMap = new Map<string, { code: string; name: string }>();
  for (const raw of (projectsRes.data ?? []) as Record<string, unknown>[]) {
    const id = String(raw.id ?? '');
    if (!id) continue;
    const code = pickStr(raw, ['project_code', 'code']);
    const name = pickStr(raw, ['name', 'title', 'project_name']) || 'Untitled Project';
    projectOptions.push({ id, code, name });
    projectMap.set(id, { code, name });
  }

  const itemMap = new Map<string, InventoryItemRow>();
  const itemViews: InventoryItemView[] = missingTable
    ? []
    : ((itemsRes.data ?? []) as InventoryItemRow[]).map((item) => {
        itemMap.set(item.id, item);
        const qty = Number(item.quantity_on_hand ?? 0);
        const cost = Number(item.unit_cost_ngn ?? 0);
        return {
          ...item,
          stockLevel: getStockLevelState(qty, item.reorder_level),
          stockValueNgn: roundMoney(Math.max(0, qty) * Math.max(0, cost)),
        };
      });

  const movementViews: StockMovementView[] = missingTable
    ? []
    : ((movesRes.data ?? []) as StockMovementRow[]).map((m) => {
        const item = itemMap.get(m.inventory_item_id);
        const proj = m.project_id ? projectMap.get(m.project_id) : undefined;
        return {
          ...m,
          itemSku: item?.sku ?? null,
          itemName: item?.name ?? null,
          itemUnit: item?.unit ?? null,
          projectCode: proj?.code ?? null,
          projectName: proj?.name ?? null,
          poCode: m.purchase_order_id ? poMap.get(m.purchase_order_id) ?? null : null,
          actorName: profileMap.get(m.created_by) ?? 'Staff',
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
            title="Inventory & Stock Ledger"
            description="Track warehouse SKUs, reorder thresholds, weighted-average unit costs, and immutable stock movements across project issues, returns, and PO receipts."
          />
          <Link
            href="/portal/procurement"
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-md border border-border bg-white px-4 text-sm font-semibold text-brand-navy hover:bg-secondary/50"
          >
            <ShoppingCart className="size-4" aria-hidden="true" />
            Open Procurement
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
          <InventoryWorkbench
            initialTab={initialTab}
            items={itemViews}
            movements={movementViews}
            projects={projectOptions}
            canManageInventory={canManageInventory}
          />
        )}
      </div>
    </PortalShell>
  );
}

export default function InventoryPage(props: InventoryPageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <LoadingState rows={6} />
        </div>
      }
    >
      <InventoryContent {...props} />
    </Suspense>
  );
}