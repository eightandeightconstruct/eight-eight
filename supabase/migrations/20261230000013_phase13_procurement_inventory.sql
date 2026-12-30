-- Phase 13: Procurement (Vendors, Purchase Orders, PO Payments) & Inventory (Stock Ledger)
-- Security rules:
--   1. ADMIN has NO access unless CEO enables procurement.manage and/or inventory.manage.
--   2. Vendors & POs are managed via procurement.manage; ONLY the CEO can approve POs.
--   3. Approved/received PO line items & totals are locked by trigger.
--   4. Existing Phase 11 financial_transactions rows are NEVER modified to link payments;
--      public.purchase_order_payments links POs to settled expense rows (zero double-counting).
--   5. Inventory quantity_on_hand & unit_cost_ngn can ONLY change via SECURITY DEFINER RPCs
--      that write an immutable row to public.stock_movements.
--   6. Explicit least-privilege table & function GRANTs for authenticated role; none for anon/public.

-- 1. Enums (idempotent)
do $$
begin
  if not exists (
    select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
    where t.typname = 'vendor_status' and n.nspname = 'public'
  ) then
    create type public.vendor_status as enum ('active', 'inactive', 'blacklisted');
  end if;

  if not exists (
    select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
    where t.typname = 'purchase_order_status' and n.nspname = 'public'
  ) then
    create type public.purchase_order_status as enum (
      'draft',
      'pending_approval',
      'approved',
      'partially_received',
      'received',
      'cancelled'
    );
  end if;

  if not exists (
    select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
    where t.typname = 'purchase_order_payment_status' and n.nspname = 'public'
  ) then
    create type public.purchase_order_payment_status as enum (
      'unpaid',
      'partially_paid',
      'paid'
    );
  end if;

  if not exists (
    select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
    where t.typname = 'inventory_category' and n.nspname = 'public'
  ) then
    create type public.inventory_category as enum (
      'marine_hardware',
      'structural_steel',
      'timber_aggregates',
      'concrete_cement',
      'fasteners_bolts',
      'pipes_fittings',
      'electrical',
      'safety_ppe',
      'consumables',
      'fuel_lubricants',
      'other'
    );
  end if;

  if not exists (
    select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
    where t.typname = 'stock_movement_type' and n.nspname = 'public'
  ) then
    create type public.stock_movement_type as enum (
      'opening_balance',
      'po_receipt',
      'project_issue',
      'project_return',
      'adjustment_in',
      'adjustment_out'
    );
  end if;
end $$;

-- 2. Helper Functions
create or replace function public.set_procurement_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.has_procurement_perm()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.current_user_role() = 'CEO'::public.app_role
    or (
      public.current_user_role() = 'ADMIN'::public.app_role
      and public.has_permission('procurement.manage')
    );
$$;

create or replace function public.has_inventory_perm()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.current_user_role() = 'CEO'::public.app_role
    or (
      public.current_user_role() = 'ADMIN'::public.app_role
      and public.has_permission('inventory.manage')
    );
$$;

create or replace function public.can_view_supply_chain()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_procurement_perm() or public.has_inventory_perm();
$$;

create or replace function public.is_trusted_procurement_rpc()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(current_setting('app.trusted_procurement_rpc', true), '') = 'on';
$$;

