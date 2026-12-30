'use server';

import { revalidatePath } from 'next/cache';
import { computePoTotals } from '@/lib/procurement-utils';
import {
  AuthorizationError,
  hasPermission,
  requireAuth,
  requireRole,
  type ActiveSession,
} from '@/lib/permissions/guards';
import { createClient } from '@/lib/supabase/server';
import {
  createInventoryItemSchema,
  linkTransactionToPoSchema,
  optionalReasonActionSchema,
  reasonActionSchema,
  receivePoItemsSchema,
  recordIdSchema,
  recordPoPaymentSchema,
  recordStockMovementSchema,
  savePurchaseOrderDraftSchema,
  saveVendorSchema,
  setVendorStatusSchema,
  updateInventoryItemSchema,
  type CreateInventoryItemInput,
  type LinkTransactionToPoInput,
  type ReceivePoItemsInput,
  type RecordPoPaymentInput,
  type RecordStockMovementInput,
  type SavePurchaseOrderDraftInput,
  type SaveVendorInput,
  type SetVendorStatusInput,
  type UpdateInventoryItemInput,
} from '@/lib/validations/procurement';
import type {
  InventoryItemRow,
  PurchaseOrderRow,
  StockMovementRow,
  VendorRow,
} from '@/types/procurement';

export interface ProcurementActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

function nullIfEmpty(value?: string): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed.length > 0 ? trimmed : null;
}

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof AuthorizationError) {
    return error.message;
  }
  if (error && typeof error === 'object' && 'message' in error) {
    const msg = (error as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim().length > 0) {
      return msg;
    }
  }
  return fallback;
}

function revalidateSupplyChain() {
  revalidatePath('/portal/procurement');
  revalidatePath('/portal/inventory');
  revalidatePath('/portal/finance');
  revalidatePath('/portal/projects');
  revalidatePath('/portal/dashboard');
}

async function requireProcurementAccess(): Promise<ActiveSession> {
  const session = await requireAuth();
  if (
    session.profile.role_code === 'CEO' ||
    (session.profile.role_code === 'ADMIN' &&
      hasPermission(session, 'procurement.manage'))
  ) {
    return session;
  }
  throw new AuthorizationError('Permission denied: procurement.manage required.', 403);
}

async function requireInventoryAccess(): Promise<ActiveSession> {
  const session = await requireAuth();
  if (
    session.profile.role_code === 'CEO' ||
    (session.profile.role_code === 'ADMIN' &&
      hasPermission(session, 'inventory.manage'))
  ) {
    return session;
  }
  throw new AuthorizationError('Permission denied: inventory.manage required.', 403);
}

async function requireReceiveGoodsAccess(): Promise<ActiveSession> {
  const session = await requireAuth();
  if (
    session.profile.role_code === 'CEO' ||
    (session.profile.role_code === 'ADMIN' &&
      (hasPermission(session, 'procurement.manage') ||
        hasPermission(session, 'inventory.manage')))
  ) {
    return session;
  }
  throw new AuthorizationError(
    'Permission denied: procurement.manage or inventory.manage required.',
    403
  );
}

async function requirePoPaymentAccess(): Promise<ActiveSession> {
  const session = await requireAuth();
  if (
    session.profile.role_code === 'CEO' ||
    (session.profile.role_code === 'ADMIN' &&
      hasPermission(session, 'finance.release_money'))
  ) {
    return session;
  }
  throw new AuthorizationError(
    'Permission denied: CEO or finance.release_money required to disburse PO payments.',
    403
  );
}

// --- VENDORS ---

