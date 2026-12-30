-- Phase 12: Company Billing Settings, Quotations, Invoices, Payment Allocations & Receipts
-- Security rules:
--   1. ADMIN has NO access unless CEO toggles documents.* permission keys in user_permissions.
--   2. Company billing/bank defaults live in public.company_billing_settings (CEO-only edit).
--   3. Each quotation/invoice snapshots header/bank details (editable per doc while draft, locked once issued).
--   4. ONLY the CEO can issue or void invoices (enforced by trigger + SECURITY DEFINER RPC).
--   5. Existing Phase 11 financial_transactions rows are NEVER modified to link payments;
--      public.invoice_payments links invoices to real settled income rows cleanly (no double-counting).
--   6. Payment receipts can ONLY be issued from a real settled (direction='income', status='paid') transaction.
--   7. All default dates & document codes use Nigeria Time (Africa/Lagos, WAT / UTC+1).

-- 1. Enums
do $$
begin
  if not exists (
    select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
    where t.typname = 'quotation_status' and n.nspname = 'public'
  ) then
    create type public.quotation_status as enum (
      'draft',
      'sent',
      'accepted',
      'declined',
      'expired',
      'converted',
      'cancelled'
    );
  end if;

  if not exists (
    select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
    where t.typname = 'invoice_status' and n.nspname = 'public'
  ) then
    create type public.invoice_status as enum (
      'draft',
      'issued',
      'partially_paid',
      'paid',
      'voided'
    );
  end if;

  if not exists (
    select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
    where t.typname = 'receipt_status' and n.nspname = 'public'
  ) then
    create type public.receipt_status as enum ('issued', 'voided');
  end if;
end $$;

-- 2. Helpers
create or replace function public.set_billing_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.has_doc_perm(p_key text)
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
      and public.has_permission(p_key)
    );
$$;

revoke all on function public.has_doc_perm(text) from public;
grant execute on function public.has_doc_perm(text) to authenticated;

create or replace function public.can_view_billing_module()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.has_doc_perm('documents.generate_invoices')
    or public.has_doc_perm('documents.generate_receipts')
    or public.has_doc_perm('documents.generate_quotations');
$$;

revoke all on function public.can_view_billing_module() from public;
grant execute on function public.can_view_billing_module() to authenticated;

create or replace function public.is_trusted_billing_rpc()
returns boolean
language sql
stable
as $$
  select
    coalesce(current_setting('app.billing_rpc', true), '0') = '1'
    and current_user not in ('authenticated', 'anon');
$$;