-- 3. Core Tables
create table if not exists public.vendors (
  id uuid primary key default gen_random_uuid(),
  vendor_code text not null unique default (
    'VND-' || upper(substring(replace(gen_random_uuid()::text, '-', '') from 1 for 6))
  ),
  name text not null check (length(trim(name)) >= 2),
  contact_person text,
  phone text,
  email text,
  address text,
  category text,
  tax_id text,
  bank_name text,
  bank_account_name text,
  bank_account_number text,
  notes text,
  status public.vendor_status not null default 'active',
  created_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique default (
    'SKU-' || upper(substring(replace(gen_random_uuid()::text, '-', '') from 1 for 6))
  ),
  name text not null check (length(trim(name)) >= 2),
  category public.inventory_category not null default 'other',
  unit text not null default 'pcs' check (length(trim(unit)) >= 1),
  quantity_on_hand numeric(14,3) not null default 0 check (quantity_on_hand >= 0),
  reorder_level numeric(14,3) not null default 0 check (reorder_level >= 0),
  unit_cost_ngn numeric(14,2) not null default 0 check (unit_cost_ngn >= 0),
  storage_location text,
  description text,
  is_active boolean not null default true,
  created_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  po_code text not null unique default (
    'PO-' || to_char(now() at time zone 'Africa/Lagos', 'YYYYMMDD') || '-' ||
    upper(substring(replace(gen_random_uuid()::text, '-', '') from 1 for 6))
  ),
  vendor_id uuid not null references public.vendors (id) on delete restrict,
  project_id uuid references public.projects (id) on delete set null,
  title text not null check (length(trim(title)) >= 3),
  status public.purchase_order_status not null default 'draft',
  payment_status public.purchase_order_payment_status not null default 'unpaid',
  order_date date not null default (now() at time zone 'Africa/Lagos')::date,
  expected_delivery_date date,
  currency text not null default 'NGN',
  subtotal_ngn numeric(14,2) not null default 0 check (subtotal_ngn >= 0),
  discount_ngn numeric(14,2) not null default 0 check (discount_ngn >= 0),
  vat_rate numeric(5,2) not null default 0 check (vat_rate >= 0 and vat_rate <= 50),
  vat_ngn numeric(14,2) not null default 0 check (vat_ngn >= 0),
  total_ngn numeric(14,2) not null default 0 check (total_ngn >= 0),
  amount_paid_ngn numeric(14,2) not null default 0 check (amount_paid_ngn >= 0),
  balance_due_ngn numeric(14,2) not null default 0 check (balance_due_ngn >= 0),
  delivery_location text,
  terms text,
  notes text,
  approved_by uuid references public.profiles (id),
  approved_at timestamptz,
  cancelled_by uuid references public.profiles (id),
  cancelled_at timestamptz,
  cancel_reason text,
  created_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.purchase_order_items (
  id uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null references public.purchase_orders (id) on delete cascade,
  inventory_item_id uuid references public.inventory_items (id) on delete set null,
  description text not null check (length(trim(description)) >= 2),
  unit text not null default 'pcs' check (length(trim(unit)) >= 1),
  quantity_ordered numeric(14,3) not null check (quantity_ordered > 0),
  quantity_received numeric(14,3) not null default 0 check (quantity_received >= 0),
  unit_price_ngn numeric(14,2) not null check (unit_price_ngn >= 0),
  line_total_ngn numeric(14,2) not null default 0 check (line_total_ngn >= 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint chk_po_item_qty_received check (quantity_received <= quantity_ordered)
);

create table if not exists public.purchase_order_payments (
  id uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null references public.purchase_orders (id) on delete restrict,
  transaction_id uuid not null references public.financial_transactions (id) on delete restrict,
  amount_ngn numeric(14,2) not null check (amount_ngn > 0),
  status text not null default 'active' check (status in ('active', 'voided')),
  note text,
  linked_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now()
);

create unique index if not exists uq_po_payment_active_link
  on public.purchase_order_payments (purchase_order_id, transaction_id)
  where status = 'active';

create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  movement_code text not null unique default (
    'STK-' || to_char(now() at time zone 'Africa/Lagos', 'YYYYMMDD') || '-' ||
    upper(substring(replace(gen_random_uuid()::text, '-', '') from 1 for 6))
  ),
  inventory_item_id uuid not null references public.inventory_items (id) on delete restrict,
  movement_type public.stock_movement_type not null,
  quantity_delta numeric(14,3) not null check (quantity_delta <> 0),
  quantity_after numeric(14,3) not null check (quantity_after >= 0),
  unit_cost_ngn numeric(14,2) not null default 0 check (unit_cost_ngn >= 0),
  project_id uuid references public.projects (id) on delete set null,
  purchase_order_id uuid references public.purchase_orders (id) on delete set null,
  purchase_order_item_id uuid references public.purchase_order_items (id) on delete set null,
  reference_note text,
  recipient_name text,
  movement_date date not null default (now() at time zone 'Africa/Lagos')::date,
  created_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now()
);

create table if not exists public.procurement_history (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (
    entity_type in ('vendor', 'purchase_order', 'inventory_item', 'stock_movement')
  ),
  entity_id uuid not null,
  action text not null,
  summary text not null,
  metadata jsonb not null default '{}'::jsonb,
  actor_id uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_vendors_status on public.vendors (status);
create index if not exists idx_inventory_items_category on public.inventory_items (category);
create index if not exists idx_inventory_items_active on public.inventory_items (is_active);
create index if not exists idx_purchase_orders_vendor on public.purchase_orders (vendor_id);
create index if not exists idx_purchase_orders_project on public.purchase_orders (project_id);
create index if not exists idx_purchase_orders_status on public.purchase_orders (status);
create index if not exists idx_po_items_po on public.purchase_order_items (purchase_order_id);
create index if not exists idx_po_items_inventory on public.purchase_order_items (inventory_item_id);
create index if not exists idx_po_payments_po on public.purchase_order_payments (purchase_order_id);
create index if not exists idx_po_payments_tx on public.purchase_order_payments (transaction_id);
create index if not exists idx_stock_movements_item on public.stock_movements (inventory_item_id, created_at desc);
create index if not exists idx_stock_movements_project on public.stock_movements (project_id);
create index if not exists idx_stock_movements_po on public.stock_movements (purchase_order_id);
create index if not exists idx_procurement_history_entity on public.procurement_history (entity_type, entity_id, created_at desc);

-- 4. Totals Recalculation Helpers (SECURITY DEFINER)
create or replace function public.recalc_purchase_order_totals(p_po_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.trusted_procurement_rpc', true), '');
  v_po public.purchase_orders%rowtype;
  v_subtotal numeric(14,2);
  v_discount numeric(14,2);
  v_taxable numeric(14,2);
  v_vat numeric(14,2);
  v_total numeric(14,2);
  v_paid numeric(14,2);
  v_balance numeric(14,2);
  v_pay_status public.purchase_order_payment_status;
begin
  select * into v_po from public.purchase_orders where id = p_po_id for update;
  if not found then return; end if;

  select coalesce(round(sum(line_total_ngn), 2), 0)
    into v_subtotal
    from public.purchase_order_items
   where purchase_order_id = p_po_id;

  v_discount := least(greatest(coalesce(v_po.discount_ngn, 0), 0), v_subtotal);
  v_taxable := greatest(0, round(v_subtotal - v_discount, 2));
  v_vat := round(v_taxable * (coalesce(v_po.vat_rate, 0) / 100.0), 2);
  v_total := round(v_taxable + v_vat, 2);

  select coalesce(round(sum(pop.amount_ngn), 2), 0)
    into v_paid
    from public.purchase_order_payments pop
    join public.financial_transactions ft on ft.id = pop.transaction_id
   where pop.purchase_order_id = p_po_id
     and pop.status = 'active'
     and ft.status = 'paid'
     and ft.direction = 'expense';

  v_balance := greatest(0, round(v_total - v_paid, 2));
  v_pay_status := case
    when v_paid <= 0 then 'unpaid'::public.purchase_order_payment_status
    when v_total > 0 and v_paid + 0.009 >= v_total then 'paid'::public.purchase_order_payment_status
    else 'partially_paid'::public.purchase_order_payment_status
  end;

  perform set_config('app.trusted_procurement_rpc', 'on', true);
  update public.purchase_orders
     set subtotal_ngn = v_subtotal,
         discount_ngn = v_discount,
         vat_ngn = v_vat,
         total_ngn = v_total,
         amount_paid_ngn = v_paid,
         balance_due_ngn = v_balance,
         payment_status = v_pay_status
   where id = p_po_id;
  perform set_config('app.trusted_procurement_rpc', v_prev, true);
end;
$$;

-- 5. Guard & Maintenance Triggers
drop trigger if exists trg_vendors_updated_at on public.vendors;
create trigger trg_vendors_updated_at
  before update on public.vendors
  for each row execute function public.set_procurement_updated_at();

drop trigger if exists trg_inventory_items_updated_at on public.inventory_items;
create trigger trg_inventory_items_updated_at
  before update on public.inventory_items
  for each row execute function public.set_procurement_updated_at();

drop trigger if exists trg_purchase_orders_updated_at on public.purchase_orders;
create trigger trg_purchase_orders_updated_at
  before update on public.purchase_orders
  for each row execute function public.set_procurement_updated_at();

create or replace function public.guard_inventory_item_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_trusted_procurement_rpc() then
    if tg_op = 'INSERT' and coalesce(new.quantity_on_hand, 0) <> 0 then
      raise exception 'Opening stock must be created via create_inventory_item RPC so stock_movements stays accurate.';
    end if;
    if tg_op = 'UPDATE' then
      if new.quantity_on_hand is distinct from old.quantity_on_hand then
        raise exception 'quantity_on_hand cannot be edited directly. Use stock movement or PO receiving RPCs.';
      end if;
      if new.unit_cost_ngn is distinct from old.unit_cost_ngn then
        raise exception 'unit_cost_ngn cannot be edited directly. It updates via opening stock, PO receipts, or stock adjustments.';
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_inventory_item on public.inventory_items;
create trigger trg_guard_inventory_item
  before insert or update on public.inventory_items
  for each row execute function public.guard_inventory_item_write();

create or replace function public.guard_purchase_order_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_taxable numeric(14,2);
begin
  if tg_op = 'DELETE' then
    if not public.is_trusted_procurement_rpc() and old.status <> 'draft' then
      raise exception 'Only draft purchase orders can be deleted.';
    end if;
    return old;
  end if;

  if not public.is_trusted_procurement_rpc() then
    if tg_op = 'INSERT' then
      if new.status <> 'draft' then
        raise exception 'New purchase orders must start in draft status.';
      end if;
      if new.payment_status <> 'unpaid' or coalesce(new.amount_paid_ngn, 0) <> 0 then
        raise exception 'New purchase orders must start unpaid with zero amount_paid_ngn.';
      end if;
      if new.approved_by is not null or new.cancelled_by is not null then
        raise exception 'Approval and cancellation fields are managed by RPC.';
      end if;
      new.subtotal_ngn := 0;
      new.vat_ngn := 0;
      new.total_ngn := 0;
      new.balance_due_ngn := 0;
      return new;
    end if;

    if tg_op = 'UPDATE' then
      if old.status <> 'draft' then
        raise exception 'Only draft purchase orders can be edited directly. Approved/active POs are locked.';
      end if;
      if new.status is distinct from old.status then
        raise exception 'Use procurement RPCs to submit, approve, receive, or cancel a purchase order.';
      end if;
      if new.approved_by is distinct from old.approved_by
         or new.approved_at is distinct from old.approved_at
         or new.cancelled_by is distinct from old.cancelled_by
         or new.cancelled_at is distinct from old.cancelled_at
         or new.amount_paid_ngn is distinct from old.amount_paid_ngn
         or new.payment_status is distinct from old.payment_status then
        raise exception 'Protected purchase order fields cannot be updated directly.';
      end if;
      new.subtotal_ngn := old.subtotal_ngn;
      new.discount_ngn := least(greatest(coalesce(new.discount_ngn, 0), 0), old.subtotal_ngn);
      v_taxable := greatest(0, round(old.subtotal_ngn - new.discount_ngn, 2));
      new.vat_ngn := round(v_taxable * (coalesce(new.vat_rate, 0) / 100.0), 2);
      new.total_ngn := round(v_taxable + new.vat_ngn, 2);
      new.balance_due_ngn := greatest(0, round(new.total_ngn - old.amount_paid_ngn, 2));
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_purchase_order on public.purchase_orders;
create trigger trg_guard_purchase_order
  before insert or update or delete on public.purchase_orders
  for each row execute function public.guard_purchase_order_write();

create or replace function public.guard_purchase_order_item_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_po_status public.purchase_order_status;
begin
  if tg_op = 'DELETE' then
    if not public.is_trusted_procurement_rpc() then
      select status into v_po_status from public.purchase_orders where id = old.purchase_order_id;
      if found and v_po_status <> 'draft' then
        raise exception 'Line items can only be deleted while the purchase order is draft.';
      end if;
    end if;
    return old;
  end if;

  new.line_total_ngn := round(new.quantity_ordered * new.unit_price_ngn, 2);

  if not public.is_trusted_procurement_rpc() then
    select status into v_po_status from public.purchase_orders where id = new.purchase_order_id;
    if v_po_status is distinct from 'draft' then
      raise exception 'Line items can only be added or edited while the purchase order is draft.';
    end if;
    if coalesce(new.quantity_received, 0) <> 0 then
      raise exception 'quantity_received is updated strictly via receive_purchase_order_items RPC.';
    end if;
    if tg_op = 'UPDATE' and new.purchase_order_id is distinct from old.purchase_order_id then
      raise exception 'Cannot move a line item to a different purchase order.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_po_item on public.purchase_order_items;
create trigger trg_guard_po_item
  before insert or update or delete on public.purchase_order_items
  for each row execute function public.guard_purchase_order_item_write();

create or replace function public.after_purchase_order_item_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.recalc_purchase_order_totals(old.purchase_order_id);
  else
    perform public.recalc_purchase_order_totals(new.purchase_order_id);
    if tg_op = 'UPDATE' and old.purchase_order_id is distinct from new.purchase_order_id then
      perform public.recalc_purchase_order_totals(old.purchase_order_id);
    end if;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_after_po_item_change on public.purchase_order_items;
create trigger trg_after_po_item_change
  after insert or update or delete on public.purchase_order_items
  for each row execute function public.after_purchase_order_item_change();

-- 6. SECURITY DEFINER RPCs
create or replace function public.submit_purchase_order(p_po_id uuid)
returns public.purchase_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.trusted_procurement_rpc', true), '');
  v_po public.purchase_orders%rowtype;
  v_item_count integer;
begin
  if not public.has_procurement_perm() then
    raise exception 'Permission denied: procurement.manage required.';
  end if;

  select * into v_po from public.purchase_orders where id = p_po_id for update;
  if not found then raise exception 'Purchase order not found.'; end if;
  if v_po.status <> 'draft' then
    raise exception 'Only draft purchase orders can be submitted for approval.';
  end if;

  select count(*) into v_item_count from public.purchase_order_items where purchase_order_id = p_po_id;
  if v_item_count = 0 then
    raise exception 'Add at least one line item before submitting.';
  end if;

  perform public.recalc_purchase_order_totals(p_po_id);

  perform set_config('app.trusted_procurement_rpc', 'on', true);
  update public.purchase_orders
     set status = 'pending_approval'
   where id = p_po_id
   returning * into v_po;
  perform set_config('app.trusted_procurement_rpc', v_prev, true);

  insert into public.procurement_history (entity_type, entity_id, action, summary, actor_id)
  values ('purchase_order', p_po_id, 'submitted', 'Submitted ' || v_po.po_code || ' for CEO approval.', auth.uid());

  return v_po;
end;
$$;

create or replace function public.return_purchase_order_to_draft(
  p_po_id uuid,
  p_reason text default null
)
returns public.purchase_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.trusted_procurement_rpc', true), '');
  v_po public.purchase_orders%rowtype;
begin
  if not public.has_procurement_perm() then
    raise exception 'Permission denied: procurement.manage required.';
  end if;

  select * into v_po from public.purchase_orders where id = p_po_id for update;
  if not found then raise exception 'Purchase order not found.'; end if;
  if v_po.status <> 'pending_approval' then
    raise exception 'Only pending purchase orders can be returned to draft.';
  end if;

  perform set_config('app.trusted_procurement_rpc', 'on', true);
  update public.purchase_orders
     set status = 'draft'
   where id = p_po_id
   returning * into v_po;
  perform set_config('app.trusted_procurement_rpc', v_prev, true);

  insert into public.procurement_history (entity_type, entity_id, action, summary, metadata, actor_id)
  values (
    'purchase_order',
    p_po_id,
    'returned_to_draft',
    'Returned ' || v_po.po_code || ' to draft.',
    jsonb_build_object('reason', nullif(trim(coalesce(p_reason, '')), '')),
    auth.uid()
  );

  return v_po;
end;
$$;

create or replace function public.approve_purchase_order(p_po_id uuid)
returns public.purchase_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.trusted_procurement_rpc', true), '');
  v_po public.purchase_orders%rowtype;
  v_item_count integer;
begin
  if public.current_user_role() <> 'CEO'::public.app_role then
    raise exception 'Only the CEO can approve purchase orders.';
  end if;

  select * into v_po from public.purchase_orders where id = p_po_id for update;
  if not found then raise exception 'Purchase order not found.'; end if;
  if v_po.status not in ('draft', 'pending_approval') then
    raise exception 'Only draft or pending purchase orders can be approved.';
  end if;

  select count(*) into v_item_count from public.purchase_order_items where purchase_order_id = p_po_id;
  if v_item_count = 0 then
    raise exception 'Cannot approve a purchase order with no line items.';
  end if;

  perform public.recalc_purchase_order_totals(p_po_id);

  perform set_config('app.trusted_procurement_rpc', 'on', true);
  update public.purchase_orders
     set status = 'approved',
         approved_by = auth.uid(),
         approved_at = now()
   where id = p_po_id
   returning * into v_po;
  perform set_config('app.trusted_procurement_rpc', v_prev, true);

  insert into public.procurement_history (entity_type, entity_id, action, summary, metadata, actor_id)
  values (
    'purchase_order',
    p_po_id,
    'approved',
    'CEO approved ' || v_po.po_code || ' (' || v_po.currency || ' ' || v_po.total_ngn::text || ').',
    jsonb_build_object('total_ngn', v_po.total_ngn),
    auth.uid()
  );

  return v_po;
end;
$$;

create or replace function public.cancel_purchase_order(
  p_po_id uuid,
  p_reason text
)
returns public.purchase_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.trusted_procurement_rpc', true), '');
  v_po public.purchase_orders%rowtype;
  v_has_received boolean;
  v_has_payments boolean;
  v_reason text := trim(coalesce(p_reason, ''));
begin
  if length(v_reason) < 3 then
    raise exception 'Provide a cancellation reason (at least 3 characters).';
  end if;

  select * into v_po from public.purchase_orders where id = p_po_id for update;
  if not found then raise exception 'Purchase order not found.'; end if;

  if v_po.status = 'cancelled' then
    raise exception 'Purchase order is already cancelled.';
  end if;

  if v_po.status = 'draft' then
    if not public.has_procurement_perm() then
      raise exception 'Permission denied.';
    end if;
  else
    if public.current_user_role() <> 'CEO'::public.app_role then
      raise exception 'Only the CEO can cancel a submitted or approved purchase order.';
    end if;
  end if;

  select exists (
    select 1 from public.purchase_order_items
     where purchase_order_id = p_po_id and quantity_received > 0
  ) into v_has_received;
  if v_has_received then
    raise exception 'Cannot cancel a purchase order after goods have been received.';
  end if;

  select exists (
    select 1 from public.purchase_order_payments
     where purchase_order_id = p_po_id and status = 'active'
  ) into v_has_payments;
  if v_has_payments then
    raise exception 'Cannot cancel a purchase order with active linked payments.';
  end if;

  perform set_config('app.trusted_procurement_rpc', 'on', true);
  update public.purchase_orders
     set status = 'cancelled',
         cancelled_by = auth.uid(),
         cancelled_at = now(),
         cancel_reason = v_reason
   where id = p_po_id
   returning * into v_po;
  perform set_config('app.trusted_procurement_rpc', v_prev, true);

  insert into public.procurement_history (entity_type, entity_id, action, summary, metadata, actor_id)
  values (
    'purchase_order',
    p_po_id,
    'cancelled',
    'Cancelled ' || v_po.po_code || ': ' || v_reason,
    jsonb_build_object('reason', v_reason),
    auth.uid()
  );

  return v_po;
end;
$$;

create or replace function public.receive_purchase_order_items(
  p_po_id uuid,
  p_receipts jsonb,
  p_received_date date default null,
  p_reference_note text default null
)
returns public.purchase_orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.trusted_procurement_rpc', true), '');
  v_po public.purchase_orders%rowtype;
  v_entry jsonb;
  v_item_id uuid;
  v_qty numeric(14,3);
  v_item public.purchase_order_items%rowtype;
  v_inv public.inventory_items%rowtype;
  v_new_on_hand numeric(14,3);
  v_new_cost numeric(14,2);
  v_date date := coalesce(p_received_date, (now() at time zone 'Africa/Lagos')::date);
  v_note text := nullif(trim(coalesce(p_reference_note, '')), '');
  v_count integer := 0;
  v_all_received boolean;
begin
  if not (public.has_procurement_perm() or public.has_inventory_perm()) then
    raise exception 'Permission denied: procurement.manage or inventory.manage required.';
  end if;

  if p_receipts is null or jsonb_typeof(p_receipts) <> 'array' or jsonb_array_length(p_receipts) = 0 then
    raise exception 'Provide at least one line item receipt.';
  end if;

  select * into v_po from public.purchase_orders where id = p_po_id for update;
  if not found then raise exception 'Purchase order not found.'; end if;
  if v_po.status not in ('approved', 'partially_received') then
    raise exception 'Goods can only be received on approved or partially received purchase orders.';
  end if;

  perform set_config('app.trusted_procurement_rpc', 'on', true);

  for v_entry in select * from jsonb_array_elements(p_receipts) loop
    v_item_id := (v_entry ->> 'item_id')::uuid;
    v_qty := round((v_entry ->> 'qty_received')::numeric, 3);

    if v_item_id is null or v_qty is null or v_qty <= 0 then
      raise exception 'Each receipt entry must have a valid item_id and qty_received > 0.';
    end if;

    select * into v_item
      from public.purchase_order_items
     where id = v_item_id and purchase_order_id = p_po_id
       for update;

    if not found then
      raise exception 'PO line item not found on this purchase order.';
    end if;

    if v_item.quantity_received + v_qty > v_item.quantity_ordered + 0.0005 then
      raise exception 'Received quantity exceeds ordered quantity for "%".', v_item.description;
    end if;

    update public.purchase_order_items
       set quantity_received = least(quantity_ordered, round(quantity_received + v_qty, 3))
     where id = v_item_id;

    if v_item.inventory_item_id is not null then
      select * into v_inv
        from public.inventory_items
       where id = v_item.inventory_item_id
         for update;

      if found then
        v_new_on_hand := round(v_inv.quantity_on_hand + v_qty, 3);
        if v_inv.quantity_on_hand <= 0 then
          v_new_cost := round(v_item.unit_price_ngn, 2);
        else
          v_new_cost := round(
            ((v_inv.quantity_on_hand * v_inv.unit_cost_ngn) + (v_qty * v_item.unit_price_ngn))
            / v_new_on_hand,
            2
          );
        end if;

        update public.inventory_items
           set quantity_on_hand = v_new_on_hand,
               unit_cost_ngn = v_new_cost
         where id = v_inv.id;

        insert into public.stock_movements (
          inventory_item_id, movement_type, quantity_delta, quantity_after,
          unit_cost_ngn, project_id, purchase_order_id, purchase_order_item_id,
          reference_note, movement_date, created_by
        ) values (
          v_inv.id, 'po_receipt', v_qty, v_new_on_hand,
          round(v_item.unit_price_ngn, 2), v_po.project_id, v_po.id, v_item.id,
          coalesce(v_note, 'Received against ' || v_po.po_code), v_date, auth.uid()
        );
      end if;
    end if;

    v_count := v_count + 1;
  end loop;

  select bool_and(quantity_received + 0.0005 >= quantity_ordered)
    into v_all_received
    from public.purchase_order_items
   where purchase_order_id = p_po_id;

  update public.purchase_orders
     set status = case when coalesce(v_all_received, false) then 'received' else 'partially_received' end::public.purchase_order_status
   where id = p_po_id
   returning * into v_po;

  perform set_config('app.trusted_procurement_rpc', v_prev, true);

  insert into public.procurement_history (entity_type, entity_id, action, summary, metadata, actor_id)
  values (
    'purchase_order',
    p_po_id,
    'goods_received',
    'Recorded receipt of ' || v_count::text || ' line(s) on ' || v_po.po_code || ' (status: ' || v_po.status::text || ').',
    jsonb_build_object('received_date', v_date, 'reference_note', v_note, 'lines', v_count),
    auth.uid()
  );

  return v_po;
end;
$$;

create or replace function public.record_po_payment(
  p_po_id uuid,
  p_amount_ngn numeric,
  p_payment_method public.payment_method,
  p_payment_reference text default null,
  p_paid_date date default null,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_po public.purchase_orders%rowtype;
  v_vendor public.vendors%rowtype;
  v_tx public.financial_transactions%rowtype;
  v_amount numeric(14,2) := round(coalesce(p_amount_ngn, 0), 2);
  v_date date := coalesce(p_paid_date, (now() at time zone 'Africa/Lagos')::date);
begin
  if not (
    public.current_user_role() = 'CEO'::public.app_role
    or (
      public.current_user_role() = 'ADMIN'::public.app_role
      and public.has_permission('finance.release_money')
    )
  ) then
    raise exception 'Permission denied: CEO or finance.release_money required to record a paid PO expense.';
  end if;

  if v_amount <= 0 then
    raise exception 'Payment amount must be greater than zero.';
  end if;

  select * into v_po from public.purchase_orders where id = p_po_id for update;
  if not found then raise exception 'Purchase order not found.'; end if;
  if v_po.status not in ('approved', 'partially_received', 'received') then
    raise exception 'Payments can only be recorded for approved or received purchase orders.';
  end if;

  if v_amount > v_po.balance_due_ngn + 0.009 then
    raise exception 'Payment amount exceeds PO balance due (% %).', v_po.currency, v_po.balance_due_ngn;
  end if;

  select * into v_vendor from public.vendors where id = v_po.vendor_id;

  insert into public.financial_transactions (
    direction, status, category, title, description, amount_ngn, transaction_date,
    counterparty, payment_method, payment_reference, project_id,
    created_by, paid_by, paid_at, paid_date, payment_note
  ) values (
    'expense', 'paid', 'Procurement / Supplier',
    'PO Payment — ' || v_po.po_code,
    v_po.title,
    v_amount,
    v_date,
    coalesce(v_vendor.name, 'Supplier'),
    p_payment_method,
    nullif(trim(coalesce(p_payment_reference, '')), ''),
    v_po.project_id,
    auth.uid(),
    auth.uid(),
    now(),
    v_date,
    nullif(trim(coalesce(p_note, '')), '')
  ) returning * into v_tx;

  insert into public.purchase_order_payments (
    purchase_order_id, transaction_id, amount_ngn, status, note, linked_by
  ) values (
    p_po_id, v_tx.id, v_amount, 'active', nullif(trim(coalesce(p_note, '')), ''), auth.uid()
  );

  perform public.recalc_purchase_order_totals(p_po_id);

  insert into public.procurement_history (entity_type, entity_id, action, summary, metadata, actor_id)
  values (
    'purchase_order',
    p_po_id,
    'payment_recorded',
    'Recorded expense ' || v_tx.tx_code || ' (' || v_po.currency || ' ' || v_amount::text || ') for ' || v_po.po_code || '.',
    jsonb_build_object('transaction_id', v_tx.id, 'tx_code', v_tx.tx_code, 'amount_ngn', v_amount),
    auth.uid()
  );

  return jsonb_build_object(
    'transaction_id', v_tx.id,
    'tx_code', v_tx.tx_code,
    'amount_ngn', v_amount
  );
end;
$$;

create or replace function public.link_transaction_to_po(
  p_po_id uuid,
  p_transaction_id uuid,
  p_amount_ngn numeric,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_po public.purchase_orders%rowtype;
  v_tx public.financial_transactions%rowtype;
  v_already_allocated numeric(14,2);
  v_available numeric(14,2);
  v_amount numeric(14,2) := round(coalesce(p_amount_ngn, 0), 2);
begin
  if public.current_user_role() <> 'CEO'::public.app_role then
    raise exception 'Only the CEO can link existing Finance expense transactions to a PO.';
  end if;

  if v_amount <= 0 then
    raise exception 'Allocation amount must be greater than zero.';
  end if;

  select * into v_po from public.purchase_orders where id = p_po_id for update;
  if not found then raise exception 'Purchase order not found.'; end if;
  if v_po.status not in ('approved', 'partially_received', 'received') then
    raise exception 'Only approved or received purchase orders can be linked to payments.';
  end if;

  select * into v_tx from public.financial_transactions where id = p_transaction_id for update;
  if not found then raise exception 'Finance transaction not found.'; end if;
  if v_tx.direction <> 'expense' or v_tx.status <> 'paid' then
    raise exception 'Only settled (paid) EXPENSE transactions can be linked to a PO.';
  end if;

  select coalesce(round(sum(amount_ngn), 2), 0)
    into v_already_allocated
    from public.purchase_order_payments
   where transaction_id = p_transaction_id and status = 'active';

  v_available := greatest(0, round(v_tx.amount_ngn - v_already_allocated, 2));

  if v_amount > v_available + 0.009 then
    raise exception 'Allocation exceeds unallocated transaction balance (%).', v_available;
  end if;

  if v_amount > v_po.balance_due_ngn + 0.009 then
    raise exception 'Allocation exceeds PO balance due (%).', v_po.balance_due_ngn;
  end if;

  insert into public.purchase_order_payments (
    purchase_order_id, transaction_id, amount_ngn, status, note, linked_by
  ) values (
    p_po_id, p_transaction_id, v_amount, 'active', nullif(trim(coalesce(p_note, '')), ''), auth.uid()
  );

  perform public.recalc_purchase_order_totals(p_po_id);

  insert into public.procurement_history (entity_type, entity_id, action, summary, metadata, actor_id)
  values (
    'purchase_order',
    p_po_id,
    'payment_linked',
    'Linked existing expense ' || v_tx.tx_code || ' (' || v_po.currency || ' ' || v_amount::text || ') to ' || v_po.po_code || '.',
    jsonb_build_object('transaction_id', v_tx.id, 'tx_code', v_tx.tx_code, 'allocated_ngn', v_amount),
    auth.uid()
  );

  return jsonb_build_object(
    'transaction_id', v_tx.id,
    'tx_code', v_tx.tx_code,
    'allocated_ngn', v_amount
  );
end;
$$;

create or replace function public.create_inventory_item(
  p_sku text,
  p_name text,
  p_category public.inventory_category,
  p_unit text,
  p_opening_qty numeric default 0,
  p_reorder_level numeric default 0,
  p_unit_cost_ngn numeric default 0,
  p_storage_location text default null,
  p_description text default null
)
returns public.inventory_items
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.trusted_procurement_rpc', true), '');
  v_sku text := upper(trim(coalesce(p_sku, '')));
  v_qty numeric(14,3) := greatest(0, round(coalesce(p_opening_qty, 0), 3));
  v_reorder numeric(14,3) := greatest(0, round(coalesce(p_reorder_level, 0), 3));
  v_cost numeric(14,2) := greatest(0, round(coalesce(p_unit_cost_ngn, 0), 2));
  v_item public.inventory_items%rowtype;
begin
  if not public.has_inventory_perm() then
    raise exception 'Permission denied: inventory.manage required.';
  end if;

  if length(trim(coalesce(p_name, ''))) < 2 then
    raise exception 'Item name must be at least 2 characters.';
  end if;

  if v_sku = '' then
    v_sku := 'SKU-' || upper(substring(replace(gen_random_uuid()::text, '-', '') from 1 for 6));
  end if;

  perform set_config('app.trusted_procurement_rpc', 'on', true);

  insert into public.inventory_items (
    sku, name, category, unit, quantity_on_hand, reorder_level,
    unit_cost_ngn, storage_location, description, created_by
  ) values (
    v_sku, trim(p_name), coalesce(p_category, 'other'), coalesce(nullif(trim(p_unit), ''), 'pcs'),
    v_qty, v_reorder, v_cost,
    nullif(trim(coalesce(p_storage_location, '')), ''),
    nullif(trim(coalesce(p_description, '')), ''),
    auth.uid()
  ) returning * into v_item;

  if v_qty > 0 then
    insert into public.stock_movements (
      inventory_item_id, movement_type, quantity_delta, quantity_after,
      unit_cost_ngn, reference_note, movement_date, created_by
    ) values (
      v_item.id, 'opening_balance', v_qty, v_qty,
      v_cost, 'Initial opening stock balance',
      (now() at time zone 'Africa/Lagos')::date, auth.uid()
    );
  end if;

  perform set_config('app.trusted_procurement_rpc', v_prev, true);

  insert into public.procurement_history (entity_type, entity_id, action, summary, metadata, actor_id)
  values (
    'inventory_item',
    v_item.id,
    'created',
    'Created inventory SKU ' || v_item.sku || ' — ' || v_item.name || '.',
    jsonb_build_object('opening_qty', v_qty, 'unit_cost_ngn', v_cost),
    auth.uid()
  );

  return v_item;
end;
$$;

create or replace function public.record_stock_movement(
  p_inventory_item_id uuid,
  p_movement_type public.stock_movement_type,
  p_quantity numeric,
  p_project_id uuid default null,
  p_unit_cost_ngn numeric default null,
  p_recipient_name text default null,
  p_reference_note text default null,
  p_movement_date date default null
)
returns public.stock_movements
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.trusted_procurement_rpc', true), '');
  v_item public.inventory_items%rowtype;
  v_qty numeric(14,3) := round(coalesce(p_quantity, 0), 3);
  v_delta numeric(14,3);
  v_after numeric(14,3);
  v_move_cost numeric(14,2);
  v_new_avg_cost numeric(14,2);
  v_date date := coalesce(p_movement_date, (now() at time zone 'Africa/Lagos')::date);
  v_move public.stock_movements%rowtype;
begin
  if not public.has_inventory_perm() then
    raise exception 'Permission denied: inventory.manage required.';
  end if;

  if p_movement_type in ('opening_balance', 'po_receipt') then
    raise exception 'Use create_inventory_item for opening balances and receive_purchase_order_items for PO receipts.';
  end if;

  if v_qty <= 0 then
    raise exception 'Quantity must be greater than zero.';
  end if;

  if p_movement_type = 'project_issue' and p_project_id is null then
    raise exception 'Select a project when issuing stock to site.';
  end if;

  select * into v_item from public.inventory_items where id = p_inventory_item_id for update;
  if not found then raise exception 'Inventory item not found.'; end if;

  if p_movement_type in ('project_issue', 'adjustment_out') then
    if v_item.quantity_on_hand + 0.0005 < v_qty then
      raise exception 'Insufficient stock for "%" (on hand: % %, requested: % %).',
        v_item.name, v_item.quantity_on_hand, v_item.unit, v_qty, v_item.unit;
    end if;
    v_delta := -v_qty;
    v_after := greatest(0, round(v_item.quantity_on_hand - v_qty, 3));
    v_move_cost := v_item.unit_cost_ngn;
    v_new_avg_cost := v_item.unit_cost_ngn;
  else
    v_delta := v_qty;
    v_after := round(v_item.quantity_on_hand + v_qty, 3);
    if p_movement_type = 'adjustment_in' and p_unit_cost_ngn is not null and p_unit_cost_ngn > 0 then
      v_move_cost := round(p_unit_cost_ngn, 2);
      if v_item.quantity_on_hand <= 0 then
        v_new_avg_cost := v_move_cost;
      else
        v_new_avg_cost := round(
          ((v_item.quantity_on_hand * v_item.unit_cost_ngn) + (v_qty * v_move_cost)) / v_after,
          2
        );
      end if;
    else
      v_move_cost := v_item.unit_cost_ngn;
      v_new_avg_cost := v_item.unit_cost_ngn;
    end if;
  end if;

  perform set_config('app.trusted_procurement_rpc', 'on', true);

  update public.inventory_items
     set quantity_on_hand = v_after,
         unit_cost_ngn = v_new_avg_cost
   where id = p_inventory_item_id;

  insert into public.stock_movements (
    inventory_item_id, movement_type, quantity_delta, quantity_after,
    unit_cost_ngn, project_id, recipient_name, reference_note, movement_date, created_by
  ) values (
    p_inventory_item_id, p_movement_type, v_delta, v_after,
    v_move_cost, p_project_id,
    nullif(trim(coalesce(p_recipient_name, '')), ''),
    nullif(trim(coalesce(p_reference_note, '')), ''),
    v_date, auth.uid()
  ) returning * into v_move;

  perform set_config('app.trusted_procurement_rpc', v_prev, true);

  insert into public.procurement_history (entity_type, entity_id, action, summary, metadata, actor_id)
  values (
    'stock_movement',
    v_move.id,
    p_movement_type::text,
    v_move.movement_code || ': ' || v_delta::text || ' ' || v_item.unit || ' on ' || v_item.sku || '.',
    jsonb_build_object('inventory_item_id', v_item.id, 'project_id', p_project_id, 'after', v_after),
    auth.uid()
  );

  return v_move;
end;
$$;

-- 7. Enable RLS & Policies
alter table public.vendors enable row level security;
alter table public.inventory_items enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.purchase_order_items enable row level security;
alter table public.purchase_order_payments enable row level security;
alter table public.stock_movements enable row level security;
alter table public.procurement_history enable row level security;

-- vendors
drop policy if exists vendors_select on public.vendors;
create policy vendors_select on public.vendors for select to authenticated
  using (public.can_view_supply_chain());
drop policy if exists vendors_insert on public.vendors;
create policy vendors_insert on public.vendors for insert to authenticated
  with check (public.has_procurement_perm());
drop policy if exists vendors_update on public.vendors;
create policy vendors_update on public.vendors for update to authenticated
  using (public.has_procurement_perm()) with check (public.has_procurement_perm());

-- inventory_items
drop policy if exists inventory_items_select on public.inventory_items;
create policy inventory_items_select on public.inventory_items for select to authenticated
  using (public.can_view_supply_chain());
drop policy if exists inventory_items_insert on public.inventory_items;
create policy inventory_items_insert on public.inventory_items for insert to authenticated
  with check (public.has_inventory_perm());
drop policy if exists inventory_items_update on public.inventory_items;
create policy inventory_items_update on public.inventory_items for update to authenticated
  using (public.has_inventory_perm()) with check (public.has_inventory_perm());

-- purchase_orders
drop policy if exists purchase_orders_select on public.purchase_orders;
create policy purchase_orders_select on public.purchase_orders for select to authenticated
  using (public.can_view_supply_chain());
drop policy if exists purchase_orders_insert on public.purchase_orders;
create policy purchase_orders_insert on public.purchase_orders for insert to authenticated
  with check (public.has_procurement_perm() and status = 'draft');
drop policy if exists purchase_orders_update on public.purchase_orders;
create policy purchase_orders_update on public.purchase_orders for update to authenticated
  using (public.has_procurement_perm() and status = 'draft')
  with check (public.has_procurement_perm() and status = 'draft');
drop policy if exists purchase_orders_delete on public.purchase_orders;
create policy purchase_orders_delete on public.purchase_orders for delete to authenticated
  using (public.has_procurement_perm() and status = 'draft');

-- purchase_order_items
drop policy if exists po_items_select on public.purchase_order_items;
create policy po_items_select on public.purchase_order_items for select to authenticated
  using (public.can_view_supply_chain());
drop policy if exists po_items_insert on public.purchase_order_items;
create policy po_items_insert on public.purchase_order_items for insert to authenticated
  with check (public.has_procurement_perm());
drop policy if exists po_items_update on public.purchase_order_items;
create policy po_items_update on public.purchase_order_items for update to authenticated
  using (public.has_procurement_perm()) with check (public.has_procurement_perm());
drop policy if exists po_items_delete on public.purchase_order_items;
create policy po_items_delete on public.purchase_order_items for delete to authenticated
  using (public.has_procurement_perm());

-- purchase_order_payments (read-only direct; RPC-only writes)
drop policy if exists po_payments_select on public.purchase_order_payments;
create policy po_payments_select on public.purchase_order_payments for select to authenticated
  using (public.can_view_supply_chain());

-- stock_movements (append-only; RPC-only writes)
drop policy if exists stock_movements_select on public.stock_movements;
create policy stock_movements_select on public.stock_movements for select to authenticated
  using (public.can_view_supply_chain());

-- procurement_history (append-only)
drop policy if exists procurement_history_select on public.procurement_history;
create policy procurement_history_select on public.procurement_history for select to authenticated
  using (public.can_view_supply_chain());
drop policy if exists procurement_history_insert on public.procurement_history;
create policy procurement_history_insert on public.procurement_history for insert to authenticated
  with check (public.can_view_supply_chain() and actor_id = auth.uid());

-- 8. Explicit Least-Privilege Grants (Lesson from Phase 12b)
revoke all on table public.vendors from public, anon;
revoke all on table public.inventory_items from public, anon;
revoke all on table public.purchase_orders from public, anon;
revoke all on table public.purchase_order_items from public, anon;
revoke all on table public.purchase_order_payments from public, anon;
revoke all on table public.stock_movements from public, anon;
revoke all on table public.procurement_history from public, anon;

grant select, insert, update on table public.vendors to authenticated;
grant select, insert, update on table public.inventory_items to authenticated;
grant select, insert, update, delete on table public.purchase_orders to authenticated;
grant select, insert, update, delete on table public.purchase_order_items to authenticated;
grant select on table public.purchase_order_payments to authenticated;
grant select on table public.stock_movements to authenticated;
grant select, insert on table public.procurement_history to authenticated;

revoke all on function public.has_procurement_perm() from public;
revoke all on function public.has_inventory_perm() from public;
revoke all on function public.can_view_supply_chain() from public;
revoke all on function public.is_trusted_procurement_rpc() from public;
revoke all on function public.recalc_purchase_order_totals(uuid) from public;
revoke all on function public.submit_purchase_order(uuid) from public;
revoke all on function public.return_purchase_order_to_draft(uuid, text) from public;
revoke all on function public.approve_purchase_order(uuid) from public;
revoke all on function public.cancel_purchase_order(uuid, text) from public;
revoke all on function public.receive_purchase_order_items(uuid, jsonb, date, text) from public;
revoke all on function public.record_po_payment(uuid, numeric, public.payment_method, text, date, text) from public;
revoke all on function public.link_transaction_to_po(uuid, uuid, numeric, text) from public;
revoke all on function public.create_inventory_item(text, text, public.inventory_category, text, numeric, numeric, numeric, text, text) from public;
revoke all on function public.record_stock_movement(uuid, public.stock_movement_type, numeric, uuid, numeric, text, text, date) from public;

grant execute on function public.has_procurement_perm() to authenticated;
grant execute on function public.has_inventory_perm() to authenticated;
grant execute on function public.can_view_supply_chain() to authenticated;
grant execute on function public.is_trusted_procurement_rpc() to authenticated;
grant execute on function public.submit_purchase_order(uuid) to authenticated;
grant execute on function public.return_purchase_order_to_draft(uuid, text) to authenticated;
grant execute on function public.approve_purchase_order(uuid) to authenticated;
grant execute on function public.cancel_purchase_order(uuid, text) to authenticated;
grant execute on function public.receive_purchase_order_items(uuid, jsonb, date, text) to authenticated;
grant execute on function public.record_po_payment(uuid, numeric, public.payment_method, text, date, text) to authenticated;
grant execute on function public.link_transaction_to_po(uuid, uuid, numeric, text) to authenticated;
grant execute on function public.create_inventory_item(text, text, public.inventory_category, text, numeric, numeric, numeric, text, text) to authenticated;
grant execute on function public.record_stock_movement(uuid, public.stock_movement_type, numeric, uuid, numeric, text, text, date) to authenticated;

notify pgrst, 'reload schema';