export async function saveVendorAction(
  input: SaveVendorInput
): Promise<ProcurementActionResult<{ id: string; code: string }>> {
  try {
    await requireProcurementAccess();
    const parsed = saveVendorSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid vendor details.',
      };
    }

    const v = parsed.data;
    const supabase = await createClient();

    const payload = {
      name: v.name,
      contact_person: nullIfEmpty(v.contactPerson),
      phone: nullIfEmpty(v.phone),
      email: nullIfEmpty(v.email),
      address: nullIfEmpty(v.address),
      category: nullIfEmpty(v.category),
      tax_id: nullIfEmpty(v.taxId),
      bank_name: nullIfEmpty(v.bankName),
      bank_account_name: nullIfEmpty(v.bankAccountName),
      bank_account_number: nullIfEmpty(v.bankAccountNumber),
      notes: nullIfEmpty(v.notes),
      status: v.status,
    };

    if (v.vendorId) {
      const { data, error } = await supabase
        .from('vendors')
        .update({
          ...payload,
          ...(v.vendorCode ? { vendor_code: v.vendorCode.toUpperCase() } : {}),
        })
        .eq('id', v.vendorId)
        .select('id, vendor_code')
        .single();

      if (error) {
        return { ok: false, error: extractErrorMessage(error, 'Could not update vendor.') };
      }

      const row = data as Pick<VendorRow, 'id' | 'vendor_code'>;
      await supabase.from('procurement_history').insert({
        entity_type: 'vendor',
        entity_id: row.id,
        action: 'updated',
        summary: `Updated vendor ${row.vendor_code} (${v.name}).`,
      });

      revalidateSupplyChain();
      return { ok: true, data: { id: row.id, code: row.vendor_code } };
    }

    const { data, error } = await supabase
      .from('vendors')
      .insert({
        ...payload,
        ...(v.vendorCode ? { vendor_code: v.vendorCode.toUpperCase() } : {}),
      })
      .select('id, vendor_code')
      .single();

    if (error) {
      return { ok: false, error: extractErrorMessage(error, 'Could not create vendor.') };
    }

    const row = data as Pick<VendorRow, 'id' | 'vendor_code'>;
    await supabase.from('procurement_history').insert({
      entity_type: 'vendor',
      entity_id: row.id,
      action: 'created',
      summary: `Registered vendor ${row.vendor_code} (${v.name}).`,
    });

    revalidateSupplyChain();
    return { ok: true, data: { id: row.id, code: row.vendor_code } };
  } catch (error) {
    return { ok: false, error: extractErrorMessage(error, 'Could not save vendor.') };
  }
}

export async function setVendorStatusAction(
  input: SetVendorStatusInput
): Promise<ProcurementActionResult> {
  try {
    await requireProcurementAccess();
    const parsed = setVendorStatusSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid vendor status.' };
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from('vendors')
      .update({ status: parsed.data.status })
      .eq('id', parsed.data.id)
      .select('id, vendor_code')
      .single();

    if (error) {
      return { ok: false, error: extractErrorMessage(error, 'Could not update vendor status.') };
    }

    const row = data as Pick<VendorRow, 'id' | 'vendor_code'>;
    await supabase.from('procurement_history').insert({
      entity_type: 'vendor',
      entity_id: row.id,
      action: 'status_changed',
      summary: `Marked vendor ${row.vendor_code} as ${parsed.data.status}.`,
    });

    revalidateSupplyChain();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: extractErrorMessage(error, 'Could not update vendor status.') };
  }
}

// --- PURCHASE ORDERS ---

