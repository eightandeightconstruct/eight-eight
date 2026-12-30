import type {
  PurchaseOrderPaymentStatus,
  PurchaseOrderStatus,
  StockLevelState,
  StockMovementType,
  VendorStatus,
} from '@/types/procurement';

export interface PoLineCalculationInput {
  quantityOrdered: number;
  unitPriceNgn: number;
}

export interface PoTotals {
  subtotal: number;
  discount: number;
  taxable: number;
  vat: number;
  total: number;
}

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function roundQty(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

export function computePoTotals(
  items: readonly PoLineCalculationInput[],
  discountInput: number,
  vatRateInput: number
): PoTotals {
  let rawSubtotal = 0;
  for (const item of items) {
    const qty = Number(item.quantityOrdered);
    const price = Number(item.unitPriceNgn);
    if (Number.isFinite(qty) && qty > 0 && Number.isFinite(price) && price >= 0) {
      rawSubtotal += roundMoney(qty * price);
    }
  }

  const subtotal = roundMoney(rawSubtotal);
  const rawDiscount = Number.isFinite(discountInput) && discountInput > 0 ? discountInput : 0;
  const discount = roundMoney(Math.min(rawDiscount, subtotal));
  const taxable = roundMoney(Math.max(0, subtotal - discount));
  const vatRate = Number.isFinite(vatRateInput) && vatRateInput > 0 ? Math.min(vatRateInput, 50) : 0;
  const vat = roundMoney(taxable * (vatRate / 100));
  const total = roundMoney(taxable + vat);

  return { subtotal, discount, taxable, vat, total };
}

export function computeWeightedAverageCost(
  currentQty: number,
  currentUnitCost: number,
  incomingQty: number,
  incomingUnitCost: number
): number {
  const safeCurrentQty = Number.isFinite(currentQty) && currentQty > 0 ? currentQty : 0;
  const safeCurrentCost = Number.isFinite(currentUnitCost) && currentUnitCost >= 0 ? currentUnitCost : 0;
  const safeIncomingQty = Number.isFinite(incomingQty) && incomingQty > 0 ? incomingQty : 0;
  const safeIncomingCost = Number.isFinite(incomingUnitCost) && incomingUnitCost >= 0 ? incomingUnitCost : 0;

  if (safeIncomingQty <= 0) return roundMoney(safeCurrentCost);
  if (safeCurrentQty <= 0) return roundMoney(safeIncomingCost);

  const combinedQty = safeCurrentQty + safeIncomingQty;
  const totalValue = safeCurrentQty * safeCurrentCost + safeIncomingQty * safeIncomingCost;
  return roundMoney(totalValue / combinedQty);
}

export function getStockLevelState(
  quantityOnHand: number | string,
  reorderLevel: number | string
): StockLevelState {
  const qty = Number(quantityOnHand);
  const reorder = Number(reorderLevel);
  if (!Number.isFinite(qty) || qty <= 0) return 'out_of_stock';
  if (Number.isFinite(reorder) && reorder > 0 && qty <= reorder) return 'low_stock';
  return 'in_stock';
}

export function isInboundMovement(movementType: StockMovementType): boolean {
  return (
    movementType === 'opening_balance' ||
    movementType === 'po_receipt' ||
    movementType === 'project_return' ||
    movementType === 'adjustment_in'
  );
}

export function isMissingProcurementTableError(code?: string | null): boolean {
  return code === 'PGRST205' || code === '42P01';
}

export function vendorStatusBadgeClass(status: VendorStatus): string {
  switch (status) {
    case 'active':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'inactive':
      return 'border-slate-200 bg-slate-100 text-slate-700';
    case 'blacklisted':
      return 'border-red-200 bg-red-50 text-red-700';
  }
}

export function poStatusBadgeClass(status: PurchaseOrderStatus): string {
  switch (status) {
    case 'draft':
      return 'border-slate-200 bg-slate-100 text-slate-700';
    case 'pending_approval':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'approved':
      return 'border-sky-200 bg-sky-50 text-sky-800';
    case 'partially_received':
      return 'border-indigo-200 bg-indigo-50 text-indigo-800';
    case 'received':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'cancelled':
      return 'border-red-200 bg-red-50 text-red-700';
  }
}

export function poPaymentStatusBadgeClass(status: PurchaseOrderPaymentStatus): string {
  switch (status) {
    case 'unpaid':
      return 'border-slate-200 bg-slate-100 text-slate-700';
    case 'partially_paid':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'paid':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
  }
}

export function stockLevelBadgeClass(state: StockLevelState): string {
  switch (state) {
    case 'in_stock':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    case 'low_stock':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'out_of_stock':
      return 'border-red-200 bg-red-50 text-red-700';
  }
}

export function stockMovementBadgeClass(movementType: StockMovementType): string {
  return isInboundMovement(movementType)
    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
    : 'border-amber-200 bg-amber-50 text-amber-800';
}