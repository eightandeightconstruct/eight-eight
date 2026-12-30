import type { PaymentMethod } from '@/types/finance';

export type VendorStatus = 'active' | 'inactive' | 'blacklisted';

export type PurchaseOrderStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'partially_received'
  | 'received'
  | 'cancelled';

export type PurchaseOrderPaymentStatus = 'unpaid' | 'partially_paid' | 'paid';

export type InventoryCategory =
  | 'marine_hardware'
  | 'structural_steel'
  | 'timber_aggregates'
  | 'concrete_cement'
  | 'fasteners_bolts'
  | 'pipes_fittings'
  | 'electrical'
  | 'safety_ppe'
  | 'consumables'
  | 'fuel_lubricants'
  | 'other';

export type StockMovementType =
  | 'opening_balance'
  | 'po_receipt'
  | 'project_issue'
  | 'project_return'
  | 'adjustment_in'
  | 'adjustment_out';

export type StockLevelState = 'in_stock' | 'low_stock' | 'out_of_stock';

export const VENDOR_STATUS_LABELS: Record<VendorStatus, string> = {
  active: 'Active',
  inactive: 'Inactive',
  blacklisted: 'Blacklisted',
};

export const PO_STATUS_LABELS: Record<PurchaseOrderStatus, string> = {
  draft: 'Draft',
  pending_approval: 'Pending CEO Approval',
  approved: 'Approved',
  partially_received: 'Partially Received',
  received: 'Received',
  cancelled: 'Cancelled',
};

export const PO_PAYMENT_STATUS_LABELS: Record<PurchaseOrderPaymentStatus, string> = {
  unpaid: 'Unpaid',
  partially_paid: 'Partially Paid',
  paid: 'Paid',
};

export const INVENTORY_CATEGORY_LABELS: Record<InventoryCategory, string> = {
  marine_hardware: 'Marine Hardware',
  structural_steel: 'Structural Steel',
  timber_aggregates: 'Timber & Aggregates',
  concrete_cement: 'Concrete & Cement',
  fasteners_bolts: 'Fasteners & Bolts',
  pipes_fittings: 'Pipes & Fittings',
  electrical: 'Electrical',
  safety_ppe: 'Safety & PPE',
  consumables: 'Consumables',
  fuel_lubricants: 'Fuel & Lubricants',
  other: 'Other',
};

export const STOCK_MOVEMENT_TYPE_LABELS: Record<StockMovementType, string> = {
  opening_balance: 'Opening Balance',
  po_receipt: 'PO Receipt (In)',
  project_issue: 'Project Issue (Out)',
  project_return: 'Project Return (In)',
  adjustment_in: 'Stock Adjustment (In)',
  adjustment_out: 'Stock Adjustment (Out)',
};

export const STOCK_LEVEL_LABELS: Record<StockLevelState, string> = {
  in_stock: 'In Stock',
  low_stock: 'Low Stock',
  out_of_stock: 'Out of Stock',
};

export interface VendorRow {
  id: string;
  vendor_code: string;
  name: string;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  category: string | null;
  tax_id: string | null;
  bank_name: string | null;
  bank_account_name: string | null;
  bank_account_number: string | null;
  notes: string | null;
  status: VendorStatus;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface PurchaseOrderRow {
  id: string;
  po_code: string;
  vendor_id: string;
  project_id: string | null;
  title: string;
  status: PurchaseOrderStatus;
  payment_status: PurchaseOrderPaymentStatus;
  order_date: string;
  expected_delivery_date: string | null;
  currency: string;
  subtotal_ngn: number | string;
  discount_ngn: number | string;
  vat_rate: number | string;
  vat_ngn: number | string;
  total_ngn: number | string;
  amount_paid_ngn: number | string;
  balance_due_ngn: number | string;
  delivery_location: string | null;
  terms: string | null;
  notes: string | null;
  approved_by: string | null;
  approved_at: string | null;
  cancelled_by: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface PurchaseOrderItemRow {
  id: string;
  purchase_order_id: string;
  inventory_item_id: string | null;
  description: string;
  unit: string;
  quantity_ordered: number | string;
  quantity_received: number | string;
  unit_price_ngn: number | string;
  line_total_ngn: number | string;
  sort_order: number;
  created_at: string;
}

export interface PurchaseOrderPaymentRow {
  id: string;
  purchase_order_id: string;
  transaction_id: string;
  amount_ngn: number | string;
  status: 'active' | 'voided';
  note: string | null;
  linked_by: string;
  created_at: string;
}

export interface PurchaseOrderPaymentView extends PurchaseOrderPaymentRow {
  txCode: string | null;
  txDate: string | null;
  paymentMethod: PaymentMethod | null;
  paymentReference: string | null;
}

export interface PurchaseOrderView extends PurchaseOrderRow {
  vendorName: string;
  vendorCode: string | null;
  projectCode: string | null;
  projectName: string | null;
  creatorName: string;
  approverName: string | null;
  items: PurchaseOrderItemRow[];
  payments: PurchaseOrderPaymentView[];
}

export interface InventoryItemRow {
  id: string;
  sku: string;
  name: string;
  category: InventoryCategory;
  unit: string;
  quantity_on_hand: number | string;
  reorder_level: number | string;
  unit_cost_ngn: number | string;
  storage_location: string | null;
  description: string | null;
  is_active: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface StockMovementRow {
  id: string;
  movement_code: string;
  inventory_item_id: string;
  movement_type: StockMovementType;
  quantity_delta: number | string;
  quantity_after: number | string;
  unit_cost_ngn: number | string;
  project_id: string | null;
  purchase_order_id: string | null;
  purchase_order_item_id: string | null;
  reference_note: string | null;
  recipient_name: string | null;
  movement_date: string;
  created_by: string;
  created_at: string;
}

export interface InventoryItemView extends InventoryItemRow {
  stockLevel: StockLevelState;
  stockValueNgn: number;
}

export interface StockMovementView extends StockMovementRow {
  itemSku: string | null;
  itemName: string | null;
  itemUnit: string | null;
  projectCode: string | null;
  projectName: string | null;
  poCode: string | null;
  actorName: string;
}