export async function savePurchaseOrderDraftAction(
  input: SavePurchaseOrderDraftInput
): Promise<ProcurementActionResult<{ id: string; code: string }>> {
  try {
    await requireProcurementAccess();
    const parsed = savePurchaseOrderDraftSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid purchase order details.',
      };
    }

    const d = parsed.data;
    const totals = computePoTotals(d.items, d.discountNgn, d.vatRate);
    if (d.discountNgn > totals.subtotal + 0.001) {
      return { ok: false, error: 'Discount cannot exceed the PO subtotal.' };
    }

    const supabase = await createClient();

    // Validate vendor exists and isn't blacklisted for new POs
    const { data: vendorData, error: vendorErr } = await supabase
      .from('vendors')
      .select('id, status')
      .eq('id', d.vendorId)
      .maybeSingle();

    if (vendorErr || !vendorData) {
      return { ok: false, error: 'Selected vendor was not found.' };
    }
    const vendorRow = vendorData as Pick<VendorRow, 'id' | 'status'>;
    if (!d.poId && vendorRow.status === 'blacklisted') {
      return {
        ok: false,
        error: 'Cannot raise a new purchase order for a blacklisted vendor.',
      };
    }

    // Verify any linked inventory SKUs exist before touching line items
    const invIds = Array.from(
      new Set(
        d.items
          .map((item) => item.inventoryItemId)
          .filter((id): id is string => Boolean(id))
      )
    );
    if (invIds.length > 0) {
      const { data: foundInv, error: invErr } = await supabase
        .from('inventory_items')
        .select('id')
        .in('id', invIds);
      if (invErr) {
        return { ok: false, error: extractErrorMessage(invErr, 'Could not verify inventory SKUs.') };
      }
      if ((foundInv ?? []).length !== invIds.length) {
        return { ok: false, error: 'One or more linked inventory SKUs were not found.' };
      }
    }

    const baseHeader = {
      vendor_id: d.vendorId,
      project_id: nullIfEmpty(d.projectId),
      title: d.title,
      order_date: d.orderDate,
      expected_delivery_date: nullIfEmpty(d.expectedDeliveryDate),
      currency: d.currency.toUpperCase() || 'NGN',
      delivery_location: nullIfEmpty(d.deliveryLocation),
      terms: nullIfEmpty(d.terms),
      notes: nullIfEmpty(d.notes),
    };

    if (d.poId) {
      const { data: existingPo, error: loadErr } = await supabase
        .from('purchase_orders')
        .select('id, po_code, status')
        .eq('id', d.poId)
        .maybeSingle();

      if (loadErr || !existingPo) {
        return { ok: false, error: 'Purchase order draft not found.' };
      }
      const existing = existingPo as Pick<PurchaseOrderRow, 'id' | 'po_code' | 'status'>;
      if (existing.status !== 'draft') {
        return { ok: false, error: 'Only draft purchase orders can be edited.' };
      }

      // Snapshot old item IDs so we insert new lines first (non-destructive if insert fails)
      const { data: oldItemsData } = await supabase
        .from('purchase_order_items')
        .select('id')
        .eq('purchase_order_id', d.poId);
      const oldIds = ((oldItemsData ?? []) as Array<{ id: string }>).map((r) => r.id);

      const { error: insErr } = await supabase.from('purchase_order_items').insert(
        d.items.map((line, index) => ({
          purchase_order_id: d.poId,
          inventory_item_id: nullIfEmpty(line.inventoryItemId),
          description: line.description,
          unit: line.unit,
          quantity_ordered: line.quantityOrdered,
          unit_price_ngn: line.unitPriceNgn,
          sort_order: index,
        }))
      );

      if (insErr) {
        return {
          ok: false,
          error: extractErrorMessage(insErr, 'Could not update PO line items.'),
        };
      }

      if (oldIds.length > 0) {
        const { error: delErr } = await supabase
          .from('purchase_order_items')
          .delete()
          .in('id', oldIds);
        if (delErr) {
          return {
            ok: false,
            error: extractErrorMessage(delErr, 'Could not remove previous PO line items.'),
          };
        }
      }

      // Update header after lines are replaced so discount clamping uses new subtotal
      const { data: updatedPo, error: updErr } = await supabase
        .from('purchase_orders')
        .update({
          ...baseHeader,
          discount_ngn: d.discountNgn,
          vat_rate: d.vatRate,
        })
        .eq('id', d.poId)
        .select('id, po_code')
        .single();

      if (updErr) {
        return {
          ok: false,
          error: extractErrorMessage(updErr, 'Could not update purchase order draft.'),
        };
      }

      const row = updatedPo as Pick<PurchaseOrderRow, 'id' | 'po_code'>;
      await supabase.from('procurement_history').insert({
        entity_type: 'purchase_order',
        entity_id: row.id,
        action: 'updated',
        summary: `Updated draft ${row.po_code} (${d.items.length} line item(s)).`,
      });

      revalidateSupplyChain();
      return { ok: true, data: { id: row.id, code: row.po_code } };
    }

    // Create new draft PO (discount/vat applied after items insert to avoid subtotal=0 clamping)
    const { data: createdPo, error: createErr } = await supabase
      .from('purchase_orders')
      .insert({
        ...baseHeader,
        status: 'draft',
        discount_ngn: 0,
        vat_rate: d.vatRate,
      })
      .select('id, po_code')
      .single();

    if (createErr || !createdPo) {
      return {
        ok: false,
        error: extractErrorMessage(createErr, 'Could not create purchase order draft.'),
      };
    }

    const created = createdPo as Pick<PurchaseOrderRow, 'id' | 'po_code'>;
    const { error: linesErr } = await supabase.from('purchase_order_items').insert(
      d.items.map((line, index) => ({
        purchase_order_id: created.id,
        inventory_item_id: nullIfEmpty(line.inventoryItemId),
        description: line.description,
        unit: line.unit,
        quantity_ordered: line.quantityOrdered,
        unit_price_ngn: line.unitPriceNgn,
        sort_order: index,
      }))
    );

    if (linesErr) {
      await supabase.from('purchase_orders').delete().eq('id', created.id);
      return {
        ok: false,
        error: extractErrorMessage(linesErr, 'Could not save PO line items.'),
      };
    }

    if (d.discountNgn > 0) {
      const { error: discErr } = await supabase
        .from('purchase_orders')
        .update({ discount_ngn: d.discountNgn, vat_rate: d.vatRate })
        .eq('id', created.id);
      if (discErr) {
        return {
          ok: false,
          error: extractErrorMessage(discErr, 'Draft saved, but discount could not be applied.'),
        };
      }
    }

    await supabase.from('procurement_history').insert({
      entity_type: 'purchase_order',
      entity_id: created.id,
      action: 'created',
      summary: `Created draft ${created.po_code} (${d.items.length} line item(s)).`,
    });

    revalidateSupplyChain();
    return { ok: true, data: { id: created.id, code: created.po_code } };
  } catch (error) {
    return {
      ok: false,
      error: extractErrorMessage(error, 'Could not save purchase order draft.'),
    };
  }
}

