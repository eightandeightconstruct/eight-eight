'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Loader2,
  Package,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import {
  createInventoryItemAction,
  recordStockMovementAction,
  updateInventoryItemAction,
} from '@/features/procurement/actions';
import {
  isInboundMovement,
  stockLevelBadgeClass,
  stockMovementBadgeClass,
} from '@/lib/procurement-utils';
import {
  INVENTORY_CATEGORY_LABELS,
  STOCK_LEVEL_LABELS,
  STOCK_MOVEMENT_TYPE_LABELS,
  type InventoryCategory,
  type InventoryItemView,
  type StockLevelState,
  type StockMovementType,
  type StockMovementView,
} from '@/types/procurement';

export interface InventoryProjectOption {
  id: string;
  code: string;
  name: string;
}

export type InventoryTab = 'catalog' | 'ledger';

type ManualMovementType =
  | 'project_issue'
  | 'project_return'
  | 'adjustment_in'
  | 'adjustment_out';

interface InventoryWorkbenchProps {
  initialTab: InventoryTab;
  items: InventoryItemView[];
  movements: StockMovementView[];
  projects: InventoryProjectOption[];
  canManageInventory: boolean;
}

const INPUT_CLASS =
  'h-9 w-full rounded-md border border-border bg-white px-2.5 text-sm text-brand-navy placeholder:text-muted-foreground/70 focus:border-brand-navy focus:outline-none focus:ring-2 focus:ring-brand-navy/15';

const TEXTAREA_CLASS =
  'min-h-[72px] w-full rounded-md border border-border bg-white px-2.5 py-2 text-sm text-brand-navy placeholder:text-muted-foreground/70 focus:border-brand-navy focus:outline-none focus:ring-2 focus:ring-brand-navy/15';

const LABEL_CLASS = 'block text-xs font-semibold text-brand-navy mb-1';

function todayWatIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function formatMoney(amount: number | string): string {
  const num = Number(amount ?? 0);
  return `NGN ${new Intl.NumberFormat('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(num) ? num : 0)}`;
}

function formatWatDate(isoOrDate: string | null): string {
  if (!isoOrDate) return '—';
  const raw = /^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)
    ? `${isoOrDate}T12:00:00Z`
    : isoOrDate;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  return new Intl.DateTimeFormat('en-NG', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Africa/Lagos',
  }).format(d);
}

// --- Sub-modals ---

