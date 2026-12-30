'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition, type FormEvent } from 'react';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Edit3,
  Link2,
  Loader2,
  PackageCheck,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Send,
  Store,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import {
  approvePurchaseOrderAction,
  cancelPurchaseOrderAction,
  deleteDraftPurchaseOrderAction,
  linkTransactionToPoAction,
  receivePurchaseOrderItemsAction,
  recordPoPaymentAction,
  returnPurchaseOrderToDraftAction,
  savePurchaseOrderDraftAction,
  saveVendorAction,
  setVendorStatusAction,
  submitPurchaseOrderAction,
} from '@/features/procurement/actions';
import {
  computePoTotals,
  poPaymentStatusBadgeClass,
  poStatusBadgeClass,
  roundQty,
  vendorStatusBadgeClass,
} from '@/lib/procurement-utils';
import { PAYMENT_METHOD_LABELS, type PaymentMethod } from '@/types/finance';
import {
  PO_PAYMENT_STATUS_LABELS,
  PO_STATUS_LABELS,
  VENDOR_STATUS_LABELS,
  type PurchaseOrderStatus,
  type PurchaseOrderView,
  type VendorRow,
  type VendorStatus,
} from '@/types/procurement';

export interface ProcurementProjectOption {
  id: string;
  code: string;
  name: string;
}

export interface ProcurementSkuOption {
  id: string;
  sku: string;
  name: string;
  unit: string;
  unitCostNgn: number;
}

export interface SettledExpenseOption {
  id: string;
  txCode: string;
  title: string;
  counterparty: string | null;
  amountNgn: number;
  allocatedNgn: number;
  availableNgn: number;
  paymentMethod: PaymentMethod | null;
  paymentReference: string | null;
  paidDate: string;
  projectId: string | null;
  projectCode: string | null;
}

export type ProcurementTab = 'pos' | 'vendors';