export async function deleteDraftPurchaseOrderAction(input: {
  id: string;
}): Promise<ProcurementActionResult> {
  try {
    await requireProcurementAccess();
    const parsed = recordIdSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: 'Invalid purchase order ID.' };
    }

    const supabase = await createClient();
    const { error } = await supabase
      .from('purchase_orders')
      .delete()
      .eq('id', parsed.data.id)
      .eq('status', 'draft');

    if (error) {
      return {
        ok: false,
        error: extractErrorMessage(error, 'Could not delete draft purchase order.'),
      };
    }

    revalidateSupplyChain();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: extractErrorMessage(error, 'Could not delete draft purchase order.'),
    };
  }
}

export async function submitPurchaseOrderAction(input: {
  id: string;
}): Promise<ProcurementActionResult> {
  try {
    await requireProcurementAccess();
    const parsed = recordIdSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: 'Invalid purchase order ID.' };
    }

    const supabase = await createClient();
    const { error } = await supabase.rpc('submit_purchase_order', {
      p_po_id: parsed.data.id,
    });
    if (error) {
      return {
        ok: false,
        error: extractErrorMessage(error, 'Could not submit purchase order.'),
      };
    }

    revalidateSupplyChain();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: extractErrorMessage(error, 'Could not submit purchase order.'),
    };
  }
}

export async function returnPurchaseOrderToDraftAction(input: {
  id: string;
  reason?: string;
}): Promise<ProcurementActionResult> {
  try {
    await requireProcurementAccess();
    const parsed = optionalReasonActionSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid input.' };
    }

    const supabase = await createClient();
    const { error } = await supabase.rpc('return_purchase_order_to_draft', {
      p_po_id: parsed.data.id,
      p_reason: nullIfEmpty(parsed.data.reason),
    });
    if (error) {
      return {
        ok: false,
        error: extractErrorMessage(error, 'Could not return purchase order to draft.'),
      };
    }

    revalidateSupplyChain();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: extractErrorMessage(error, 'Could not return purchase order to draft.'),
    };
  }
}