function InventoryItemModal({
  existing,
  onClose,
  onSaved,
}: {
  existing?: InventoryItemView | null;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [sku, setSku] = useState(existing?.sku ?? '');
  const [name, setName] = useState(existing?.name ?? '');
  const [category, setCategory] = useState<InventoryCategory>(
    existing?.category ?? 'marine_hardware'
  );
  const [unit, setUnit] = useState(existing?.unit ?? 'pcs');
  const [openingQty, setOpeningQty] = useState('0');
  const [reorderLevel, setReorderLevel] = useState(
    existing ? String(Number(existing.reorder_level ?? 0)) : '5'
  );
  const [unitCostNgn, setUnitCostNgn] = useState('0');
  const [storageLocation, setStorageLocation] = useState(existing?.storage_location ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [isActive, setIsActive] = useState(existing ? existing.is_active : true);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const parsedReorder = Number(reorderLevel);
    if (!Number.isFinite(parsedReorder) || parsedReorder < 0) {
      setError('Reorder level cannot be negative.');
      return;
    }

    startTransition(async () => {
      if (existing) {
        const res = await updateInventoryItemAction({
          itemId: existing.id,
          name,
          category,
          unit,
          reorderLevel: parsedReorder,
          storageLocation,
          description,
          isActive,
        });
        if (!res.ok) {
          setError(res.error ?? 'Could not update inventory SKU.');
          return;
        }
        onSaved(`Updated ${existing.sku} (${name.trim()}).`);
      } else {
        const parsedQty = Number(openingQty);
        const parsedCost = Number(unitCostNgn);
        if (!Number.isFinite(parsedQty) || parsedQty < 0) {
          setError('Opening quantity cannot be negative.');
          return;
        }
        if (!Number.isFinite(parsedCost) || parsedCost < 0) {
          setError('Unit cost cannot be negative.');
          return;
        }

        const res = await createInventoryItemAction({
          sku,
          name,
          category,
          unit,
          openingQty: parsedQty,
          reorderLevel: parsedReorder,
          unitCostNgn: parsedCost,
          storageLocation,
          description,
        });
        if (!res.ok || !res.data) {
          setError(res.error ?? 'Could not create inventory SKU.');
          return;
        }
        onSaved(`Created SKU ${res.data.sku} (${name.trim()}).`);
      }
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-brand-navy/50 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={existing ? 'Edit Inventory SKU' : 'Add Inventory SKU'}
    >
      <div className="my-4 w-full max-w-xl rounded-xl border border-border bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-border px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-brand-navy">
              {existing ? `Edit SKU — ${existing.sku}` : 'Add New Inventory SKU'}
            </h2>
            <p className="text-xs text-muted-foreground">
              {existing
                ? 'Stock quantity and unit cost are protected; adjust them via Record Movement or PO Receiving.'
                : 'Opening stock automatically posts an opening_balance entry to the stock ledger.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            aria-label="Close modal"
            className="rounded p-1 text-muted-foreground hover:bg-secondary"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error ? (
            <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="inv-name" className={LABEL_CLASS}>
                Item Name <span className="text-red-600">*</span>
              </label>
              <input
                id="inv-name"
                type="text"
                required
                minLength={2}
                maxLength={160}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. M16 Marine Stainless Hex Bolt"
                className={INPUT_CLASS}
              />
            </div>

            {!existing ? (
              <div>
                <label htmlFor="inv-sku" className={LABEL_CLASS}>
                  SKU (Auto if blank)
                </label>
                <input
                  id="inv-sku"
                  type="text"
                  maxLength={40}
                  value={sku}
                  onChange={(e) => setSku(e.target.value.toUpperCase())}
                  placeholder="SKU-..."
                  className={INPUT_CLASS}
                />
              </div>
            ) : null}

            <div>
              <label htmlFor="inv-cat" className={LABEL_CLASS}>
                Category
              </label>
              <select
                id="inv-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as InventoryCategory)}
                className={INPUT_CLASS}
              >
                {(Object.keys(INVENTORY_CATEGORY_LABELS) as InventoryCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {INVENTORY_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="inv-unit" className={LABEL_CLASS}>
                Unit <span className="text-red-600">*</span>
              </label>
              <input
                id="inv-unit"
                type="text"
                required
                maxLength={40}
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="pcs, bags, litres, lengths"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="inv-reorder" className={LABEL_CLASS}>
                Low-Stock Reorder Level
              </label>
              <input
                id="inv-reorder"
                type="number"
                step="any"
                min="0"
                value={reorderLevel}
                onChange={(e) => setReorderLevel(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            {!existing ? (
              <>
                <div>
                  <label htmlFor="inv-open-qty" className={LABEL_CLASS}>
                    Opening Quantity
                  </label>
                  <input
                    id="inv-open-qty"
                    type="number"
                    step="any"
                    min="0"
                    value={openingQty}
                    onChange={(e) => setOpeningQty(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="inv-open-cost" className={LABEL_CLASS}>
                    Opening Unit Cost (NGN)
                  </label>
                  <input
                    id="inv-open-cost"
                    type="number"
                    step="0.01"
                    min="0"
                    value={unitCostNgn}
                    onChange={(e) => setUnitCostNgn(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </>
            ) : null}

            <div className="sm:col-span-2">
              <label htmlFor="inv-loc" className={LABEL_CLASS}>
                Storage Location
              </label>
              <input
                id="inv-loc"
                type="text"
                maxLength={160}
                value={storageLocation}
                onChange={(e) => setStorageLocation(e.target.value)}
                placeholder="e.g. Main Yard — Rack B2"
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="inv-desc" className={LABEL_CLASS}>
                Description / Spec
              </label>
              <textarea
                id="inv-desc"
                maxLength={1200}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={TEXTAREA_CLASS}
              />
            </div>

            {existing ? (
              <label className="flex items-center gap-2 text-xs font-medium text-brand-navy sm:col-span-2">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="size-4 rounded border-border"
                />
                SKU is active (visible in PO dropdowns &amp; alerts)
              </label>
            ) : null}
          </div>

          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="h-9 rounded-md border border-border bg-white px-4 text-sm font-medium text-brand-navy"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-navy px-4 text-sm font-semibold text-white hover:bg-brand-navy-light disabled:opacity-60"
            >
              {isPending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              {existing ? 'Update SKU' : 'Create SKU'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function StockMovementModal({
  item,
  projects,
  defaultType,
  onClose,
  onDone,
}: {
  item: InventoryItemView;
  projects: InventoryProjectOption[];
  defaultType: ManualMovementType;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [movementType, setMovementType] = useState<ManualMovementType>(defaultType);
  const [quantityInput, setQuantityInput] = useState('');
  const [projectId, setProjectId] = useState('');
  const [unitCostInput, setUnitCostInput] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [referenceNote, setReferenceNote] = useState('');
  const [movementDate, setMovementDate] = useState(todayWatIso());
  const [error, setError] = useState<string | null>(null);

  const onHand = Number(item.quantity_on_hand ?? 0);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const qty = Number(quantityInput);
    if (!Number.isFinite(qty) || qty <= 0) {
      setError('Quantity must be greater than zero.');
      return;
    }
    if (movementType === 'project_issue' && !projectId) {
      setError('Select a project when issuing stock to site.');
      return;
    }
    if (
      (movementType === 'project_issue' || movementType === 'adjustment_out') &&
      qty > onHand + 0.0005
    ) {
      setError(`Insufficient stock (on hand: ${onHand} ${item.unit}).`);
      return;
    }

    const costVal =
      movementType === 'adjustment_in' && unitCostInput.trim() !== ''
        ? Number(unitCostInput)
        : undefined;
    if (costVal !== undefined && (!Number.isFinite(costVal) || costVal < 0)) {
      setError('Enter a valid non-negative unit cost.');
      return;
    }

    startTransition(async () => {
      const res = await recordStockMovementAction({
        inventoryItemId: item.id,
        movementType,
        quantity: qty,
        projectId,
        unitCostNgn: costVal,
        recipientName,
        referenceNote,
        movementDate,
      });
      if (!res.ok || !res.data) {
        setError(res.error ?? 'Could not record stock movement.');
        return;
      }
      onDone(
        `Recorded ${res.data.movementCode} on ${item.sku}. New balance: ${res.data.quantityAfter} ${item.unit}.`
      );
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-brand-navy/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Record Stock Movement"
    >
      <div className="w-full max-w-lg rounded-xl border border-border bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-border px-5 py-4">
          <div>
            <h3 className="text-base font-bold text-brand-navy">
              Record Stock Movement — {item.sku}
            </h3>
            <p className="text-xs text-muted-foreground">
              {item.name} &bull; On Hand:{' '}
              <strong className="text-brand-navy">
                {onHand} {item.unit}
              </strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            aria-label="Close modal"
            className="rounded p-1 text-muted-foreground hover:bg-secondary"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error ? (
            <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="stk-type" className={LABEL_CLASS}>
                Movement Type
              </label>
              <select
                id="stk-type"
                value={movementType}
                onChange={(e) => setMovementType(e.target.value as ManualMovementType)}
                className={INPUT_CLASS}
              >
                <option value="project_issue">Project Issue (Out)</option>
                <option value="project_return">Project Return (In)</option>
                <option value="adjustment_in">Stock Adjustment (In)</option>
                <option value="adjustment_out">Stock Adjustment (Out)</option>
              </select>
            </div>
            <div>
              <label htmlFor="stk-qty" className={LABEL_CLASS}>
                Quantity ({item.unit}) <span className="text-red-600">*</span>
              </label>
              <input
                id="stk-qty"
                type="number"
                required
                step="any"
                min="0.001"
                value={quantityInput}
                onChange={(e) => setQuantityInput(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="stk-project" className={LABEL_CLASS}>
                Project {movementType === 'project_issue' ? <span className="text-red-600">*</span> : '(Optional)'}
              </label>
              <select
                id="stk-project"
                required={movementType === 'project_issue'}
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">
                  {movementType === 'project_issue'
                    ? '— Select destination project —'
                    : '— General warehouse —'}
                </option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code ? `${p.code} — ` : ''}
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            {movementType === 'adjustment_in' ? (
              <div>
                <label htmlFor="stk-cost" className={LABEL_CLASS}>
                  Unit Cost Override (NGN)
                </label>
                <input
                  id="stk-cost"
                  type="number"
                  step="0.01"
                  min="0"
                  value={unitCostInput}
                  onChange={(e) => setUnitCostInput(e.target.value)}
                  placeholder="Optional"
                  className={INPUT_CLASS}
                />
              </div>
            ) : null}

            <div>
              <label htmlFor="stk-date" className={LABEL_CLASS}>
                Date (WAT)
              </label>
              <input
                id="stk-date"
                type="date"
                required
                value={movementDate}
                onChange={(e) => setMovementDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="stk-recipient" className={LABEL_CLASS}>
                Collected / Returned By
              </label>
              <input
                id="stk-recipient"
                type="text"
                maxLength={160}
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Site supervisor / storekeeper"
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="stk-note" className={LABEL_CLASS}>
                Reference / Reason Note
              </label>
              <input
                id="stk-note"
                type="text"
                maxLength={500}
                value={referenceNote}
                onChange={(e) => setReferenceNote(e.target.value)}
                placeholder="e.g. Site requisition #14 / stock count variance"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="h-9 rounded-md border border-border bg-white px-4 text-sm font-medium text-brand-navy"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-navy px-4 text-sm font-semibold text-white hover:bg-brand-navy-light disabled:opacity-60"
            >
              {isPending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              Post Movement
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// --- Main Workbench ---

export function InventoryWorkbench({
  initialTab,
  items,
  movements,
  projects,
  canManageInventory,
}: InventoryWorkbenchProps) {
  const router = useRouter();
  const [tab, setTab] = useState<InventoryTab>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | InventoryCategory>('all');
  const [levelFilter, setLevelFilter] = useState<'all' | StockLevelState>('all');
  const [moveTypeFilter, setMoveTypeFilter] = useState<'all' | StockMovementType>('all');

  const [banner, setBanner] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [modalSeq, setModalSeq] = useState(1);
  const [itemModal, setItemModal] = useState<{
    key: string;
    existing?: InventoryItemView | null;
  } | null>(null);
  const [moveModal, setMoveModal] = useState<{
    key: string;
    item: InventoryItemView;
    defaultType: ManualMovementType;
  } | null>(null);

  const kpis = useMemo(() => {
    let activeCount = 0;
    let totalValue = 0;
    let lowCount = 0;
    let outCount = 0;
    for (const item of items) {
      if (item.is_active) activeCount += 1;
      totalValue += item.stockValueNgn;
      if (item.is_active && item.stockLevel === 'low_stock') lowCount += 1;
      if (item.is_active && item.stockLevel === 'out_of_stock') outCount += 1;
    }
    return { activeCount, totalValue, lowCount, outCount };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (levelFilter !== 'all' && item.stockLevel !== levelFilter) return false;
      if (!q) return true;
      return (
        item.sku.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        (item.storage_location ?? '').toLowerCase().includes(q)
      );
    });
  }, [categoryFilter, items, levelFilter, searchQuery]);

  const filteredMovements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return movements.filter((m) => {
      if (moveTypeFilter !== 'all' && m.movement_type !== moveTypeFilter) return false;
      if (!q) return true;
      return (
        m.movement_code.toLowerCase().includes(q) ||
        (m.itemSku ?? '').toLowerCase().includes(q) ||
        (m.itemName ?? '').toLowerCase().includes(q) ||
        (m.projectCode ?? '').toLowerCase().includes(q) ||
        (m.poCode ?? '').toLowerCase().includes(q) ||
        (m.recipient_name ?? '').toLowerCase().includes(q)
      );
    });
  }, [moveTypeFilter, movements, searchQuery]);

  function openNewItem() {
    const seq = modalSeq;
    setModalSeq(seq + 1);
    setItemModal({ key: `item-new-${seq}`, existing: null });
  }

  function openEditItem(item: InventoryItemView) {
    const seq = modalSeq;
    setModalSeq(seq + 1);
    setItemModal({ key: `item-edit-${item.id}-${seq}`, existing: item });
  }

  function openMove(item: InventoryItemView, defaultType: ManualMovementType) {
    const seq = modalSeq;
    setModalSeq(seq + 1);
    setMoveModal({ key: `move-${item.id}-${seq}`, item, defaultType });
  }

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-brand-navy bg-brand-navy text-white">
          <CardContent className="pt-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-white/75">
              Total Stock Value
            </p>
            <p className="mt-2 text-2xl font-bold tabular-nums">
              {formatMoney(kpis.totalValue)}
            </p>
            <p className="mt-1 text-xs text-white/70">At weighted-average cost</p>
          </CardContent>
        </Card>
        <Card className="border-border bg-white">
          <CardContent className="pt-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Active SKUs
            </p>
            <p className="mt-2 text-2xl font-bold text-brand-navy tabular-nums">
              {kpis.activeCount}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">{items.length} total catalog items</p>
          </CardContent>
        </Card>
        <Card className="border-border bg-white">
          <CardContent className="pt-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Low Stock Alerts
            </p>
            <p className="mt-2 text-2xl font-bold text-amber-700 tabular-nums">
              {kpis.lowCount}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">At or below reorder level</p>
          </CardContent>
        </Card>
        <Card className="border-border bg-white">
          <CardContent className="pt-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Out of Stock
            </p>
            <p className="mt-2 text-2xl font-bold text-red-700 tabular-nums">
              {kpis.outCount}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">Needs replenishment PO</p>
          </CardContent>
        </Card>
      </div>

      {/* Feedback Banner */}
      {banner ? (
        <div
          role={banner.kind === 'error' ? 'alert' : 'status'}
          className={`flex items-start justify-between gap-3 rounded-md border px-4 py-3 text-sm ${
            banner.kind === 'error'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          <div className="flex items-start gap-2">
            {banner.kind === 'error' ? (
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Dismiss notification"
            className="rounded p-0.5 hover:bg-black/5"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Tabs & Primary CTA */}
      <div className="flex flex-col justify-between gap-3 border-b border-border pb-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('catalog')}
            className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold ${
              tab === 'catalog'
                ? 'border-brand-navy bg-brand-navy text-white'
                : 'border-border bg-white text-brand-navy hover:bg-secondary/50'
            }`}
          >
            <Package className="size-3.5" aria-hidden="true" />
            Stock Catalog ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('ledger')}
            className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold ${
              tab === 'ledger'
                ? 'border-brand-navy bg-brand-navy text-white'
                : 'border-border bg-white text-brand-navy hover:bg-secondary/50'
            }`}
          >
            <ClipboardList className="size-3.5" aria-hidden="true" />
            Movements Ledger ({movements.length})
          </button>
        </div>

        {canManageInventory ? (
          <button
            type="button"
            onClick={openNewItem}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-navy px-3 text-xs font-semibold text-white hover:bg-brand-navy-light"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            Add Inventory SKU
          </button>
        ) : null}
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              tab === 'catalog'
                ? 'Search SKU, item name, location...'
                : 'Search movement, SKU, project, PO...'
            }
            className={`${INPUT_CLASS} pl-8`}
          />
        </div>

        {tab === 'catalog' ? (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as 'all' | InventoryCategory)
              }
              className="h-9 rounded-md border border-border bg-white px-2.5 text-xs text-brand-navy"
            >
              <option value="all">All Categories</option>
              {(Object.keys(INVENTORY_CATEGORY_LABELS) as InventoryCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {INVENTORY_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>

            {(['all', 'in_stock', 'low_stock', 'out_of_stock'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setLevelFilter(lvl)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                  levelFilter === lvl
                    ? 'border-brand-navy bg-brand-navy text-white'
                    : 'border-border bg-white text-muted-foreground hover:text-brand-navy'
                }`}
              >
                {lvl === 'all' ? 'All Levels' : STOCK_LEVEL_LABELS[lvl]}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                'all',
                'opening_balance',
                'po_receipt',
                'project_issue',
                'project_return',
                'adjustment_in',
                'adjustment_out',
              ] as const
            ).map((mt) => (
              <button
                key={mt}
                type="button"
                onClick={() => setMoveTypeFilter(mt)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                  moveTypeFilter === mt
                    ? 'border-brand-navy bg-brand-navy text-white'
                    : 'border-border bg-white text-muted-foreground hover:text-brand-navy'
                }`}
              >
                {mt === 'all' ? 'All Types' : STOCK_MOVEMENT_TYPE_LABELS[mt].split(' (')[0]}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* TAB 1: STOCK CATALOG */}
      {tab === 'catalog' ? (
        <div className="overflow-x-auto rounded-lg border border-border bg-white">
          {filteredItems.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              No inventory SKUs match your filter yet. Click <strong>Add Inventory SKU</strong> to
              create your first warehouse item.
            </div>
          ) : (
            <table className="w-full min-w-[820px] border-collapse text-left text-xs">
              <thead className="bg-secondary/50 text-brand-navy">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">SKU / Item</th>
                  <th className="px-3 py-2.5 font-semibold">Category</th>
                  <th className="px-3 py-2.5 text-right font-semibold">On Hand</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Avg Cost</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Value</th>
                  <th className="px-3 py-2.5 font-semibold">Status</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredItems.map((item) => {
                  const qty = Number(item.quantity_on_hand ?? 0);
                  return (
                    <tr key={item.id} className={!item.is_active ? 'opacity-60' : undefined}>
                      <td className="px-3 py-3">
                        <p className="font-mono font-bold text-brand-navy">{item.sku}</p>
                        <p className="font-semibold text-brand-navy">{item.name}</p>
                        {item.storage_location ? (
                          <p className="text-[11px] text-muted-foreground">
                            Loc: {item.storage_location}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 text-muted-foreground">
                        {INVENTORY_CATEGORY_LABELS[item.category]}
                      </td>
                      <td className="px-3 py-3 text-right font-bold text-brand-navy tabular-nums">
                        {qty} {item.unit}
                        <p className="text-[10px] font-normal text-muted-foreground">
                          Reorder: {Number(item.reorder_level ?? 0)}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {formatMoney(item.unit_cost_ngn)}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-brand-navy tabular-nums">
                        {formatMoney(item.stockValueNgn)}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${stockLevelBadgeClass(
                            item.stockLevel
                          )}`}
                        >
                          {item.stockLevel !== 'in_stock' ? (
                            <AlertTriangle className="size-3" aria-hidden="true" />
                          ) : null}
                          {STOCK_LEVEL_LABELS[item.stockLevel]}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        {canManageInventory ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openMove(item, 'project_issue')}
                              disabled={qty <= 0}
                              className="inline-flex h-7 items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-40"
                            >
                              <ArrowUpRight className="size-3" aria-hidden="true" />
                              Issue
                            </button>
                            <button
                              type="button"
                              onClick={() => openMove(item, 'project_return')}
                              className="inline-flex h-7 items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
                            >
                              <ArrowDownLeft className="size-3" aria-hidden="true" />
                              Return / Adj
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditItem(item)}
                              aria-label={`Edit ${item.sku}`}
                              className="inline-flex h-7 items-center rounded border border-border bg-white px-2 text-brand-navy hover:bg-secondary/50"
                            >
                              <Edit3 className="size-3" aria-hidden="true" />
                            </button>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      ) : null}

      {/* TAB 2: MOVEMENTS LEDGER */}
      {tab === 'ledger' ? (
        <div className="overflow-x-auto rounded-lg border border-border bg-white">
          {filteredMovements.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              No stock movements logged yet. Every opening balance, PO receipt, project issue,
              return, and adjustment appends here permanently.
            </div>
          ) : (
            <table className="w-full min-w-[860px] border-collapse text-left text-xs">
              <thead className="bg-secondary/50 text-brand-navy">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Ref / Date</th>
                  <th className="px-3 py-2.5 font-semibold">Item</th>
                  <th className="px-3 py-2.5 font-semibold">Type</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Delta</th>
                  <th className="px-3 py-2.5 text-right font-semibold">After</th>
                  <th className="px-3 py-2.5 font-semibold">Reference / Project</th>
                  <th className="px-3 py-2.5 font-semibold">By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredMovements.map((m) => {
                  const delta = Number(m.quantity_delta ?? 0);
                  const inbound = isInboundMovement(m.movement_type);
                  return (
                    <tr key={m.id}>
                      <td className="px-3 py-2.5">
                        <p className="font-mono font-bold text-brand-navy">{m.movement_code}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {formatWatDate(m.movement_date)}
                        </p>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-mono font-semibold text-brand-navy">
                          {m.itemSku ?? '—'}
                        </p>
                        <p className="text-muted-foreground">{m.itemName ?? '—'}</p>
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${stockMovementBadgeClass(
                            m.movement_type
                          )}`}
                        >
                          {STOCK_MOVEMENT_TYPE_LABELS[m.movement_type]}
                        </span>
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-bold tabular-nums ${
                          inbound ? 'text-emerald-700' : 'text-amber-800'
                        }`}
                      >
                        {delta > 0 ? `+${delta}` : delta} {m.itemUnit ?? ''}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-brand-navy tabular-nums">
                        {Number(m.quantity_after ?? 0)} {m.itemUnit ?? ''}
                      </td>
                      <td className="px-3 py-2.5 text-muted-foreground">
                        {m.poCode ? (
                          <span className="mr-1.5 rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-800">
                            {m.poCode}
                          </span>
                        ) : null}
                        {m.projectCode ? (
                          <span className="mr-1.5 rounded bg-secondary px-1.5 py-0.5 text-[10px] font-semibold text-brand-navy">
                            {m.projectCode}
                          </span>
                        ) : null}
                        {m.recipient_name ? <span>{m.recipient_name} — </span> : null}
                        {m.reference_note ?? '—'}
                      </td>
                      <td className="px-3 py-2.5 text-muted-foreground">{m.actorName}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      ) : null}

      {/* Modals */}
      {itemModal ? (
        <InventoryItemModal
          key={itemModal.key}
          existing={itemModal.existing}
          onClose={() => setItemModal(null)}
          onSaved={(msg) => {
            setItemModal(null);
            setBanner({ kind: 'success', text: msg });
            router.refresh();
          }}
        />
      ) : null}

      {moveModal ? (
        <StockMovementModal
          key={moveModal.key}
          item={moveModal.item}
          projects={projects}
          defaultType={moveModal.defaultType}
          onClose={() => setMoveModal(null)}
          onDone={(msg) => {
            setMoveModal(null);
            setBanner({ kind: 'success', text: msg });
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}