interface ProcurementWorkbenchProps {
  initialTab: ProcurementTab;
  defaultProjectId: string;
  vendors: VendorRow[];
  purchaseOrders: PurchaseOrderView[];
  settledExpenses: SettledExpenseOption[];
  projects: ProcurementProjectOption[];
  inventorySkus: ProcurementSkuOption[];
  isCeo: boolean;
  canManageProcurement: boolean;
  canReceiveGoods: boolean;
  canRecordPayments: boolean;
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

function formatMoney(amount: number | string, currency = 'NGN'): string {
  const num = Number(amount ?? 0);
  const code = currency.trim().toUpperCase() || 'NGN';
  try {
    return `${code} ${new Intl.NumberFormat('en-NG', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number.isFinite(num) ? num : 0)}`;
  } catch {
    return `${code} ${(Number.isFinite(num) ? num : 0).toFixed(2)}`;
  }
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

function VendorModal({
  existing,
  onClose,
  onSaved,
}: {
  existing?: VendorRow | null;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState(existing?.name ?? '');
  const [vendorCode, setVendorCode] = useState(existing?.vendor_code ?? '');
  const [contactPerson, setContactPerson] = useState(existing?.contact_person ?? '');
  const [phone, setPhone] = useState(existing?.phone ?? '');
  const [email, setEmail] = useState(existing?.email ?? '');
  const [category, setCategory] = useState(existing?.category ?? '');
  const [taxId, setTaxId] = useState(existing?.tax_id ?? '');
  const [address, setAddress] = useState(existing?.address ?? '');
  const [bankName, setBankName] = useState(existing?.bank_name ?? '');
  const [bankAccountName, setBankAccountName] = useState(existing?.bank_account_name ?? '');
  const [bankAccountNumber, setBankAccountNumber] = useState(existing?.bank_account_number ?? '');
  const [status, setStatus] = useState<VendorStatus>(existing?.status ?? 'active');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await saveVendorAction({
        vendorId: existing?.id ?? '',
        vendorCode,
        name,
        contactPerson,
        phone,
        email,
        address,
        category,
        taxId,
        bankName,
        bankAccountName,
        bankAccountNumber,
        notes,
        status,
      });
      if (!res.ok || !res.data) {
        setError(res.error ?? 'Could not save vendor.');
        return;
      }
      onSaved(`${existing ? 'Updated' : 'Registered'} vendor ${res.data.code} (${name.trim()}).`);
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-brand-navy/50 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={existing ? 'Edit Vendor' : 'Register Vendor'}
    >
      <div className="my-4 w-full max-w-2xl rounded-xl border border-border bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-border px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-brand-navy">
              {existing ? `Edit Vendor — ${existing.vendor_code}` : 'Register New Vendor'}
            </h2>
            <p className="text-xs text-muted-foreground">
              Supplier contacts and bank transfer details appear on Purchase Orders.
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
            <div role="alert" className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="vnd-name" className={LABEL_CLASS}>
                Supplier / Company Name <span className="text-red-600">*</span>
              </label>
              <input
                id="vnd-name"
                type="text"
                required
                minLength={2}
                maxLength={160}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Lagos Marine Hardware Ltd"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="vnd-code" className={LABEL_CLASS}>
                Vendor Code (Auto if blank)
              </label>
              <input
                id="vnd-code"
                type="text"
                maxLength={40}
                value={vendorCode}
                onChange={(e) => setVendorCode(e.target.value.toUpperCase())}
                placeholder="VND-..."
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="vnd-status" className={LABEL_CLASS}>
                Status
              </label>
              <select
                id="vnd-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as VendorStatus)}
                className={INPUT_CLASS}
              >
                {(Object.keys(VENDOR_STATUS_LABELS) as VendorStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {VENDOR_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="vnd-contact" className={LABEL_CLASS}>
                Contact Person
              </label>
              <input
                id="vnd-contact"
                type="text"
                maxLength={120}
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="vnd-category" className={LABEL_CLASS}>
                Supply Category
              </label>
              <input
                id="vnd-category"
                type="text"
                maxLength={100}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="e.g. Steel & Bolts, Diesel, Aggregates"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="vnd-phone" className={LABEL_CLASS}>
                Phone
              </label>
              <input
                id="vnd-phone"
                type="text"
                maxLength={80}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+234 ..."
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="vnd-email" className={LABEL_CLASS}>
                Email
              </label>
              <input
                id="vnd-email"
                type="email"
                maxLength={160}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="vnd-address" className={LABEL_CLASS}>
                Address
              </label>
              <input
                id="vnd-address"
                type="text"
                maxLength={400}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="vnd-tin" className={LABEL_CLASS}>
                Tax ID / TIN
              </label>
              <input
                id="vnd-tin"
                type="text"
                maxLength={80}
                value={taxId}
                onChange={(e) => setTaxId(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="vnd-bank-name" className={LABEL_CLASS}>
                Bank Name
              </label>
              <input
                id="vnd-bank-name"
                type="text"
                maxLength={120}
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="vnd-bank-acc-name" className={LABEL_CLASS}>
                Account Name
              </label>
              <input
                id="vnd-bank-acc-name"
                type="text"
                maxLength={160}
                value={bankAccountName}
                onChange={(e) => setBankAccountName(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="vnd-bank-acc-no" className={LABEL_CLASS}>
                Account Number
              </label>
              <input
                id="vnd-bank-acc-no"
                type="text"
                maxLength={40}
                value={bankAccountNumber}
                onChange={(e) => setBankAccountNumber(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="vnd-notes" className={LABEL_CLASS}>
                Notes
              </label>
              <textarea
                id="vnd-notes"
                maxLength={1200}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={TEXTAREA_CLASS}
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
              {existing ? 'Update Vendor' : 'Save Vendor'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface PoLineDraft {
  key: string;
  inventoryItemId: string;
  description: string;
  unit: string;
  quantityOrdered: string;
  unitPriceNgn: string;
}

function PoEditorModal({
  existing,
  vendors,
  projects,
  inventorySkus,
  defaultProjectId,
  onClose,
  onSaved,
}: {
  existing?: PurchaseOrderView | null;
  vendors: VendorRow[];
  projects: ProcurementProjectOption[];
  inventorySkus: ProcurementSkuOption[];
  defaultProjectId: string;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const selectableVendors = useMemo(
    () => vendors.filter((v) => v.status !== 'blacklisted' || v.id === existing?.vendor_id),
    [existing?.vendor_id, vendors]
  );
  const firstVendor = selectableVendors[0];

  const [vendorId, setVendorId] = useState(existing?.vendor_id ?? firstVendor?.id ?? '');
  const [projectId, setProjectId] = useState(existing?.project_id ?? defaultProjectId);
  const [title, setTitle] = useState(existing?.title ?? '');
  const [orderDate, setOrderDate] = useState(existing?.order_date ?? todayWatIso());
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState(
    existing?.expected_delivery_date ?? ''
  );
  const [currency, setCurrency] = useState(existing?.currency ?? 'NGN');
  const [discountInput, setDiscountInput] = useState(
    existing ? String(Number(existing.discount_ngn ?? 0)) : '0'
  );
  const [vatRateInput, setVatRateInput] = useState(
    existing ? String(Number(existing.vat_rate ?? 0)) : '0'
  );
  const [deliveryLocation, setDeliveryLocation] = useState(existing?.delivery_location ?? '');
  const [terms, setTerms] = useState(
    existing?.terms ?? 'Deliver with signed waybill referencing PO number.'
  );
  const [notes, setNotes] = useState(existing?.notes ?? '');

  const [items, setItems] = useState<PoLineDraft[]>(() => {
    if (existing && existing.items.length > 0) {
      return existing.items.map((item, idx) => ({
        key: `po-${item.id}-${idx}`,
        inventoryItemId: item.inventory_item_id ?? '',
        description: item.description,
        unit: item.unit,
        quantityOrdered: String(Number(item.quantity_ordered)),
        unitPriceNgn: String(Number(item.unit_price_ngn)),
      }));
    }
    return [
      {
        key: 'line-0',
        inventoryItemId: '',
        description: '',
        unit: 'pcs',
        quantityOrdered: '1',
        unitPriceNgn: '',
      },
    ];
  });
  const [nextSeq, setNextSeq] = useState(1);
  const [error, setError] = useState<string | null>(null);

  const parsedItems = items.map((line) => ({
    inventoryItemId: line.inventoryItemId,
    description: line.description.trim(),
    unit: line.unit.trim() || 'pcs',
    quantityOrdered: Number(line.quantityOrdered),
    unitPriceNgn: Number(line.unitPriceNgn),
  }));

  const discountVal = Number(discountInput) || 0;
  const vatRateVal = Number(vatRateInput) || 0;
  const totals = computePoTotals(parsedItems, discountVal, vatRateVal);

  function updateLine(key: string, field: keyof Omit<PoLineDraft, 'key'>, value: string) {
    setItems((prev) =>
      prev.map((row) => (row.key === key ? { ...row, [field]: value } : row))
    );
  }

  function handleSkuPick(key: string, skuId: string) {
    const sku = inventorySkus.find((s) => s.id === skuId);
    setItems((prev) =>
      prev.map((row) => {
        if (row.key !== key) return row;
        if (!sku) return { ...row, inventoryItemId: '' };
        return {
          ...row,
          inventoryItemId: sku.id,
          description: sku.name,
          unit: sku.unit,
          unitPriceNgn:
            row.unitPriceNgn.trim() === '' && sku.unitCostNgn > 0
              ? String(sku.unitCostNgn)
              : row.unitPriceNgn,
        };
      })
    );
  }

  function addLine() {
    const seq = nextSeq;
    setNextSeq(seq + 1);
    setItems((prev) => [
      ...prev,
      {
        key: `line-${seq}`,
        inventoryItemId: '',
        description: '',
        unit: 'pcs',
        quantityOrdered: '1',
        unitPriceNgn: '',
      },
    ]);
  }

  function removeLine(key: string) {
    setItems((prev) => (prev.length > 1 ? prev.filter((r) => r.key !== key) : prev));
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (!vendorId) {
      setError('Register and select a vendor first.');
      return;
    }

    for (let i = 0; i < parsedItems.length; i += 1) {
      const row = parsedItems[i];
      if (!row) continue;
      if (row.description.length < 2) {
        setError(`Line ${i + 1}: enter a description (at least 2 characters).`);
        return;
      }
      if (!Number.isFinite(row.quantityOrdered) || row.quantityOrdered <= 0) {
        setError(`Line ${i + 1}: quantity must be greater than zero.`);
        return;
      }
      if (!Number.isFinite(row.unitPriceNgn) || row.unitPriceNgn < 0) {
        setError(`Line ${i + 1}: unit price cannot be negative.`);
        return;
      }
    }

    if (discountVal > totals.subtotal) {
      setError('Discount cannot exceed subtotal.');
      return;
    }

    startTransition(async () => {
      const res = await savePurchaseOrderDraftAction({
        poId: existing?.id ?? '',
        vendorId,
        projectId,
        title,
        orderDate,
        expectedDeliveryDate,
        currency: currency.trim().toUpperCase() || 'NGN',
        discountNgn: discountVal,
        vatRate: vatRateVal,
        deliveryLocation,
        terms,
        notes,
        items: parsedItems,
      });
      if (!res.ok || !res.data) {
        setError(res.error ?? 'Could not save purchase order draft.');
        return;
      }
      onSaved(`Saved Purchase Order Draft ${res.data.code}.`);
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-brand-navy/50 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={existing ? 'Edit Purchase Order Draft' : 'New Purchase Order Draft'}
    >
      <div className="my-4 w-full max-w-5xl rounded-xl border border-border bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-border px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-brand-navy">
              {existing ? `Edit PO Draft — ${existing.po_code}` : 'New Purchase Order Draft'}
            </h2>
            <p className="text-xs text-muted-foreground">
              Link line items to Inventory SKUs so receiving automatically updates warehouse stock &amp; weighted-average cost.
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
            <div role="alert" className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label htmlFor="po-title" className={LABEL_CLASS}>
                PO Title / Purpose <span className="text-red-600">*</span>
              </label>
              <input
                id="po-title"
                type="text"
                required
                minLength={3}
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Stainless Bolts & Mooring Cleats for Jetty"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="po-vendor" className={LABEL_CLASS}>
                Vendor / Supplier <span className="text-red-600">*</span>
              </label>
              <select
                id="po-vendor"
                required
                value={vendorId}
                onChange={(e) => setVendorId(e.target.value)}
                className={INPUT_CLASS}
              >
                {selectableVendors.length === 0 ? (
                  <option value="">No active vendors — register one first</option>
                ) : (
                  selectableVendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.vendor_code})
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label htmlFor="po-project" className={LABEL_CLASS}>
                Linked Project (Optional)
              </label>
              <select
                id="po-project"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">— General / Warehouse Stock —</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code ? `${p.code} — ` : ''}
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="po-date" className={LABEL_CLASS}>
                Order Date (WAT) <span className="text-red-600">*</span>
              </label>
              <input
                id="po-date"
                type="date"
                required
                value={orderDate}
                onChange={(e) => setOrderDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="po-expected" className={LABEL_CLASS}>
                Expected Delivery
              </label>
              <input
                id="po-expected"
                type="date"
                value={expectedDeliveryDate}
                onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="po-currency" className={LABEL_CLASS}>
                Currency
              </label>
              <input
                id="po-currency"
                type="text"
                maxLength={8}
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="po-location" className={LABEL_CLASS}>
                Delivery Location
              </label>
              <input
                id="po-location"
                type="text"
                maxLength={300}
                value={deliveryLocation}
                onChange={(e) => setDeliveryLocation(e.target.value)}
                placeholder="Yard / site address"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          {/* Line Items */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wide text-brand-navy">
                Order Line Items ({items.length})
              </p>
              <button
                type="button"
                onClick={addLine}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-brand-navy/25 bg-white px-2.5 text-xs font-semibold text-brand-navy hover:bg-secondary/50"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                Add Line
              </button>
            </div>

            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                <thead className="bg-secondary/50 text-brand-navy">
                  <tr>
                    <th className="w-44 px-2 py-2 font-semibold">Inventory SKU (Optional)</th>
                    <th className="px-2 py-2 font-semibold">Description</th>
                    <th className="w-20 px-2 py-2 font-semibold">Unit</th>
                    <th className="w-20 px-2 py-2 font-semibold">Qty</th>
                    <th className="w-32 px-2 py-2 font-semibold">Unit Price</th>
                    <th className="w-32 px-2 py-2 text-right font-semibold">Line Total</th>
                    <th className="w-9 px-2 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-white">
                  {items.map((line, idx) => {
                    const qty = Number(line.quantityOrdered);
                    const price = Number(line.unitPriceNgn);
                    const lineTotal =
                      Number.isFinite(qty) && qty > 0 && Number.isFinite(price) && price >= 0
                        ? qty * price
                        : 0;
                    return (
                      <tr key={line.key}>
                        <td className="px-2 py-2">
                          <select
                            aria-label={`Line ${idx + 1} inventory SKU`}
                            value={line.inventoryItemId}
                            onChange={(e) => handleSkuPick(line.key, e.target.value)}
                            className={INPUT_CLASS}
                          >
                            <option value="">Non-stock / service</option>
                            {inventorySkus.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.sku} — {s.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="text"
                            required
                            aria-label={`Line ${idx + 1} description`}
                            maxLength={300}
                            value={line.description}
                            onChange={(e) => updateLine(line.key, 'description', e.target.value)}
                            placeholder="Material or service"
                            className={INPUT_CLASS}
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="text"
                            required
                            aria-label={`Line ${idx + 1} unit`}
                            maxLength={40}
                            value={line.unit}
                            onChange={(e) => updateLine(line.key, 'unit', e.target.value)}
                            className={INPUT_CLASS}
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="number"
                            required
                            aria-label={`Line ${idx + 1} quantity`}
                            step="any"
                            min="0.001"
                            value={line.quantityOrdered}
                            onChange={(e) =>
                              updateLine(line.key, 'quantityOrdered', e.target.value)
                            }
                            className={INPUT_CLASS}
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="number"
                            required
                            aria-label={`Line ${idx + 1} unit price`}
                            step="0.01"
                            min="0"
                            value={line.unitPriceNgn}
                            onChange={(e) => updateLine(line.key, 'unitPriceNgn', e.target.value)}
                            placeholder="0.00"
                            className={INPUT_CLASS}
                          />
                        </td>
                        <td className="px-2 py-2 text-right font-semibold text-brand-navy tabular-nums">
                          {formatMoney(lineTotal, currency)}
                        </td>
                        <td className="px-2 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => removeLine(line.key)}
                            disabled={items.length === 1}
                            aria-label={`Remove line ${idx + 1}`}
                            className="rounded p-1 text-red-600 hover:bg-red-50 disabled:opacity-30"
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="po-discount" className={LABEL_CLASS}>
                    Discount ({currency})
                  </label>
                  <input
                    id="po-discount"
                    type="number"
                    step="0.01"
                    min="0"
                    value={discountInput}
                    onChange={(e) => setDiscountInput(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="po-vat" className={LABEL_CLASS}>
                    VAT Rate (%)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      id="po-vat"
                      type="number"
                      step="0.1"
                      min="0"
                      max="50"
                      value={vatRateInput}
                      onChange={(e) => setVatRateInput(e.target.value)}
                      className={INPUT_CLASS}
                    />
                    <button
                      type="button"
                      onClick={() => setVatRateInput('0')}
                      className="h-9 shrink-0 rounded border border-border bg-secondary/50 px-2 text-xs font-semibold text-brand-navy"
                    >
                      0%
                    </button>
                    <button
                      type="button"
                      onClick={() => setVatRateInput('7.5')}
                      className="h-9 shrink-0 rounded border border-border bg-secondary/50 px-2 text-xs font-semibold text-brand-navy"
                    >
                      7.5%
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-border bg-secondary/30 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="font-semibold text-brand-navy tabular-nums">
                    {formatMoney(totals.subtotal, currency)}
                  </span>
                </div>
                {totals.discount > 0 ? (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Discount</span>
                    <span className="font-semibold text-red-700 tabular-nums">
                      &minus;{formatMoney(totals.discount, currency)}
                    </span>
                  </div>
                ) : null}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">VAT ({vatRateVal}%)</span>
                  <span className="font-semibold text-brand-navy tabular-nums">
                    {formatMoney(totals.vat, currency)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-border pt-2 text-sm font-bold text-brand-navy">
                  <span>PO Total</span>
                  <span className="tabular-nums">{formatMoney(totals.total, currency)}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="po-terms" className={LABEL_CLASS}>
                Delivery / Payment Terms
              </label>
              <textarea
                id="po-terms"
                maxLength={2000}
                value={terms}
                onChange={(e) => setTerms(e.target.value)}
                className={TEXTAREA_CLASS}
              />
            </div>
            <div>
              <label htmlFor="po-notes" className={LABEL_CLASS}>
                Notes
              </label>
              <textarea
                id="po-notes"
                maxLength={2000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={TEXTAREA_CLASS}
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
              disabled={isPending || selectableVendors.length === 0}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-navy px-4 text-sm font-semibold text-white hover:bg-brand-navy-light disabled:opacity-60"
            >
              {isPending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              {existing ? 'Update Draft' : 'Save Draft PO'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ReceiveGoodsModal({
  po,
  onClose,
  onDone,
}: {
  po: PurchaseOrderView;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const pendingItems = useMemo(
    () =>
      po.items.filter(
        (item) => roundQty(Number(item.quantity_ordered) - Number(item.quantity_received)) > 0
      ),
    [po.items]
  );
  const [qtyMap, setQtyMap] = useState<Record<string, string>>({});
  const [receivedDate, setReceivedDate] = useState(todayWatIso());
  const [referenceNote, setReferenceNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  function fillAllRemaining() {
    const next: Record<string, string> = {};
    for (const item of pendingItems) {
      const rem = roundQty(Number(item.quantity_ordered) - Number(item.quantity_received));
      next[item.id] = String(rem);
    }
    setQtyMap(next);
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const receipts: Array<{ itemId: string; qtyReceived: number }> = [];
    for (const item of pendingItems) {
      const raw = (qtyMap[item.id] ?? '').trim();
      if (!raw) continue;
      const qty = Number(raw);
      const rem = roundQty(Number(item.quantity_ordered) - Number(item.quantity_received));
      if (!Number.isFinite(qty) || qty < 0) {
        setError(`Enter a valid quantity for "${item.description}".`);
        return;
      }
      if (qty === 0) continue;
      if (qty > rem + 0.0005) {
        setError(`Cannot receive more than remaining (${rem} ${item.unit}) for "${item.description}".`);
        return;
      }
      receipts.push({ itemId: item.id, qtyReceived: qty });
    }

    if (receipts.length === 0) {
      setError('Enter a received quantity greater than 0 for at least one line.');
      return;
    }

    startTransition(async () => {
      const res = await receivePurchaseOrderItemsAction({
        poId: po.id,
        receivedDate,
        referenceNote,
        receipts,
      });
      if (!res.ok) {
        setError(res.error ?? 'Could not record delivery.');
        return;
      }
      onDone(
        `Received ${receipts.length} line(s) on ${po.po_code}. Linked Inventory SKUs and weighted-average costs were updated.`
      );
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-brand-navy/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Receive PO Goods"
    >
      <div className="w-full max-w-2xl rounded-xl border border-border bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-border px-5 py-4">
          <div>
            <h3 className="text-base font-bold text-brand-navy">
              Receive Goods — {po.po_code}
            </h3>
            <p className="text-xs text-muted-foreground">
              Supports partial or full deliveries. Inventory-linked lines automatically post to the stock ledger.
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
              <label htmlFor="rcv-date" className={LABEL_CLASS}>
                Delivery Date (WAT)
              </label>
              <input
                id="rcv-date"
                type="date"
                required
                value={receivedDate}
                onChange={(e) => setReceivedDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="rcv-note" className={LABEL_CLASS}>
                Waybill / Delivery Note Ref
              </label>
              <input
                id="rcv-note"
                type="text"
                maxLength={400}
                value={referenceNote}
                onChange={(e) => setReferenceNote(e.target.value)}
                placeholder="e.g. WB-2026-0412"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={fillAllRemaining}
              className="text-xs font-semibold text-brand-navy hover:underline"
            >
              Fill All Remaining Quantities
            </button>
          </div>

          <div className="max-h-72 overflow-y-auto rounded-lg border border-border">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 bg-secondary/70 text-brand-navy">
                <tr>
                  <th className="px-3 py-2 font-semibold">Item</th>
                  <th className="px-2 py-2 text-right font-semibold">Ordered</th>
                  <th className="px-2 py-2 text-right font-semibold">Remaining</th>
                  <th className="w-28 px-2 py-2 font-semibold">Receive Now</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-white">
                {pendingItems.map((item) => {
                  const ordered = Number(item.quantity_ordered);
                  const received = Number(item.quantity_received);
                  const rem = roundQty(ordered - received);
                  return (
                    <tr key={item.id}>
                      <td className="px-3 py-2">
                        <p className="font-semibold text-brand-navy">{item.description}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {item.inventory_item_id
                            ? 'Linked to Inventory (updates stock & avg cost)'
                            : 'Non-stock / service line'}
                        </p>
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">
                        {ordered} {item.unit}
                      </td>
                      <td className="px-2 py-2 text-right font-semibold text-brand-navy tabular-nums">
                        {rem} {item.unit}
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          max={rem}
                          placeholder="0"
                          value={qtyMap[item.id] ?? ''}
                          onChange={(e) =>
                            setQtyMap((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          className={INPUT_CLASS}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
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
              disabled={isPending || pendingItems.length === 0}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {isPending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              Confirm Receipt
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function RecordPoPaymentModal({
  po,
  onClose,
  onDone,
}: {
  po: PurchaseOrderView;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const balance = Number(po.balance_due_ngn ?? 0);
  const [amountInput, setAmountInput] = useState(String(balance));
  const [method, setMethod] = useState<PaymentMethod>('bank_transfer');
  const [reference, setReference] = useState('');
  const [paidDate, setPaidDate] = useState(todayWatIso());
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const amountNgn = Number(amountInput);
    if (!Number.isFinite(amountNgn) || amountNgn <= 0) {
      setError('Enter a valid amount greater than zero.');
      return;
    }
    if (amountNgn > balance + 0.009) {
      setError(`Amount exceeds PO balance due (${formatMoney(balance, po.currency)}).`);
      return;
    }
    startTransition(async () => {
      const res = await recordPoPaymentAction({
        poId: po.id,
        amountNgn,
        paymentMethod: method,
        paymentReference: reference,
        paidDate,
        note,
      });
      if (!res.ok || !res.data) {
        setError(res.error ?? 'Could not record payment.');
        return;
      }
      onDone(`Recorded expense ${res.data.txCode} for ${po.po_code}.`);
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-brand-navy/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Record PO Payment"
    >
      <div className="w-full max-w-lg rounded-xl border border-border bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-border px-5 py-4">
          <div>
            <h3 className="text-base font-bold text-brand-navy">Record Supplier Payment</h3>
            <p className="text-xs text-muted-foreground">
              {po.po_code} &bull; {po.vendorName} &bull; Balance:{' '}
              <strong className="text-brand-navy">{formatMoney(balance, po.currency)}</strong>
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

          <p className="rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
            Creates a <strong>new</strong> settled EXPENSE transaction in Finance. If this
            supplier payment is already recorded in Finance, use{' '}
            <strong>Link Existing Expense</strong> instead to avoid double-counting.
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="po-pay-amt" className={LABEL_CLASS}>
                Amount ({po.currency})
              </label>
              <input
                id="po-pay-amt"
                type="number"
                required
                step="0.01"
                min="0.01"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="po-pay-date" className={LABEL_CLASS}>
                Payment Date (WAT)
              </label>
              <input
                id="po-pay-date"
                type="date"
                required
                value={paidDate}
                onChange={(e) => setPaidDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="po-pay-method" className={LABEL_CLASS}>
                Payment Method
              </label>
              <select
                id="po-pay-method"
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className={INPUT_CLASS}
              >
                {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABELS[m]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="po-pay-ref" className={LABEL_CLASS}>
                Transfer Reference
              </label>
              <input
                id="po-pay-ref"
                type="text"
                maxLength={120}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="NIP / cheque ref"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label htmlFor="po-pay-note" className={LABEL_CLASS}>
              Note (Optional)
            </label>
            <input
              id="po-pay-note"
              type="text"
              maxLength={1000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className={INPUT_CLASS}
            />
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
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {isPending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              Save Payment
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function LinkExpenseModal({
  po,
  candidates,
  onClose,
  onDone,
}: {
  po: PurchaseOrderView;
  candidates: SettledExpenseOption[];
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const sorted = useMemo(() => {
    return [...candidates].sort((a, b) => {
      const aMatch = po.project_id && a.projectId === po.project_id ? 1 : 0;
      const bMatch = po.project_id && b.projectId === po.project_id ? 1 : 0;
      return bMatch - aMatch;
    });
  }, [candidates, po.project_id]);

  const balance = Number(po.balance_due_ngn ?? 0);
  const firstTx = sorted[0];
  const [selectedTxId, setSelectedTxId] = useState(firstTx?.id ?? '');
  const selectedTx = sorted.find((t) => t.id === selectedTxId) ?? null;
  const [amountInput, setAmountInput] = useState(
    firstTx ? String(Math.min(firstTx.availableNgn, balance)) : ''
  );
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  function handleSelectTx(nextId: string) {
    setSelectedTxId(nextId);
    const found = sorted.find((t) => t.id === nextId);
    if (found) {
      setAmountInput(String(Math.min(found.availableNgn, balance)));
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (!selectedTx) {
      setError('Select a settled expense transaction.');
      return;
    }
    const alloc = Number(amountInput);
    if (!Number.isFinite(alloc) || alloc <= 0) {
      setError('Allocation must be greater than zero.');
      return;
    }
    if (alloc > selectedTx.availableNgn + 0.009) {
      setError(
        `Amount exceeds unallocated balance (${formatMoney(selectedTx.availableNgn, po.currency)}).`
      );
      return;
    }
    if (alloc > balance + 0.009) {
      setError(`Amount exceeds PO balance due (${formatMoney(balance, po.currency)}).`);
      return;
    }

    startTransition(async () => {
      const res = await linkTransactionToPoAction({
        poId: po.id,
        transactionId: selectedTx.id,
        amountNgn: alloc,
        note,
      });
      if (!res.ok || !res.data) {
        setError(res.error ?? 'Could not link expense.');
        return;
      }
      onDone(
        `Linked ${res.data.txCode} (${formatMoney(res.data.allocatedNgn, po.currency)}) to ${po.po_code} — zero double-counting.`
      );
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-brand-navy/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Link Existing Expense"
    >
      <div className="w-full max-w-lg rounded-xl border border-border bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-border px-5 py-4">
          <div>
            <h3 className="text-base font-bold text-brand-navy">
              Link Existing Expense (CEO)
            </h3>
            <p className="text-xs text-muted-foreground">
              {po.po_code} &bull; Balance Due:{' '}
              <strong className="text-brand-navy">{formatMoney(balance, po.currency)}</strong>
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

          {sorted.length === 0 ? (
            <p className="rounded-md bg-secondary/50 px-3 py-4 text-center text-xs text-muted-foreground">
              No unallocated settled EXPENSE transactions are available in Finance right now.
            </p>
          ) : (
            <>
              <div>
                <label htmlFor="po-link-tx" className={LABEL_CLASS}>
                  Select Settled Expense Transaction
                </label>
                <select
                  id="po-link-tx"
                  value={selectedTxId}
                  onChange={(e) => handleSelectTx(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {sorted.map((tx) => {
                    const sameProject = po.project_id && tx.projectId === po.project_id;
                    return (
                      <option key={tx.id} value={tx.id}>
                        {sameProject ? '[Same Project] ' : ''}
                        {tx.txCode} — {formatMoney(tx.availableNgn, po.currency)} avail ({tx.title})
                      </option>
                    );
                  })}
                </select>
                {selectedTx ? (
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    Payee: <strong className="text-brand-navy">{selectedTx.counterparty ?? '—'}</strong>{' '}
                    &bull; Date: {formatWatDate(selectedTx.paidDate)}
                  </p>
                ) : null}
              </div>

              <div>
                <label htmlFor="po-link-amt" className={LABEL_CLASS}>
                  Amount to Allocate ({po.currency})
                </label>
                <input
                  id="po-link-amt"
                  type="number"
                  required
                  step="0.01"
                  min="0.01"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label htmlFor="po-link-note" className={LABEL_CLASS}>
                  Note (Optional)
                </label>
                <input
                  id="po-link-note"
                  type="text"
                  maxLength={1000}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            </>
          )}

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
              disabled={isPending || sorted.length === 0}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-navy px-4 text-sm font-semibold text-white hover:bg-brand-navy-light disabled:opacity-60"
            >
              {isPending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              Link Expense
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function CancelPoModal({
  po,
  onClose,
  onDone,
}: {
  po: PurchaseOrderView;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (reason.trim().length < 3) {
      setError('Enter a cancellation reason (at least 3 characters).');
      return;
    }
    startTransition(async () => {
      const res = await cancelPurchaseOrderAction({ id: po.id, reason });
      if (!res.ok) {
        setError(res.error ?? 'Could not cancel PO.');
        return;
      }
      onDone(`Cancelled ${po.po_code}.`);
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-brand-navy/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Cancel ${po.po_code}`}
    >
      <div className="w-full max-w-md rounded-xl border border-border bg-white shadow-xl">
        <div className="flex items-start justify-between border-b border-border px-5 py-4">
          <h3 className="text-base font-bold text-red-700">Cancel PO — {po.po_code}</h3>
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
          <div>
            <label htmlFor="po-cancel-reason" className={LABEL_CLASS}>
              Reason for Cancellation
            </label>
            <input
              id="po-cancel-reason"
              type="text"
              required
              minLength={3}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Replaced by revised vendor quote"
              className={INPUT_CLASS}
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="h-9 rounded-md border border-border bg-white px-4 text-sm font-medium text-brand-navy"
            >
              Keep PO
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
            >
              {isPending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              Confirm Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// --- Main Workbench ---

export function ProcurementWorkbench({
  initialTab,
  defaultProjectId,
  vendors,
  purchaseOrders,
  settledExpenses,
  projects,
  inventorySkus,
  isCeo,
  canManageProcurement,
  canReceiveGoods,
  canRecordPayments,
}: ProcurementWorkbenchProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [tab, setTab] = useState<ProcurementTab>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [poStatusFilter, setPoStatusFilter] = useState<'all' | PurchaseOrderStatus>('all');
  const [vendorStatusFilter, setVendorStatusFilter] = useState<'all' | VendorStatus>('all');

  const [banner, setBanner] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [modalSeq, setModalSeq] = useState(1);
  const [vendorModal, setVendorModal] = useState<{ key: string; existing?: VendorRow | null } | null>(
    null
  );
  const [poModal, setPoModal] = useState<{
    key: string;
    existing?: PurchaseOrderView | null;
  } | null>(null);
  const [receivePo, setReceivePo] = useState<PurchaseOrderView | null>(null);
  const [payPo, setPayPo] = useState<PurchaseOrderView | null>(null);
  const [linkPo, setLinkPo] = useState<PurchaseOrderView | null>(null);
  const [cancelPo, setCancelPo] = useState<PurchaseOrderView | null>(null);

  const kpis = useMemo(() => {
    const activeVendors = vendors.filter((v) => v.status === 'active').length;
    let pendingApproval = 0;
    let committedTotal = 0;
    let balanceDueTotal = 0;
    for (const po of purchaseOrders) {
      if (po.status === 'pending_approval') pendingApproval += 1;
      if (
        po.status === 'approved' ||
        po.status === 'partially_received' ||
        po.status === 'received'
      ) {
        committedTotal += Number(po.total_ngn ?? 0);
        balanceDueTotal += Number(po.balance_due_ngn ?? 0);
      }
    }
    return { activeVendors, pendingApproval, committedTotal, balanceDueTotal };
  }, [purchaseOrders, vendors]);

  const unallocatedExpenses = useMemo(
    () => settledExpenses.filter((tx) => tx.availableNgn > 0.009),
    [settledExpenses]
  );

  const filteredPos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return purchaseOrders.filter((po) => {
      if (poStatusFilter !== 'all' && po.status !== poStatusFilter) return false;
      if (!q) return true;
      return (
        po.po_code.toLowerCase().includes(q) ||
        po.title.toLowerCase().includes(q) ||
        po.vendorName.toLowerCase().includes(q) ||
        (po.projectCode ?? '').toLowerCase().includes(q) ||
        (po.projectName ?? '').toLowerCase().includes(q)
      );
    });
  }, [poStatusFilter, purchaseOrders, searchQuery]);

  const filteredVendors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return vendors.filter((v) => {
      if (vendorStatusFilter !== 'all' && v.status !== vendorStatusFilter) return false;
      if (!q) return true;
      return (
        v.vendor_code.toLowerCase().includes(q) ||
        v.name.toLowerCase().includes(q) ||
        (v.contact_person ?? '').toLowerCase().includes(q) ||
        (v.category ?? '').toLowerCase().includes(q)
      );
    });
  }, [searchQuery, vendorStatusFilter, vendors]);

  function openNewVendor() {
    const seq = modalSeq;
    setModalSeq(seq + 1);
    setVendorModal({ key: `vnd-new-${seq}`, existing: null });
  }

  function openEditVendor(v: VendorRow) {
    const seq = modalSeq;
    setModalSeq(seq + 1);
    setVendorModal({ key: `vnd-edit-${v.id}-${seq}`, existing: v });
  }

  function openNewPo() {
    const seq = modalSeq;
    setModalSeq(seq + 1);
    setPoModal({ key: `po-new-${seq}`, existing: null });
  }

  function openEditPo(po: PurchaseOrderView) {
    const seq = modalSeq;
    setModalSeq(seq + 1);
    setPoModal({ key: `po-edit-${po.id}-${seq}`, existing: po });
  }

  function runSubmitPo(po: PurchaseOrderView) {
    setBanner(null);
    startTransition(async () => {
      const res = await submitPurchaseOrderAction({ id: po.id });
      if (!res.ok) {
        setBanner({ kind: 'error', text: res.error ?? 'Could not submit PO.' });
        return;
      }
      setBanner({ kind: 'success', text: `Submitted ${po.po_code} for CEO approval.` });
      router.refresh();
    });
  }

  function runReturnPo(po: PurchaseOrderView) {
    setBanner(null);
    startTransition(async () => {
      const res = await returnPurchaseOrderToDraftAction({ id: po.id });
      if (!res.ok) {
        setBanner({ kind: 'error', text: res.error ?? 'Could not return PO to draft.' });
        return;
      }
      setBanner({ kind: 'success', text: `Returned ${po.po_code} to draft.` });
      router.refresh();
    });
  }

  function runApprovePo(po: PurchaseOrderView) {
    if (
      !window.confirm(
        `CEO Approve ${po.po_code} (${formatMoney(po.total_ngn, po.currency)})? This locks line items and totals.`
      )
    ) {
      return;
    }
    setBanner(null);
    startTransition(async () => {
      const res = await approvePurchaseOrderAction({ id: po.id });
      if (!res.ok) {
        setBanner({ kind: 'error', text: res.error ?? 'Could not approve PO.' });
        return;
      }
      setBanner({ kind: 'success', text: `CEO approved and locked ${po.po_code}.` });
      router.refresh();
    });
  }

  function runDeleteDraftPo(po: PurchaseOrderView) {
    if (!window.confirm(`Delete draft purchase order ${po.po_code}?`)) return;
    setBanner(null);
    startTransition(async () => {
      const res = await deleteDraftPurchaseOrderAction({ id: po.id });
      if (!res.ok) {
        setBanner({ kind: 'error', text: res.error ?? 'Could not delete draft PO.' });
        return;
      }
      setBanner({ kind: 'success', text: `Deleted draft ${po.po_code}.` });
      router.refresh();
    });
  }

  function runVendorStatus(v: VendorRow, status: VendorStatus) {
    setBanner(null);
    startTransition(async () => {
      const res = await setVendorStatusAction({ id: v.id, status });
      if (!res.ok) {
        setBanner({ kind: 'error', text: res.error ?? 'Could not update vendor status.' });
        return;
      }
      setBanner({
        kind: 'success',
        text: `${v.vendor_code} marked as ${VENDOR_STATUS_LABELS[status]}.`,
      });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-brand-navy bg-brand-navy text-white">
          <CardContent className="pt-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-white/75">
              Committed PO Value
            </p>
            <p className="mt-2 text-2xl font-bold tabular-nums">
              {formatMoney(kpis.committedTotal, 'NGN')}
            </p>
            <p className="mt-1 text-xs text-white/70">Approved &amp; received POs</p>
          </CardContent>
        </Card>
        <Card className="border-border bg-white">
          <CardContent className="pt-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Balance Due to Suppliers
            </p>
            <p className="mt-2 text-2xl font-bold text-amber-700 tabular-nums">
              {formatMoney(kpis.balanceDueTotal, 'NGN')}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">Across active approved POs</p>
          </CardContent>
        </Card>
        <Card className="border-border bg-white">
          <CardContent className="pt-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Pending CEO Approval
            </p>
            <p className="mt-2 text-2xl font-bold text-brand-navy tabular-nums">
              {kpis.pendingApproval}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">Purchase orders awaiting review</p>
          </CardContent>
        </Card>
        <Card className="border-border bg-white">
          <CardContent className="pt-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Active Vendors
            </p>
            <p className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">
              {kpis.activeVendors}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">{vendors.length} total registered</p>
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

      {/* Tabs & Primary CTAs */}
      <div className="flex flex-col justify-between gap-3 border-b border-border pb-3 lg:flex-row lg:items-center">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('pos')}
            className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold ${
              tab === 'pos'
                ? 'border-brand-navy bg-brand-navy text-white'
                : 'border-border bg-white text-brand-navy hover:bg-secondary/50'
            }`}
          >
            <PackageCheck className="size-3.5" aria-hidden="true" />
            Purchase Orders ({purchaseOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('vendors')}
            className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold ${
              tab === 'vendors'
                ? 'border-brand-navy bg-brand-navy text-white'
                : 'border-border bg-white text-brand-navy hover:bg-secondary/50'
            }`}
          >
            <Store className="size-3.5" aria-hidden="true" />
            Vendors ({vendors.length})
          </button>
        </div>

        {canManageProcurement ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openNewVendor}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-brand-navy/30 bg-white px-3 text-xs font-semibold text-brand-navy hover:bg-secondary/50"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Add Vendor
            </button>
            <button
              type="button"
              onClick={openNewPo}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-navy px-3 text-xs font-semibold text-white hover:bg-brand-navy-light"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              New Purchase Order
            </button>
          </div>
        ) : null}
      </div>

      {/* Search & Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
              tab === 'pos'
                ? 'Search PO code, title, vendor, project...'
                : 'Search vendor code, name, category...'
            }
            className={`${INPUT_CLASS} pl-8`}
          />
        </div>

        {tab === 'pos' ? (
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                'all',
                'draft',
                'pending_approval',
                'approved',
                'partially_received',
                'received',
                'cancelled',
              ] as const
            ).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setPoStatusFilter(st)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                  poStatusFilter === st
                    ? 'border-brand-navy bg-brand-navy text-white'
                    : 'border-border bg-white text-muted-foreground hover:text-brand-navy'
                }`}
              >
                {st === 'all' ? 'All' : PO_STATUS_LABELS[st].replace('Pending CEO ', 'Pending ')}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'active', 'inactive', 'blacklisted'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setVendorStatusFilter(st)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                  vendorStatusFilter === st
                    ? 'border-brand-navy bg-brand-navy text-white'
                    : 'border-border bg-white text-muted-foreground hover:text-brand-navy'
                }`}
              >
                {st === 'all' ? 'All' : VENDOR_STATUS_LABELS[st]}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* TAB 1: PURCHASE ORDERS */}
      {tab === 'pos' ? (
        <div className="space-y-3">
          {filteredPos.length === 0 ? (
            <Card className="border-border bg-white">
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No purchase orders match your filter yet. Register a vendor and create a draft PO
                to get started.
              </CardContent>
            </Card>
          ) : (
            filteredPos.map((po) => {
              const isDraft = po.status === 'draft';
              const isPendingApproval = po.status === 'pending_approval';
              const isReceivable =
                po.status === 'approved' || po.status === 'partially_received';
              const isPayable =
                (po.status === 'approved' ||
                  po.status === 'partially_received' ||
                  po.status === 'received') &&
                Number(po.balance_due_ngn ?? 0) > 0.009;
              const hasReceivedAny = po.items.some((i) => Number(i.quantity_received) > 0);
              const canCancel =
                !hasReceivedAny &&
                po.payments.length === 0 &&
                po.status !== 'cancelled' &&
                ((isDraft && canManageProcurement) ||
                  (isCeo && (isPendingApproval || po.status === 'approved')));

              return (
                <Card key={po.id} className="border-border bg-white">
                  <CardContent className="space-y-3 pt-5">
                    <div className="flex flex-col justify-between gap-3 md:flex-row md:items-start">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-brand-navy">
                            {po.po_code}
                          </span>
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${poStatusBadgeClass(
                              po.status
                            )}`}
                          >
                            {PO_STATUS_LABELS[po.status]}
                          </span>
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${poPaymentStatusBadgeClass(
                              po.payment_status
                            )}`}
                          >
                            {PO_PAYMENT_STATUS_LABELS[po.payment_status]}
                          </span>
                          {po.projectCode ? (
                            <span className="rounded bg-secondary px-2 py-0.5 text-[11px] font-medium text-brand-navy">
                              {po.projectCode} — {po.projectName}
                            </span>
                          ) : null}
                        </div>
                        <p className="text-sm font-bold text-brand-navy">{po.title}</p>
                        <p className="text-xs text-muted-foreground">
                          Vendor:{' '}
                          <span className="font-semibold text-brand-navy">{po.vendorName}</span>{' '}
                          &bull; Order: {formatWatDate(po.order_date)}
                          {po.expected_delivery_date
                            ? ` &bull; ETA: ${formatWatDate(po.expected_delivery_date)}`
                            : ''}
                          {' '}&bull; {po.items.length} line(s)
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-2.5 text-right text-xs">
                        <div className="rounded bg-secondary/40 px-2.5 py-1.5">
                          <p className="text-[10px] text-muted-foreground">Total</p>
                          <p className="font-bold text-brand-navy tabular-nums">
                            {formatMoney(po.total_ngn, po.currency)}
                          </p>
                        </div>
                        <div className="rounded bg-emerald-50 px-2.5 py-1.5">
                          <p className="text-[10px] text-emerald-700">Paid</p>
                          <p className="font-bold text-emerald-800 tabular-nums">
                            {formatMoney(po.amount_paid_ngn, po.currency)}
                          </p>
                        </div>
                        <div className="rounded bg-amber-50 px-2.5 py-1.5">
                          <p className="text-[10px] text-amber-800">Balance</p>
                          <p className="font-bold text-amber-900 tabular-nums">
                            {formatMoney(po.balance_due_ngn, po.currency)}
                          </p>
                        </div>
                      </div>
                    </div>

                    {po.payments.length > 0 ? (
                      <div className="rounded-md border border-border/80 bg-secondary/20 px-3 py-2 text-xs">
                        <p className="mb-1 font-semibold text-brand-navy">
                          Linked Supplier Payments ({po.payments.length})
                        </p>
                        <div className="space-y-1">
                          {po.payments.map((pay) => (
                            <div
                              key={pay.id}
                              className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground"
                            >
                              <span>
                                <strong className="font-mono text-brand-navy">
                                  {pay.txCode ?? 'EXP'}
                                </strong>{' '}
                                &bull; {formatMoney(pay.amount_ngn, po.currency)}
                                {pay.txDate ? ` &bull; ${formatWatDate(pay.txDate)}` : ''}
                                {pay.paymentReference ? ` &bull; Ref: ${pay.paymentReference}` : ''}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {po.status === 'cancelled' && po.cancel_reason ? (
                      <p className="text-xs text-red-700">
                        <strong>Cancel reason:</strong> {po.cancel_reason}
                      </p>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
                      <Link
                        href={`/portal/procurement/${po.id}/print`}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-white px-2.5 text-xs font-semibold text-brand-navy hover:bg-secondary/50"
                      >
                        <Printer className="size-3.5" aria-hidden="true" />
                        Print / PDF
                      </Link>

                      {isDraft && canManageProcurement ? (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditPo(po)}
                            disabled={isPending}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-white px-2.5 text-xs font-semibold text-brand-navy hover:bg-secondary/50"
                          >
                            <Edit3 className="size-3.5" aria-hidden="true" />
                            Edit Draft
                          </button>
                          <button
                            type="button"
                            onClick={() => runSubmitPo(po)}
                            disabled={isPending}
                            className="inline-flex h-8 items-center gap-1 rounded-md bg-sky-700 px-2.5 text-xs font-semibold text-white hover:bg-sky-800"
                          >
                            <Send className="size-3.5" aria-hidden="true" />
                            Submit for Approval
                          </button>
                          <button
                            type="button"
                            onClick={() => runDeleteDraftPo(po)}
                            disabled={isPending}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                            Delete
                          </button>
                        </>
                      ) : null}

                      {isPendingApproval && canManageProcurement ? (
                        <button
                          type="button"
                          onClick={() => runReturnPo(po)}
                          disabled={isPending}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-white px-2.5 text-xs font-semibold text-brand-navy hover:bg-secondary/50"
                        >
                          <RotateCcw className="size-3.5" aria-hidden="true" />
                          Return to Draft
                        </button>
                      ) : null}

                      {(isDraft || isPendingApproval) && isCeo ? (
                        <button
                          type="button"
                          onClick={() => runApprovePo(po)}
                          disabled={isPending}
                          className="inline-flex h-8 items-center gap-1 rounded-md bg-brand-navy px-2.5 text-xs font-semibold text-white hover:bg-brand-navy-light"
                        >
                          <CheckCircle2 className="size-3.5" aria-hidden="true" />
                          Approve PO (CEO)
                        </button>
                      ) : null}

                      {isReceivable && canReceiveGoods ? (
                        <button
                          type="button"
                          onClick={() => setReceivePo(po)}
                          disabled={isPending}
                          className="inline-flex h-8 items-center gap-1 rounded-md bg-indigo-700 px-2.5 text-xs font-semibold text-white hover:bg-indigo-800"
                        >
                          <PackageCheck className="size-3.5" aria-hidden="true" />
                          Receive Goods
                        </button>
                      ) : null}

                      {isPayable && canRecordPayments ? (
                        <button
                          type="button"
                          onClick={() => setPayPo(po)}
                          disabled={isPending}
                          className="inline-flex h-8 items-center gap-1 rounded-md bg-emerald-700 px-2.5 text-xs font-semibold text-white hover:bg-emerald-800"
                        >
                          <Wallet className="size-3.5" aria-hidden="true" />
                          Record Payment
                        </button>
                      ) : null}

                      {isPayable && isCeo ? (
                        <button
                          type="button"
                          onClick={() => setLinkPo(po)}
                          disabled={isPending}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-brand-navy/30 bg-brand-gold-soft/40 px-2.5 text-xs font-semibold text-brand-navy hover:bg-brand-gold-soft"
                        >
                          <Link2 className="size-3.5" aria-hidden="true" />
                          Link Existing Expense
                        </button>
                      ) : null}

                      {canCancel ? (
                        <button
                          type="button"
                          onClick={() => setCancelPo(po)}
                          disabled={isPending}
                          className="ml-auto inline-flex h-8 items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                        >
                          <Ban className="size-3.5" aria-hidden="true" />
                          Cancel
                        </button>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      ) : null}

      {/* TAB 2: VENDORS */}
      {tab === 'vendors' ? (
        <div className="grid gap-3 md:grid-cols-2">
          {filteredVendors.length === 0 ? (
            <Card className="border-border bg-white md:col-span-2">
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No vendors found yet. Click <strong>Add Vendor</strong> to register your first
                supplier.
              </CardContent>
            </Card>
          ) : (
            filteredVendors.map((v) => (
              <Card key={v.id} className="border-border bg-white">
                <CardContent className="space-y-3 pt-5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-brand-navy">{v.vendor_code}</span>
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${vendorStatusBadgeClass(
                            v.status
                          )}`}
                        >
                          {VENDOR_STATUS_LABELS[v.status]}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-bold text-brand-navy">{v.name}</p>
                      {v.category ? (
                        <p className="text-muted-foreground">{v.category}</p>
                      ) : null}
                    </div>
                    {canManageProcurement ? (
                      <button
                        type="button"
                        onClick={() => openEditVendor(v)}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-white px-2.5 text-xs font-semibold text-brand-navy hover:bg-secondary/50"
                      >
                        <Edit3 className="size-3.5" aria-hidden="true" />
                        Edit
                      </button>
                    ) : null}
                  </div>

                  <div className="space-y-0.5 text-muted-foreground">
                    {v.contact_person ? <p>Contact: {v.contact_person}</p> : null}
                    {v.phone || v.email ? (
                      <p>{[v.phone, v.email].filter(Boolean).join(' • ')}</p>
                    ) : null}
                    {v.bank_name || v.bank_account_number ? (
                      <p className="text-brand-navy">
                        Bank: {[v.bank_name, v.bank_account_number].filter(Boolean).join(' — ')}
                      </p>
                    ) : null}
                  </div>

                  {canManageProcurement ? (
                    <div className="flex flex-wrap gap-1.5 border-t border-border/70 pt-2.5">
                      {(['active', 'inactive', 'blacklisted'] as const)
                        .filter((st) => st !== v.status)
                        .map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => runVendorStatus(v, st)}
                            disabled={isPending}
                            className="rounded border border-border bg-secondary/40 px-2 py-1 text-[11px] font-medium text-brand-navy hover:bg-secondary"
                          >
                            Mark {VENDOR_STATUS_LABELS[st]}
                          </button>
                        ))}
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ))
          )}
        </div>
      ) : null}

      {/* Modals */}
      {vendorModal ? (
        <VendorModal
          key={vendorModal.key}
          existing={vendorModal.existing}
          onClose={() => setVendorModal(null)}
          onSaved={(msg) => {
            setVendorModal(null);
            setBanner({ kind: 'success', text: msg });
            router.refresh();
          }}
        />
      ) : null}

      {poModal ? (
        <PoEditorModal
          key={poModal.key}
          existing={poModal.existing}
          vendors={vendors}
          projects={projects}
          inventorySkus={inventorySkus}
          defaultProjectId={defaultProjectId}
          onClose={() => setPoModal(null)}
          onSaved={(msg) => {
            setPoModal(null);
            setTab('pos');
            setBanner({ kind: 'success', text: msg });
            router.refresh();
          }}
        />
      ) : null}

      {receivePo ? (
        <ReceiveGoodsModal
          key={receivePo.id}
          po={receivePo}
          onClose={() => setReceivePo(null)}
          onDone={(msg) => {
            setReceivePo(null);
            setBanner({ kind: 'success', text: msg });
            router.refresh();
          }}
        />
      ) : null}

      {payPo ? (
        <RecordPoPaymentModal
          key={payPo.id}
          po={payPo}
          onClose={() => setPayPo(null)}
          onDone={(msg) => {
            setPayPo(null);
            setBanner({ kind: 'success', text: msg });
            router.refresh();
          }}
        />
      ) : null}

      {linkPo ? (
        <LinkExpenseModal
          key={linkPo.id}
          po={linkPo}
          candidates={unallocatedExpenses}
          onClose={() => setLinkPo(null)}
          onDone={(msg) => {
            setLinkPo(null);
            setBanner({ kind: 'success', text: msg });
            router.refresh();
          }}
        />
      ) : null}

      {cancelPo ? (
        <CancelPoModal
          key={cancelPo.id}
          po={cancelPo}
          onClose={() => setCancelPo(null)}
          onDone={(msg) => {
            setCancelPo(null);
            setBanner({ kind: 'success', text: msg });
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}