export async function approvePurchaseOrderAction(input: {
  id: string;
}): Promise<ProcurementActionResult> {
  try {
    await requireRole(['CEO']);
    const parsed = recordIdSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: 'Invalid purchase order ID.' };
    }

    const supabase = await createClient();
    const { error } = await supabase.rpc('approve_purchase_order', {
      p_po_id: parsed.data.id,
    });
    if (error) {
      return {
        ok: false,
        error: extractErrorMessage(error, 'Could not approve purchase order.'),
      };
    }

    revalidateSupplyChain();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: extractErrorMessage(error, 'Could not approve purchase order.'),
    };
  }
}

export async function cancelPurchaseOrderAction(input: {
  id: string;
  reason: string;
}): Promise<ProcurementActionResult> {
  try {
    await requireProcurementAccess();
    const parsed = reasonActionSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid input.' };
    }

    const supabase = await createClient();
    const { error } = await supabase.rpc('cancel_purchase_order', {
      p_po_id: parsed.data.id,
      p_reason: parsed.data.reason,
    });
    if (error) {
      return {
        ok: false,
        error: extractErrorMessage(error, 'Could not cancel purchase order.'),
      };
    }

    revalidateSupplyChain();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: extractErrorMessage(error, 'Could not cancel purchase order.'),
    };
  }
}

export async function receivePurchaseOrderItemsAction(
  input: ReceivePoItemsInput
): Promise<ProcurementActionResult<{ status: string }>> {
  try {
    await requireReceiveGoodsAccess();
    const parsed = receivePoItemsSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid receipt details.',
      };
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc('receive_purchase_order_items', {
      p_po_id: parsed.data.poId,
      p_receipts: parsed.data.receipts.map((entry) => ({
        item_id: entry.itemId,
        qty_received: entry.qtyReceived,
      })),
      p_received_date: nullIfEmpty(parsed.data.receivedDate),
      p_reference_note: nullIfEmpty(parsed.data.referenceNote),
    });

    if (error) {
      return {
        ok: false,
        error: extractErrorMessage(error, 'Could not receive PO goods.'),
      };
    }

    const row = data as Pick<PurchaseOrderRow, 'status'> | null;
    revalidateSupplyChain();
    return { ok: true, data: { status: row?.status ?? 'partially_received' } };
  } catch (error) {
    return {
      ok: false,
      error: extractErrorMessage(error, 'Could not receive PO goods.'),
    };
  }
}

export async function recordPoPaymentAction(
  input: RecordPoPaymentInput
): Promise<ProcurementActionResult<{ txCode: string; amountNgn: number }>> {
  try {
    await requirePoPaymentAccess();
    const parsed = recordPoPaymentSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid payment details.',
      };
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc('record_po_payment', {
      p_po_id: parsed.data.poId,
      p_amount_ngn: parsed.data.amountNgn,
      p_payment_method: parsed.data.paymentMethod,
      p_payment_reference: nullIfEmpty(parsed.data.paymentReference),
      p_paid_date: nullIfEmpty(parsed.data.paidDate),
      p_note: nullIfEmpty(parsed.data.note),
    });

    if (error) {
      return {
        ok: false,
        error: extractErrorMessage(error, 'Could not record PO payment.'),
      };
    }

    const res = data as { tx_code?: string; amount_ngn?: number } | null;
    revalidateSupplyChain();
    return {
      ok: true,
      data: {
        txCode: res?.tx_code ?? 'EXP',
        amountNgn: Number(res?.amount_ngn ?? parsed.data.amountNgn),
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: extractErrorMessage(error, 'Could not record PO payment.'),
    };
  }
}

export async function linkTransactionToPoAction(
  input: LinkTransactionToPoInput
): Promise<ProcurementActionResult<{ txCode: string; allocatedNgn: number }>> {
  try {
    await requireRole(['CEO']);
    const parsed = linkTransactionToPoSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid link details.',
      };
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc('link_transaction_to_po', {
      p_po_id: parsed.data.poId,
      p_transaction_id: parsed.data.transactionId,
      p_amount_ngn: parsed.data.amountNgn,
      p_note: nullIfEmpty(parsed.data.note),
    });

    if (error) {
      return {
        ok: false,
        error: extractErrorMessage(error, 'Could not link existing expense.'),
      };
    }

    const res = data as { tx_code?: string; allocated_ngn?: number } | null;
    revalidateSupplyChain();
    return {
      ok: true,
      data: {
        txCode: res?.tx_code ?? 'TXN',
        allocatedNgn: Number(res?.allocated_ngn ?? parsed.data.amountNgn),
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: extractErrorMessage(error, 'Could not link existing expense.'),
    };
  }
}