-- 3. Singleton company_billing_settings (CEO-only edit)
create table if not exists public.company_billing_settings (
  id smallint primary key default 1 check (id = 1),
  company_name text not null default 'Eight & Eight',
  tagline text default '',
  rc_number text default '',
  tax_id text default '',
  address text default '',
  phone text default '',
  email text default '',
  website text default '',
  bank_name text default '',
  account_name text default '',
  account_number text default '',
  sort_code text default '',
  default_currency text not null default 'NGN' check (char_length(trim(default_currency)) between 3 and 8),
  default_vat_rate numeric(5, 2) not null default 0.00 check (default_vat_rate >= 0 and default_vat_rate <= 50),
  default_payment_terms text default 'Payment due as agreed. Please quote invoice number on transfer narration.',
  default_footer_note text default 'Thank you for your business.',
  default_signatory_name text default '',
  default_signatory_title text default 'Chief Executive Officer',
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.company_billing_settings (id)
values (1)
on conflict (id) do nothing;

drop trigger if exists trg_billing_settings_updated_at on public.company_billing_settings;
create trigger trg_billing_settings_updated_at
  before update on public.company_billing_settings
  for each row execute function public.set_billing_updated_at();

-- 4. Quotations & items
create table if not exists public.quotations (
  id uuid primary key default gen_random_uuid(),
  quote_code text not null unique default (
    'QUO-' || to_char(now() at time zone 'Africa/Lagos', 'YYYYMMDD') || '-' ||
    upper(substring(replace(gen_random_uuid()::text, '-', '') from 1 for 6))
  ),
  status public.quotation_status not null default 'draft',
  title text not null check (char_length(trim(title)) between 3 and 160),
  client_name text not null check (char_length(trim(client_name)) between 2 and 160),
  client_company text,
  client_email text,
  client_phone text,
  client_address text,
  project_id uuid references public.projects (id) on delete set null,
  quotation_request_id uuid references public.quotation_requests (id) on delete set null,
  issue_date date not null default ((now() at time zone 'Africa/Lagos')::date),
  valid_until date,
  currency text not null default 'NGN',
  -- Editable per-document seller/bank snapshot
  seller_name text not null default 'Eight & Eight',
  seller_tagline text,
  seller_rc_number text,
  seller_tax_id text,
  seller_address text,
  seller_phone text,
  seller_email text,
  seller_website text,
  bank_name text,
  bank_account_name text,
  bank_account_number text,
  bank_sort_code text,
  signatory_name text,
  signatory_title text,
  -- Totals (auto-calculated from quotation_items)
  subtotal_ngn numeric(16, 2) not null default 0.00 check (subtotal_ngn >= 0),
  discount_ngn numeric(16, 2) not null default 0.00 check (discount_ngn >= 0),
  vat_rate numeric(5, 2) not null default 0.00 check (vat_rate >= 0 and vat_rate <= 50),
  vat_ngn numeric(16, 2) not null default 0.00 check (vat_ngn >= 0),
  total_ngn numeric(16, 2) not null default 0.00 check (total_ngn >= 0),
  terms_and_conditions text,
  notes text,
  converted_invoice_id uuid,
  created_by uuid not null references public.profiles (id) on delete restrict,
  sent_by uuid references public.profiles (id) on delete set null,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_quotations_status_date on public.quotations (status, issue_date desc);
create index if not exists idx_quotations_project_id on public.quotations (project_id);

drop trigger if exists trg_quotations_updated_at on public.quotations;
create trigger trg_quotations_updated_at
  before update on public.quotations
  for each row execute function public.set_billing_updated_at();

create table if not exists public.quotation_items (
  id uuid primary key default gen_random_uuid(),
  quotation_id uuid not null references public.quotations (id) on delete cascade,
  sort_order integer not null default 0,
  description text not null check (char_length(trim(description)) between 2 and 300),
  unit text not null default 'Item' check (char_length(trim(unit)) between 1 and 40),
  quantity numeric(14, 3) not null check (quantity > 0),
  unit_price_ngn numeric(16, 2) not null check (unit_price_ngn >= 0),
  line_total_ngn numeric(16, 2) not null default 0.00 check (line_total_ngn >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_quotation_items_parent on public.quotation_items (quotation_id, sort_order);

-- 5. Invoices & items
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_code text not null unique default (
    'INV-' || to_char(now() at time zone 'Africa/Lagos', 'YYYYMMDD') || '-' ||
    upper(substring(replace(gen_random_uuid()::text, '-', '') from 1 for 6))
  ),
  status public.invoice_status not null default 'draft',
  title text not null check (char_length(trim(title)) between 3 and 160),
  client_name text not null check (char_length(trim(client_name)) between 2 and 160),
  client_company text,
  client_email text,
  client_phone text,
  client_address text,
  project_id uuid references public.projects (id) on delete set null,
  quotation_id uuid references public.quotations (id) on delete set null,
  issue_date date not null default ((now() at time zone 'Africa/Lagos')::date),
  due_date date,
  currency text not null default 'NGN',
  -- Editable per-invoice seller/bank snapshot (locked once issued by CEO)
  seller_name text not null default 'Eight & Eight',
  seller_tagline text,
  seller_rc_number text,
  seller_tax_id text,
  seller_address text,
  seller_phone text,
  seller_email text,
  seller_website text,
  bank_name text,
  bank_account_name text,
  bank_account_number text,
  bank_sort_code text,
  signatory_name text,
  signatory_title text,
  -- Totals (auto-calculated from invoice_items & invoice_payments)
  subtotal_ngn numeric(16, 2) not null default 0.00 check (subtotal_ngn >= 0),
  discount_ngn numeric(16, 2) not null default 0.00 check (discount_ngn >= 0),
  vat_rate numeric(5, 2) not null default 0.00 check (vat_rate >= 0 and vat_rate <= 50),
  vat_ngn numeric(16, 2) not null default 0.00 check (vat_ngn >= 0),
  total_ngn numeric(16, 2) not null default 0.00 check (total_ngn >= 0),
  amount_paid_ngn numeric(16, 2) not null default 0.00 check (amount_paid_ngn >= 0),
  balance_due_ngn numeric(16, 2) not null default 0.00 check (balance_due_ngn >= 0),
  payment_terms text,
  notes text,
  created_by uuid not null references public.profiles (id) on delete restrict,
  issued_by uuid references public.profiles (id) on delete set null,
  issued_at timestamptz,
  paid_at timestamptz,
  voided_by uuid references public.profiles (id) on delete set null,
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_invoices_status_date on public.invoices (status, issue_date desc);
create index if not exists idx_invoices_project_id on public.invoices (project_id);

drop trigger if exists trg_invoices_updated_at on public.invoices;
create trigger trg_invoices_updated_at
  before update on public.invoices
  for each row execute function public.set_billing_updated_at();

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'fk_quotations_converted_invoice'
  ) then
    alter table public.quotations
      add constraint fk_quotations_converted_invoice
      foreign key (converted_invoice_id) references public.invoices (id) on delete set null;
  end if;
end $$;

create table if not exists public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  sort_order integer not null default 0,
  description text not null check (char_length(trim(description)) between 2 and 300),
  unit text not null default 'Item' check (char_length(trim(unit)) between 1 and 40),
  quantity numeric(14, 3) not null check (quantity > 0),
  unit_price_ngn numeric(16, 2) not null check (unit_price_ngn >= 0),
  line_total_ngn numeric(16, 2) not null default 0.00 check (line_total_ngn >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_invoice_items_parent on public.invoice_items (invoice_id, sort_order);

-- 6. Invoice payment allocations (links invoices <-> settled income financial_transactions)
create table if not exists public.invoice_payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete restrict,
  transaction_id uuid not null references public.financial_transactions (id) on delete restrict,
  amount_ngn numeric(16, 2) not null check (amount_ngn > 0),
  status text not null default 'active' check (status in ('active', 'voided')),
  note text,
  linked_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now()
);

create unique index if not exists idx_invoice_payments_active_pair
  on public.invoice_payments (invoice_id, transaction_id)
  where status = 'active';

create index if not exists idx_invoice_payments_tx on public.invoice_payments (transaction_id);

-- 7. Payment receipts (strictly tied to a real settled income transaction)
create table if not exists public.payment_receipts (
  id uuid primary key default gen_random_uuid(),
  receipt_code text not null unique default (
    'RCP-' || to_char(now() at time zone 'Africa/Lagos', 'YYYYMMDD') || '-' ||
    upper(substring(replace(gen_random_uuid()::text, '-', '') from 1 for 6))
  ),
  status public.receipt_status not null default 'issued',
  transaction_id uuid not null references public.financial_transactions (id) on delete restrict,
  invoice_id uuid references public.invoices (id) on delete set null,
  project_id uuid references public.projects (id) on delete set null,
  payer_name text not null check (char_length(trim(payer_name)) between 2 and 160),
  received_for text not null check (char_length(trim(received_for)) between 3 and 240),
  amount_ngn numeric(16, 2) not null check (amount_ngn > 0),
  payment_method public.payment_method not null,
  payment_reference text,
  payment_date date not null,
  currency text not null default 'NGN',
  -- Seller snapshot
  seller_name text not null default 'Eight & Eight',
  seller_tagline text,
  seller_rc_number text,
  seller_tax_id text,
  seller_address text,
  seller_phone text,
  seller_email text,
  seller_website text,
  signatory_name text,
  signatory_title text,
  notes text,
  issued_by uuid not null references public.profiles (id) on delete restrict,
  issued_at timestamptz not null default now(),
  voided_by uuid references public.profiles (id) on delete set null,
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now()
);

create unique index if not exists idx_receipts_active_tx
  on public.payment_receipts (transaction_id)
  where status = 'issued';

create index if not exists idx_receipts_invoice on public.payment_receipts (invoice_id);
create index if not exists idx_receipts_project on public.payment_receipts (project_id);

-- 8. Billing audit history
create table if not exists public.billing_history (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('settings', 'quotation', 'invoice', 'receipt')),
  entity_id uuid not null,
  actor_id uuid references public.profiles (id) on delete set null,
  actor_role public.app_role,
  action text not null check (char_length(trim(action)) between 2 and 80),
  from_status text,
  to_status text,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_billing_history_entity
  on public.billing_history (entity_type, entity_id, created_at desc);

-- 9. Totals recalculation helpers
create or replace function public.recalc_quotation_totals(p_quotation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.billing_rpc', true), '0');
  v_sub numeric(16, 2);
  v_disc numeric(16, 2);
  v_rate numeric(5, 2);
  v_taxable numeric(16, 2);
  v_vat numeric(16, 2);
begin
  perform set_config('app.billing_rpc', '1', true);

  select coalesce(sum(line_total_ngn), 0)
    into v_sub
  from public.quotation_items
  where quotation_id = p_quotation_id;

  select discount_ngn, vat_rate
    into v_disc, v_rate
  from public.quotations
  where id = p_quotation_id;

  if not found then
    perform set_config('app.billing_rpc', v_prev, true);
    return;
  end if;

  v_taxable := greatest(0, v_sub - coalesce(v_disc, 0));
  v_vat := round(v_taxable * (coalesce(v_rate, 0) / 100.0), 2);

  update public.quotations
  set subtotal_ngn = round(v_sub, 2),
      vat_ngn = v_vat,
      total_ngn = round(v_taxable + v_vat, 2)
  where id = p_quotation_id;

  perform set_config('app.billing_rpc', v_prev, true);
exception when others then
  perform set_config('app.billing_rpc', v_prev, true);
  raise;
end;
$$;

revoke all on function public.recalc_quotation_totals(uuid) from public;

create or replace function public.recalc_invoice_totals(p_invoice_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.billing_rpc', true), '0');
  v_sub numeric(16, 2);
  v_disc numeric(16, 2);
  v_rate numeric(5, 2);
  v_paid numeric(16, 2);
  v_taxable numeric(16, 2);
  v_vat numeric(16, 2);
  v_total numeric(16, 2);
begin
  perform set_config('app.billing_rpc', '1', true);

  select coalesce(sum(line_total_ngn), 0)
    into v_sub
  from public.invoice_items
  where invoice_id = p_invoice_id;

  select discount_ngn, vat_rate, amount_paid_ngn
    into v_disc, v_rate, v_paid
  from public.invoices
  where id = p_invoice_id;

  if not found then
    perform set_config('app.billing_rpc', v_prev, true);
    return;
  end if;

  v_taxable := greatest(0, v_sub - coalesce(v_disc, 0));
  v_vat := round(v_taxable * (coalesce(v_rate, 0) / 100.0), 2);
  v_total := round(v_taxable + v_vat, 2);

  update public.invoices
  set subtotal_ngn = round(v_sub, 2),
      vat_ngn = v_vat,
      total_ngn = v_total,
      balance_due_ngn = greatest(0, v_total - coalesce(v_paid, 0))
  where id = p_invoice_id;

  perform set_config('app.billing_rpc', v_prev, true);
exception when others then
  perform set_config('app.billing_rpc', v_prev, true);
  raise;
end;
$$;

revoke all on function public.recalc_invoice_totals(uuid) from public;

create or replace function public.recalc_invoice_payments(p_invoice_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.billing_rpc', true), '0');
  v_paid numeric(16, 2);
  v_inv record;
  v_next_status public.invoice_status;
begin
  perform set_config('app.billing_rpc', '1', true);

  select id, status, total_ngn, paid_at
    into v_inv
  from public.invoices
  where id = p_invoice_id;

  if not found then
    perform set_config('app.billing_rpc', v_prev, true);
    return;
  end if;

  select coalesce(sum(ip.amount_ngn), 0)
    into v_paid
  from public.invoice_payments ip
  join public.financial_transactions ft on ft.id = ip.transaction_id
  where ip.invoice_id = p_invoice_id
    and ip.status = 'active'
    and ft.direction = 'income'
    and ft.status = 'paid';

  v_paid := round(v_paid, 2);
  v_next_status := v_inv.status;

  if v_inv.status in ('issued', 'partially_paid', 'paid') then
    if v_paid <= 0 then
      v_next_status := 'issued';
    elsif v_paid >= v_inv.total_ngn and v_inv.total_ngn > 0 then
      v_next_status := 'paid';
    else
      v_next_status := 'partially_paid';
    end if;
  end if;

  update public.invoices
  set amount_paid_ngn = v_paid,
      balance_due_ngn = greatest(0, v_inv.total_ngn - v_paid),
      status = v_next_status,
      paid_at = case when v_next_status = 'paid' then coalesce(v_inv.paid_at, now()) else null end
  where id = p_invoice_id;

  perform set_config('app.billing_rpc', v_prev, true);
exception when others then
  perform set_config('app.billing_rpc', v_prev, true);
  raise;
end;
$$;

revoke all on function public.recalc_invoice_payments(uuid) from public;

-- 10. Guard & line-item triggers
create or replace function public.guard_quotation_write()
returns trigger
language plpgsql
as $$
declare
  v_role public.app_role := public.current_user_role();
  v_is_rpc boolean := public.is_trusted_billing_rpc();
begin
  if tg_op = 'INSERT' then
    if not v_is_rpc then
      if new.status <> 'draft' then
        raise exception 'New quotations must start as Draft.';
      end if;
      if v_role <> 'CEO' then
        new.created_by := auth.uid();
      end if;
      new.subtotal_ngn := 0;
      new.vat_ngn := 0;
      new.total_ngn := 0;
      new.converted_invoice_id := null;
    end if;
    return new;
  end if;

  -- UPDATE
  if v_is_rpc then
    return new;
  end if;

  if old.status = 'converted' then
    raise exception 'Converted quotations are locked and cannot be edited.';
  end if;

  if old.status <> 'draft' then
    -- Only allow status progression (sent -> accepted/declined/expired/cancelled)
    if new.client_name is distinct from old.client_name
       or new.title is distinct from old.title
       or new.discount_ngn is distinct from old.discount_ngn
       or new.vat_rate is distinct from old.vat_rate
       or new.seller_name is distinct from old.seller_name
       or new.bank_account_number is distinct from old.bank_account_number
       or new.quote_code is distinct from old.quote_code then
      raise exception 'Issued quotations are locked. Cancel and create a new draft instead.';
    end if;
  end if;

  if new.quote_code is distinct from old.quote_code then
    raise exception 'Quotation code cannot be changed.';
  end if;

  -- Keep server-managed total fields immutable from direct client updates
  new.subtotal_ngn := old.subtotal_ngn;
  new.vat_ngn := old.vat_ngn;
  new.total_ngn := old.total_ngn;
  new.converted_invoice_id := old.converted_invoice_id;
  new.created_by := old.created_by;

  if new.status = 'sent' and old.status = 'draft' then
    new.sent_by := auth.uid();
    new.sent_at := now();
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_quotation on public.quotations;
create trigger trg_guard_quotation
  before insert or update on public.quotations
  for each row execute function public.guard_quotation_write();

create or replace function public.handle_quotation_item_change()
returns trigger
language plpgsql
as $$
declare
  v_parent_status public.quotation_status;
  v_is_rpc boolean := public.is_trusted_billing_rpc();
begin
  if tg_op in ('INSERT', 'UPDATE') then
    select status into v_parent_status from public.quotations where id = new.quotation_id;
    if not v_is_rpc and v_parent_status is distinct from 'draft' then
      raise exception 'Line items can only be modified while the quotation is a Draft.';
    end if;
    new.line_total_ngn := round(new.quantity * new.unit_price_ngn, 2);
    return new;
  else
    select status into v_parent_status from public.quotations where id = old.quotation_id;
    if not v_is_rpc and v_parent_status is distinct from 'draft' then
      raise exception 'Line items can only be removed while the quotation is a Draft.';
    end if;
    return old;
  end if;
end;
$$;

drop trigger if exists trg_quotation_item_guard on public.quotation_items;
create trigger trg_quotation_item_guard
  before insert or update or delete on public.quotation_items
  for each row execute function public.handle_quotation_item_change();

create or replace function public.after_quotation_item_change()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    perform public.recalc_quotation_totals(old.quotation_id);
  else
    perform public.recalc_quotation_totals(new.quotation_id);
    if tg_op = 'UPDATE' and old.quotation_id is distinct from new.quotation_id then
      perform public.recalc_quotation_totals(old.quotation_id);
    end if;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_quotation_item_recalc on public.quotation_items;
create trigger trg_quotation_item_recalc
  after insert or update or delete on public.quotation_items
  for each row execute function public.after_quotation_item_change();

create or replace function public.guard_invoice_write()
returns trigger
language plpgsql
as $$
declare
  v_role public.app_role := public.current_user_role();
  v_is_rpc boolean := public.is_trusted_billing_rpc();
begin
  if tg_op = 'INSERT' then
    if not v_is_rpc then
      if new.status <> 'draft' then
        raise exception 'Only the CEO can issue invoices. New invoices must start as Draft.';
      end if;
      if v_role <> 'CEO' then
        new.created_by := auth.uid();
      end if;
      new.subtotal_ngn := 0;
      new.vat_ngn := 0;
      new.total_ngn := 0;
      new.amount_paid_ngn := 0;
      new.balance_due_ngn := 0;
      new.issued_by := null;
      new.issued_at := null;
      new.paid_at := null;
      new.voided_by := null;
      new.voided_at := null;
    end if;
    return new;
  end if;

  -- UPDATE
  if v_is_rpc then
    return new;
  end if;

  if old.status <> 'draft' then
    raise exception 'Issued or settled invoices are locked. Use the CEO Void action if correction is required.';
  end if;

  if new.status <> 'draft' then
    if v_role <> 'CEO' then
      raise exception 'Only the CEO can issue invoices.';
    end if;
    raise exception 'Use issue_invoice() to formally issue this invoice.';
  end if;

  if new.invoice_code is distinct from old.invoice_code then
    raise exception 'Invoice code cannot be changed.';
  end if;

  -- Prevent client tampering with computed/audit columns
  new.subtotal_ngn := old.subtotal_ngn;
  new.vat_ngn := old.vat_ngn;
  new.total_ngn := old.total_ngn;
  new.amount_paid_ngn := old.amount_paid_ngn;
  new.balance_due_ngn := old.balance_due_ngn;
  new.created_by := old.created_by;
  new.issued_by := old.issued_by;
  new.issued_at := old.issued_at;
  new.paid_at := old.paid_at;
  new.voided_by := old.voided_by;
  new.voided_at := old.voided_at;

  return new;
end;
$$;

drop trigger if exists trg_guard_invoice on public.invoices;
create trigger trg_guard_invoice
  before insert or update on public.invoices
  for each row execute function public.guard_invoice_write();

create or replace function public.handle_invoice_item_change()
returns trigger
language plpgsql
as $$
declare
  v_parent_status public.invoice_status;
  v_is_rpc boolean := public.is_trusted_billing_rpc();
begin
  if tg_op in ('INSERT', 'UPDATE') then
    select status into v_parent_status from public.invoices where id = new.invoice_id;
    if not v_is_rpc and v_parent_status is distinct from 'draft' then
      raise exception 'Line items can only be modified while the invoice is a Draft.';
    end if;
    new.line_total_ngn := round(new.quantity * new.unit_price_ngn, 2);
    return new;
  else
    select status into v_parent_status from public.invoices where id = old.invoice_id;
    if not v_is_rpc and v_parent_status is distinct from 'draft' then
      raise exception 'Line items can only be removed while the invoice is a Draft.';
    end if;
    return old;
  end if;
end;
$$;

drop trigger if exists trg_invoice_item_guard on public.invoice_items;
create trigger trg_invoice_item_guard
  before insert or update or delete on public.invoice_items
  for each row execute function public.handle_invoice_item_change();

create or replace function public.after_invoice_item_change()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    perform public.recalc_invoice_totals(old.invoice_id);
  else
    perform public.recalc_invoice_totals(new.invoice_id);
    if tg_op = 'UPDATE' and old.invoice_id is distinct from new.invoice_id then
      perform public.recalc_invoice_totals(old.invoice_id);
    end if;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_invoice_item_recalc on public.invoice_items;
create trigger trg_invoice_item_recalc
  after insert or update or delete on public.invoice_items
  for each row execute function public.after_invoice_item_change();

-- Keep invoices & receipts synchronized when a Phase 11 transaction is voided
create or replace function public.sync_tx_void_to_billing()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.billing_rpc', true), '0');
  v_inv_id uuid;
begin
  if old.status is distinct from 'voided' and new.status = 'voided' then
    perform set_config('app.billing_rpc', '1', true);

    for v_inv_id in
      select distinct invoice_id
      from public.invoice_payments
      where transaction_id = new.id and status = 'active'
    loop
      update public.invoice_payments
      set status = 'voided'
      where transaction_id = new.id and invoice_id = v_inv_id and status = 'active';

      perform public.recalc_invoice_payments(v_inv_id);
    end loop;

    update public.payment_receipts
    set status = 'voided',
        voided_by = coalesce(new.voided_by, auth.uid()),
        voided_at = now(),
        void_reason = 'Linked transaction voided: ' || coalesce(new.void_reason, 'Voided in Finance')
    where transaction_id = new.id and status = 'issued';

    perform set_config('app.billing_rpc', v_prev, true);
  end if;
  return null;
exception when others then
  perform set_config('app.billing_rpc', v_prev, true);
  raise;
end;
$$;

drop trigger if exists trg_sync_tx_void_to_billing on public.financial_transactions;
create trigger trg_sync_tx_void_to_billing
  after update of status on public.financial_transactions
  for each row execute function public.sync_tx_void_to_billing();

-- 11. Row Level Security
alter table public.company_billing_settings enable row level security;
alter table public.quotations enable row level security;
alter table public.quotation_items enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.invoice_payments enable row level security;
alter table public.payment_receipts enable row level security;
alter table public.billing_history enable row level security;

-- company_billing_settings
drop policy if exists billing_settings_select on public.company_billing_settings;
create policy billing_settings_select on public.company_billing_settings
  for select to authenticated
  using (public.can_view_billing_module());

drop policy if exists billing_settings_update on public.company_billing_settings;
create policy billing_settings_update on public.company_billing_settings
  for update to authenticated
  using (public.current_user_role() = 'CEO'::public.app_role)
  with check (public.current_user_role() = 'CEO'::public.app_role);

drop policy if exists billing_settings_insert on public.company_billing_settings;
create policy billing_settings_insert on public.company_billing_settings
  for insert to authenticated
  with check (public.current_user_role() = 'CEO'::public.app_role);

-- quotations
drop policy if exists quotations_select on public.quotations;
create policy quotations_select on public.quotations
  for select to authenticated
  using (public.has_doc_perm('documents.generate_quotations') or public.has_doc_perm('documents.generate_invoices'));

drop policy if exists quotations_insert on public.quotations;
create policy quotations_insert on public.quotations
  for insert to authenticated
  with check (
    public.has_doc_perm('documents.generate_quotations')
    and status = 'draft'
    and created_by = auth.uid()
  );

drop policy if exists quotations_update on public.quotations;
create policy quotations_update on public.quotations
  for update to authenticated
  using (public.has_doc_perm('documents.generate_quotations') and status <> 'converted')
  with check (public.has_doc_perm('documents.generate_quotations'));

drop policy if exists quotations_delete on public.quotations;
create policy quotations_delete on public.quotations
  for delete to authenticated
  using (public.has_doc_perm('documents.generate_quotations') and status = 'draft');

-- quotation_items
drop policy if exists quotation_items_select on public.quotation_items;
create policy quotation_items_select on public.quotation_items
  for select to authenticated
  using (public.has_doc_perm('documents.generate_quotations') or public.has_doc_perm('documents.generate_invoices'));

drop policy if exists quotation_items_write on public.quotation_items;
create policy quotation_items_write on public.quotation_items
  for all to authenticated
  using (public.has_doc_perm('documents.generate_quotations'))
  with check (public.has_doc_perm('documents.generate_quotations'));

-- invoices
drop policy if exists invoices_select on public.invoices;
create policy invoices_select on public.invoices
  for select to authenticated
  using (public.has_doc_perm('documents.generate_invoices') or public.has_doc_perm('documents.generate_receipts'));

drop policy if exists invoices_insert on public.invoices;
create policy invoices_insert on public.invoices
  for insert to authenticated
  with check (
    public.has_doc_perm('documents.generate_invoices')
    and status = 'draft'
    and created_by = auth.uid()
  );

drop policy if exists invoices_update on public.invoices;
create policy invoices_update on public.invoices
  for update to authenticated
  using (public.has_doc_perm('documents.generate_invoices') and status = 'draft')
  with check (public.has_doc_perm('documents.generate_invoices') and status = 'draft');

drop policy if exists invoices_delete on public.invoices;
create policy invoices_delete on public.invoices
  for delete to authenticated
  using (public.has_doc_perm('documents.generate_invoices') and status = 'draft');

-- invoice_items
drop policy if exists invoice_items_select on public.invoice_items;
create policy invoice_items_select on public.invoice_items
  for select to authenticated
  using (public.has_doc_perm('documents.generate_invoices') or public.has_doc_perm('documents.generate_receipts'));

drop policy if exists invoice_items_write on public.invoice_items;
create policy invoice_items_write on public.invoice_items
  for all to authenticated
  using (public.has_doc_perm('documents.generate_invoices'))
  with check (public.has_doc_perm('documents.generate_invoices'));

-- invoice_payments (written strictly via RPCs)
drop policy if exists invoice_payments_select on public.invoice_payments;
create policy invoice_payments_select on public.invoice_payments
  for select to authenticated
  using (
    public.has_doc_perm('documents.generate_invoices')
    or public.has_doc_perm('documents.generate_receipts')
    or public.can_view_finance_ledger()
  );

-- payment_receipts (written strictly via RPCs)
drop policy if exists payment_receipts_select on public.payment_receipts;
create policy payment_receipts_select on public.payment_receipts
  for select to authenticated
  using (
    public.has_doc_perm('documents.generate_receipts')
    or public.has_doc_perm('documents.generate_invoices')
  );

-- billing_history
drop policy if exists billing_history_select on public.billing_history;
create policy billing_history_select on public.billing_history
  for select to authenticated
  using (public.can_view_billing_module());

drop policy if exists billing_history_insert on public.billing_history;
create policy billing_history_insert on public.billing_history
  for insert to authenticated
  with check (public.can_view_billing_module() and actor_id = auth.uid());

-- 12. Security-definer RPCs

-- CEO-only: issue invoice (locks header, bank details, client, line items & totals)
create or replace function public.issue_invoice(p_invoice_id uuid)
returns public.invoices
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.billing_rpc', true), '0');
  v_inv public.invoices;
  v_item_count integer;
begin
  if public.current_user_role() <> 'CEO'::public.app_role then
    raise exception 'Only the CEO can issue invoices.';
  end if;

  perform set_config('app.billing_rpc', '1', true);

  select * into v_inv from public.invoices where id = p_invoice_id for update;
  if not found then
    perform set_config('app.billing_rpc', v_prev, true);
    raise exception 'Invoice not found.';
  end if;

  if v_inv.status <> 'draft' then
    perform set_config('app.billing_rpc', v_prev, true);
    raise exception 'Only draft invoices can be issued.';
  end if;

  select count(*) into v_item_count from public.invoice_items where invoice_id = p_invoice_id;
  if v_item_count = 0 then
    perform set_config('app.billing_rpc', v_prev, true);
    raise exception 'Add at least one line item before issuing an invoice.';
  end if;

  perform public.recalc_invoice_totals(p_invoice_id);
  select * into v_inv from public.invoices where id = p_invoice_id;

  if v_inv.total_ngn <= 0 then
    perform set_config('app.billing_rpc', v_prev, true);
    raise exception 'Invoice total must be greater than zero before issuing.';
  end if;

  update public.invoices
  set status = 'issued',
      issued_by = auth.uid(),
      issued_at = now(),
      issue_date = coalesce(issue_date, (now() at time zone 'Africa/Lagos')::date),
      balance_due_ngn = v_inv.total_ngn
  where id = p_invoice_id
  returning * into v_inv;

  insert into public.billing_history (entity_type, entity_id, actor_id, actor_role, action, from_status, to_status, note)
  values ('invoice', p_invoice_id, auth.uid(), 'CEO', 'issued', 'draft', 'issued', 'Formal invoice issued by CEO');

  perform set_config('app.billing_rpc', v_prev, true);
  return v_inv;
exception when others then
  perform set_config('app.billing_rpc', v_prev, true);
  raise;
end;
$$;

revoke all on function public.issue_invoice(uuid) from public;
grant execute on function public.issue_invoice(uuid) to authenticated;

-- CEO-only: void invoice (requires voiding linked Finance payments first if amount_paid > 0)
create or replace function public.void_invoice(p_invoice_id uuid, p_reason text)
returns public.invoices
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.billing_rpc', true), '0');
  v_inv public.invoices;
  v_clean_reason text := trim(coalesce(p_reason, ''));
begin
  if public.current_user_role() <> 'CEO'::public.app_role then
    raise exception 'Only the CEO can void invoices.';
  end if;

  if char_length(v_clean_reason) < 3 then
    raise exception 'Provide a brief reason (at least 3 characters) to void an invoice.';
  end if;

  perform set_config('app.billing_rpc', '1', true);

  select * into v_inv from public.invoices where id = p_invoice_id for update;
  if not found then
    perform set_config('app.billing_rpc', v_prev, true);
    raise exception 'Invoice not found.';
  end if;

  if v_inv.status = 'voided' then
    perform set_config('app.billing_rpc', v_prev, true);
    raise exception 'Invoice is already voided.';
  end if;

  if v_inv.amount_paid_ngn > 0 then
    perform set_config('app.billing_rpc', v_prev, true);
    raise exception 'Void linked payment transaction(s) in Finance first before voiding this invoice.';
  end if;

  update public.invoices
  set status = 'voided',
      voided_by = auth.uid(),
      voided_at = now(),
      void_reason = v_clean_reason
  where id = p_invoice_id
  returning * into v_inv;

  insert into public.billing_history (entity_type, entity_id, actor_id, actor_role, action, from_status, to_status, note)
  values ('invoice', p_invoice_id, auth.uid(), 'CEO', 'voided', v_inv.status::text, 'voided', v_clean_reason);

  perform set_config('app.billing_rpc', v_prev, true);
  return v_inv;
exception when others then
  perform set_config('app.billing_rpc', v_prev, true);
  raise;
end;
$$;

revoke all on function public.void_invoice(uuid, text) from public;
grant execute on function public.void_invoice(uuid, text) to authenticated;

-- Convert quotation -> DRAFT invoice (CEO still issues the invoice!)
create or replace function public.convert_quotation_to_invoice(p_quotation_id uuid)
returns public.invoices
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.billing_rpc', true), '0');
  v_role public.app_role := public.current_user_role();
  v_q public.quotations;
  v_inv public.invoices;
  v_item_count integer;
begin
  if not public.has_doc_perm('documents.generate_invoices') then
    raise exception 'Missing documents.generate_invoices permission.';
  end if;

  perform set_config('app.billing_rpc', '1', true);

  select * into v_q from public.quotations where id = p_quotation_id for update;
  if not found then
    perform set_config('app.billing_rpc', v_prev, true);
    raise exception 'Quotation not found.';
  end if;

  if v_q.status = 'converted' then
    perform set_config('app.billing_rpc', v_prev, true);
    raise exception 'This quotation has already been converted to an invoice.';
  end if;

  if v_q.status in ('cancelled', 'declined') then
    perform set_config('app.billing_rpc', v_prev, true);
    raise exception 'Cannot convert a cancelled or declined quotation.';
  end if;

  select count(*) into v_item_count from public.quotation_items where quotation_id = p_quotation_id;
  if v_item_count = 0 then
    perform set_config('app.billing_rpc', v_prev, true);
    raise exception 'Add at least one line item before converting this quotation.';
  end if;

  insert into public.invoices (
    status, title, client_name, client_company, client_email, client_phone, client_address,
    project_id, quotation_id, issue_date, currency,
    seller_name, seller_tagline, seller_rc_number, seller_tax_id,
    seller_address, seller_phone, seller_email, seller_website,
    bank_name, bank_account_name, bank_account_number, bank_sort_code,
    signatory_name, signatory_title,
    discount_ngn, vat_rate, payment_terms, notes, created_by
  ) values (
    'draft', v_q.title, v_q.client_name, v_q.client_company, v_q.client_email, v_q.client_phone, v_q.client_address,
    v_q.project_id, v_q.id, (now() at time zone 'Africa/Lagos')::date, v_q.currency,
    v_q.seller_name, v_q.seller_tagline, v_q.seller_rc_number, v_q.seller_tax_id,
    v_q.seller_address, v_q.seller_phone, v_q.seller_email, v_q.seller_website,
    v_q.bank_name, v_q.bank_account_name, v_q.bank_account_number, v_q.bank_sort_code,
    v_q.signatory_name, v_q.signatory_title,
    v_q.discount_ngn, v_q.vat_rate, v_q.terms_and_conditions, v_q.notes, auth.uid()
  ) returning * into v_inv;

  insert into public.invoice_items (invoice_id, sort_order, description, unit, quantity, unit_price_ngn, line_total_ngn)
  select v_inv.id, sort_order, description, unit, quantity, unit_price_ngn, line_total_ngn
  from public.quotation_items
  where quotation_id = p_quotation_id
  order by sort_order, created_at;

  perform public.recalc_invoice_totals(v_inv.id);
  select * into v_inv from public.invoices where id = v_inv.id;

  update public.quotations
  set status = 'converted',
      converted_invoice_id = v_inv.id
  where id = p_quotation_id;

  insert into public.billing_history (entity_type, entity_id, actor_id, actor_role, action, from_status, to_status, note)
  values
    ('quotation', p_quotation_id, auth.uid(), v_role, 'converted_to_invoice', v_q.status::text, 'converted', 'Converted to draft ' || v_inv.invoice_code),
    ('invoice', v_inv.id, auth.uid(), v_role, 'created_from_quotation', null, 'draft', 'Created from ' || v_q.quote_code);

  perform set_config('app.billing_rpc', v_prev, true);
  return v_inv;
exception when others then
  perform set_config('app.billing_rpc', v_prev, true);
  raise;
end;
$$;

revoke all on function public.convert_quotation_to_invoice(uuid) from public;
grant execute on function public.convert_quotation_to_invoice(uuid) to authenticated;

-- Generate payment receipt strictly from a settled income financial_transaction
create or replace function public.generate_payment_receipt(
  p_transaction_id uuid,
  p_invoice_id uuid default null,
  p_received_for text default null,
  p_notes text default null
)
returns public.payment_receipts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.billing_rpc', true), '0');
  v_role public.app_role := public.current_user_role();
  v_tx public.financial_transactions;
  v_inv public.invoices;
  v_cfg public.company_billing_settings;
  v_receipt public.payment_receipts;
  v_inv_id uuid := p_invoice_id;
  v_existing uuid;
begin
  if not public.has_doc_perm('documents.generate_receipts') then
    raise exception 'Missing documents.generate_receipts permission.';
  end if;

  select * into v_tx from public.financial_transactions where id = p_transaction_id;
  if not found then
    raise exception 'Financial transaction not found.';
  end if;

  if v_tx.direction <> 'income' or v_tx.status <> 'paid' then
    raise exception 'Receipts can only be generated for settled/paid INCOME transactions.';
  end if;

  select id into v_existing
  from public.payment_receipts
  where transaction_id = p_transaction_id and status = 'issued';

  if v_existing is not null then
    raise exception 'An active receipt already exists for this payment transaction.';
  end if;

  if v_inv_id is null then
    select invoice_id into v_inv_id
    from public.invoice_payments
    where transaction_id = p_transaction_id and status = 'active'
    order by created_at desc
    limit 1;
  end if;

  if v_inv_id is not null then
    select * into v_inv from public.invoices where id = v_inv_id;
  end if;

  select * into v_cfg from public.company_billing_settings where id = 1;

  perform set_config('app.billing_rpc', '1', true);

  insert into public.payment_receipts (
    status, transaction_id, invoice_id, project_id,
    payer_name, received_for, amount_ngn, payment_method, payment_reference, payment_date, currency,
    seller_name, seller_tagline, seller_rc_number, seller_tax_id,
    seller_address, seller_phone, seller_email, seller_website,
    signatory_name, signatory_title, notes, issued_by
  ) values (
    'issued',
    v_tx.id,
    v_inv_id,
    coalesce(v_tx.project_id, v_inv.project_id),
    coalesce(nullif(trim(v_tx.counterparty), ''), v_inv.client_name, 'Valued Client'),
    coalesce(
      nullif(trim(p_received_for), ''),
      case when v_inv.id is not null then 'Payment for ' || v_inv.invoice_code || ' — ' || v_inv.title else v_tx.title end
    ),
    v_tx.amount_ngn,
    coalesce(v_tx.payment_method, 'bank_transfer'::public.payment_method),
    v_tx.payment_reference,
    coalesce(v_tx.paid_date, v_tx.transaction_date),
    coalesce(v_inv.currency, v_cfg.default_currency, 'NGN'),
    coalesce(v_inv.seller_name, v_cfg.company_name, 'Eight & Eight'),
    coalesce(v_inv.seller_tagline, v_cfg.tagline),
    coalesce(v_inv.seller_rc_number, v_cfg.rc_number),
    coalesce(v_inv.seller_tax_id, v_cfg.tax_id),
    coalesce(v_inv.seller_address, v_cfg.address),
    coalesce(v_inv.seller_phone, v_cfg.phone),
    coalesce(v_inv.seller_email, v_cfg.email),
    coalesce(v_inv.seller_website, v_cfg.website),
    coalesce(v_inv.signatory_name, v_cfg.default_signatory_name),
    coalesce(v_inv.signatory_title, v_cfg.default_signatory_title),
    nullif(trim(p_notes), ''),
    auth.uid()
  ) returning * into v_receipt;

  insert into public.billing_history (entity_type, entity_id, actor_id, actor_role, action, from_status, to_status, note)
  values ('receipt', v_receipt.id, auth.uid(), v_role, 'issued', null, 'issued', 'Issued from ' || v_tx.tx_code);

  perform set_config('app.billing_rpc', v_prev, true);
  return v_receipt;
exception when others then
  perform set_config('app.billing_rpc', v_prev, true);
  raise;
end;
$$;

revoke all on function public.generate_payment_receipt(uuid, uuid, text, text) from public;
grant execute on function public.generate_payment_receipt(uuid, uuid, text, text) to authenticated;

-- CEO-only: void payment receipt
create or replace function public.void_payment_receipt(p_receipt_id uuid, p_reason text)
returns public.payment_receipts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.billing_rpc', true), '0');
  v_rcp public.payment_receipts;
  v_clean text := trim(coalesce(p_reason, ''));
begin
  if public.current_user_role() <> 'CEO'::public.app_role then
    raise exception 'Only the CEO can void payment receipts.';
  end if;
  if char_length(v_clean) < 3 then
    raise exception 'Provide a brief reason (at least 3 characters).';
  end if;

  perform set_config('app.billing_rpc', '1', true);

  update public.payment_receipts
  set status = 'voided',
      voided_by = auth.uid(),
      voided_at = now(),
      void_reason = v_clean
  where id = p_receipt_id and status = 'issued'
  returning * into v_rcp;

  if not found then
    perform set_config('app.billing_rpc', v_prev, true);
    raise exception 'Active receipt not found.';
  end if;

  insert into public.billing_history (entity_type, entity_id, actor_id, actor_role, action, from_status, to_status, note)
  values ('receipt', p_receipt_id, auth.uid(), 'CEO', 'voided', 'issued', 'voided', v_clean);

  perform set_config('app.billing_rpc', v_prev, true);
  return v_rcp;
exception when others then
  perform set_config('app.billing_rpc', v_prev, true);
  raise;
end;
$$;

revoke all on function public.void_payment_receipt(uuid, text) from public;
grant execute on function public.void_payment_receipt(uuid, text) to authenticated;

-- Record a NEW settled client payment against an issued invoice (creates Finance tx + allocation + optional receipt)
create or replace function public.record_invoice_payment(
  p_invoice_id uuid,
  p_amount_ngn numeric,
  p_payment_method public.payment_method,
  p_payment_reference text default null,
  p_paid_date date default null,
  p_note text default null,
  p_issue_receipt boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.billing_rpc', true), '0');
  v_role public.app_role := public.current_user_role();
  v_inv public.invoices;
  v_tx public.financial_transactions;
  v_receipt public.payment_receipts;
  v_date date := coalesce(p_paid_date, (now() at time zone 'Africa/Lagos')::date);
  v_category text;
begin
  if not (
    v_role = 'CEO'::public.app_role
    or public.has_finance_perm('finance.record_transaction')
    or public.has_finance_perm('finance.release_money')
  ) then
    raise exception 'Missing finance.record_transaction or finance.release_money permission.';
  end if;

  if p_amount_ngn is null or p_amount_ngn <= 0 then
    raise exception 'Payment amount must be greater than zero.';
  end if;

  perform set_config('app.billing_rpc', '1', true);

  select * into v_inv from public.invoices where id = p_invoice_id for update;
  if not found then
    perform set_config('app.billing_rpc', v_prev, true);
    raise exception 'Invoice not found.';
  end if;

  if v_inv.status not in ('issued', 'partially_paid') then
    perform set_config('app.billing_rpc', v_prev, true);
    raise exception 'Payments can only be recorded against issued or partially paid invoices.';
  end if;

  if round(p_amount_ngn, 2) > v_inv.balance_due_ngn then
    perform set_config('app.billing_rpc', v_prev, true);
    raise exception 'Amount exceeds invoice balance due (NGN %).', v_inv.balance_due_ngn;
  end if;

  v_category := case
    when v_inv.amount_paid_ngn = 0 and round(p_amount_ngn, 2) < v_inv.total_ngn then 'Client Mobilization'
    when round(p_amount_ngn, 2) = v_inv.balance_due_ngn and v_inv.amount_paid_ngn > 0 then 'Final Settlement'
    else 'Milestone Payment'
  end;

  insert into public.financial_transactions (
    direction, status, category, title, description, amount_ngn, transaction_date,
    counterparty, payment_method, payment_reference, project_id,
    created_by, paid_by, paid_at, paid_date, payment_note
  ) values (
    'income', 'paid', v_category,
    'Invoice Payment — ' || v_inv.invoice_code,
    v_inv.title,
    round(p_amount_ngn, 2),
    v_date,
    v_inv.client_name,
    p_payment_method,
    nullif(trim(p_payment_reference), ''),
    v_inv.project_id,
    auth.uid(),
    auth.uid(),
    now(),
    v_date,
    nullif(trim(p_note), '')
  ) returning * into v_tx;

  insert into public.invoice_payments (invoice_id, transaction_id, amount_ngn, status, note, linked_by)
  values (p_invoice_id, v_tx.id, round(p_amount_ngn, 2), 'active', nullif(trim(p_note), ''), auth.uid());

  perform public.recalc_invoice_payments(p_invoice_id);

  insert into public.billing_history (entity_type, entity_id, actor_id, actor_role, action, from_status, to_status, note)
  values (
    'invoice', p_invoice_id, auth.uid(), v_role, 'payment_recorded', v_inv.status::text,
    (select status::text from public.invoices where id = p_invoice_id),
    v_tx.tx_code || ' — NGN ' || round(p_amount_ngn, 2)::text
  );

  if p_issue_receipt and public.has_doc_perm('documents.generate_receipts') then
    v_receipt := public.generate_payment_receipt(
      v_tx.id, p_invoice_id,
      'Payment for ' || v_inv.invoice_code || ' — ' || v_inv.title,
      p_note
    );
  end if;

  perform set_config('app.billing_rpc', v_prev, true);
  return jsonb_build_object(
    'transaction_id', v_tx.id,
    'tx_code', v_tx.tx_code,
    'receipt_id', case when v_receipt.id is not null then v_receipt.id else null end,
    'receipt_code', case when v_receipt.id is not null then v_receipt.receipt_code else null end
  );
exception when others then
  perform set_config('app.billing_rpc', v_prev, true);
  raise;
end;
$$;

revoke all on function public.record_invoice_payment(uuid, numeric, public.payment_method, text, date, text, boolean) from public;
grant execute on function public.record_invoice_payment(uuid, numeric, public.payment_method, text, date, text, boolean) to authenticated;

-- CEO-only: link an EXISTING settled income transaction (zero double-counting!)
create or replace function public.link_transaction_to_invoice(
  p_invoice_id uuid,
  p_transaction_id uuid,
  p_amount_ngn numeric default null,
  p_issue_receipt boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.billing_rpc', true), '0');
  v_inv public.invoices;
  v_tx public.financial_transactions;
  v_used numeric(16, 2);
  v_avail numeric(16, 2);
  v_alloc numeric(16, 2);
  v_receipt public.payment_receipts;
begin
  if public.current_user_role() <> 'CEO'::public.app_role then
    raise exception 'Only the CEO can link existing Finance transactions to invoices.';
  end if;

  perform set_config('app.billing_rpc', '1', true);

  select * into v_inv from public.invoices where id = p_invoice_id for update;
  if not found then
    perform set_config('app.billing_rpc', v_prev, true);
    raise exception 'Invoice not found.';
  end if;

  if v_inv.status not in ('issued', 'partially_paid') then
    perform set_config('app.billing_rpc', v_prev, true);
    raise exception 'Existing transactions can only be linked to issued or partially paid invoices.';
  end if;

  select * into v_tx from public.financial_transactions where id = p_transaction_id for update;
  if not found or v_tx.direction <> 'income' or v_tx.status <> 'paid' then
    perform set_config('app.billing_rpc', v_prev, true);
    raise exception 'Select a settled/paid INCOME transaction.';
  end if;

  select coalesce(sum(amount_ngn), 0) into v_used
  from public.invoice_payments
  where transaction_id = p_transaction_id and status = 'active';

  v_avail := round(v_tx.amount_ngn - v_used, 2);
  if v_avail <= 0 then
    perform set_config('app.billing_rpc', v_prev, true);
    raise exception 'This transaction is already fully allocated to an invoice.';
  end if;

  v_alloc := round(coalesce(p_amount_ngn, least(v_avail, v_inv.balance_due_ngn)), 2);
  if v_alloc <= 0 or v_alloc > v_avail then
    perform set_config('app.billing_rpc', v_prev, true);
    raise exception 'Allocation exceeds unallocated transaction amount (NGN %).', v_avail;
  end if;
  if v_alloc > v_inv.balance_due_ngn then
    perform set_config('app.billing_rpc', v_prev, true);
    raise exception 'Allocation exceeds invoice balance due (NGN %).', v_inv.balance_due_ngn;
  end if;

  insert into public.invoice_payments (invoice_id, transaction_id, amount_ngn, status, note, linked_by)
  values (p_invoice_id, p_transaction_id, v_alloc, 'active', 'Linked existing transaction ' || v_tx.tx_code, auth.uid());

  perform public.recalc_invoice_payments(p_invoice_id);

  insert into public.billing_history (entity_type, entity_id, actor_id, actor_role, action, from_status, to_status, note)
  values (
    'invoice', p_invoice_id, auth.uid(), 'CEO', 'linked_existing_payment', v_inv.status::text,
    (select status::text from public.invoices where id = p_invoice_id),
    'Linked ' || v_tx.tx_code || ' (NGN ' || v_alloc::text || ')'
  );

  if p_issue_receipt and not exists (
    select 1 from public.payment_receipts where transaction_id = p_transaction_id and status = 'issued'
  ) then
    v_receipt := public.generate_payment_receipt(
      p_transaction_id, p_invoice_id,
      'Payment for ' || v_inv.invoice_code || ' — ' || v_inv.title,
      'Linked from existing transaction ' || v_tx.tx_code
    );
  end if;

  perform set_config('app.billing_rpc', v_prev, true);
  return jsonb_build_object(
    'transaction_id', v_tx.id,
    'tx_code', v_tx.tx_code,
    'allocated_ngn', v_alloc,
    'receipt_id', case when v_receipt.id is not null then v_receipt.id else null end,
    'receipt_code', case when v_receipt.id is not null then v_receipt.receipt_code else null end
  );
exception when others then
  perform set_config('app.billing_rpc', v_prev, true);
  raise;
end;
$$;

revoke all on function public.link_transaction_to_invoice(uuid, uuid, numeric, boolean) from public;
grant execute on function public.link_transaction_to_invoice(uuid, uuid, numeric, boolean) to authenticated;