// --- INVENTORY & STOCK LEDGER ---

export async function createInventoryItemAction(
  input: CreateInventoryItemInput
): Promise<ProcurementActionResult<{ id: string; sku: string }>> {
  try {
    await requireInventoryAccess();
    const parsed = createInventoryItemSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid inventory item details.',
      };
    }

    const d = parsed.data;
    const supabase = await createClient();
    const { data, error } = await supabase.rpc('create_inventory_item', {
      p_sku: nullIfEmpty(d.sku),
      p_name: d.name,
      p_category: d.category,
      p_unit: d.unit,
      p_opening_qty: d.openingQty,
      p_reorder_level: d.reorderLevel,
      p_unit_cost_ngn: d.unitCostNgn,
      p_storage_location: nullIfEmpty(d.storageLocation),
      p_description: nullIfEmpty(d.description),
    });

    if (error) {
      return {
        ok: false,
        error: extractErrorMessage(error, 'Could not create inventory item.'),
      };
    }

    const row = data as Pick<InventoryItemRow, 'id' | 'sku'>;
    revalidateSupplyChain();
    return { ok: true, data: { id: row.id, sku: row.sku } };
  } catch (error) {
    return {
      ok: false,
      error: extractErrorMessage(error, 'Could not create inventory item.'),
    };
  }
}

export async function updateInventoryItemAction(
  input: UpdateInventoryItemInput
): Promise<ProcurementActionResult> {
  try {
    await requireInventoryAccess();
    const parsed = updateInventoryItemSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid inventory item details.',
      };
    }

    const d = parsed.data;
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('inventory_items')
      .update({
        name: d.name,
        category: d.category,
        unit: d.unit,
        reorder_level: d.reorderLevel,
        storage_location: nullIfEmpty(d.storageLocation),
        description: nullIfEmpty(d.description),
        is_active: d.isActive,
      })
      .eq('id', d.itemId)
      .select('id, sku')
      .single();

    if (error) {
      return {
        ok: false,
        error: extractErrorMessage(error, 'Could not update inventory item.'),
      };
    }

    const row = data as Pick<InventoryItemRow, 'id' | 'sku'>;
    await supabase.from('procurement_history').insert({
      entity_type: 'inventory_item',
      entity_id: row.id,
      action: 'updated',
      summary: `Updated metadata for ${row.sku} (${d.name}).`,
    });

    revalidateSupplyChain();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: extractErrorMessage(error, 'Could not update inventory item.'),
    };
  }
}

export async function recordStockMovementAction(
  input: RecordStockMovementInput
): Promise<ProcurementActionResult<{ movementCode: string; quantityAfter: number }>> {
  try {
    await requireInventoryAccess();
    const parsed = recordStockMovementSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid stock movement details.',
      };
    }

    const d = parsed.data;
    const supabase = await createClient();
    const { data, error } = await supabase.rpc('record_stock_movement', {
      p_inventory_item_id: d.inventoryItemId,
      p_movement_type: d.movementType,
      p_quantity: d.quantity,
      p_project_id: nullIfEmpty(d.projectId),
      p_unit_cost_ngn: d.unitCostNgn ?? null,
      p_recipient_name: nullIfEmpty(d.recipientName),
      p_reference_note: nullIfEmpty(d.referenceNote),
      p_movement_date: nullIfEmpty(d.movementDate),
    });

    if (error) {
      return {
        ok: false,
        error: extractErrorMessage(error, 'Could not record stock movement.'),
      };
    }

    const row = data as Pick<StockMovementRow, 'movement_code' | 'quantity_after'>;
    revalidateSupplyChain();
    return {
      ok: true,
      data: {
        movementCode: row.movement_code,
        quantityAfter: Number(row.quantity_after),
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: extractErrorMessage(error, 'Could not record stock movement.'),
    };
  }
}