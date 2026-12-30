-- =============================================================================
-- Unified Finance Parent Tagging & Full Module Expense Capture
-- Covers: Equipment Purchases, Maintenance, Equipment Checkout/Mobilization,
--         Assignments, Projects, Procurement POs, Invoices/Receipts,
--         Expense Requests, and Direct Income/Expenses.
-- Backwards-compatible with existing Phase 11-14 callers.
-- =============================================================================

begin;

-- 1. Parent Tag & cross-module link columns on financial_transactions
alter table public.financial_transactions
  add column if not exists source_module text,
  add column if not exists source_ref_code text,
  add column if not exists source_record_id uuid,
  add column if not exists assignment_id uuid references public.work_assignments (id) on delete set null,
  add column if not exists equipment_id uuid references public.equipment_assets (id) on delete set null;

alter table public.financial_transactions
  drop constraint if exists chk_fin_tx_source_module,
  drop constraint if exists chk_fin_tx_source_ref_len;

alter table public.financial_transactions
  add constraint chk_fin_tx_source_module check (
    source_module in (
      'equipment_purchase',
      'equipment_maintenance',
      'equipment_assignment',
      'procurement_po',
      'assignment_expense',
      'project_expense',
      'expense_request',
      'invoice_payment',
      'project_income',
      'general_expense',
      'general_income'
    )
  ),
  add constraint chk_fin_tx_source_ref_len check (
    source_ref_code is null or char_length(source_ref_code) <= 120
  );

-- 2. Link columns on equipment_assets & equipment_assignments
alter table public.equipment_assets
  add column if not exists purchase_transaction_id uuid references public.financial_transactions (id) on delete set null;

alter table public.equipment_assignments
  add column if not exists mobilization_cost_ngn numeric(14,2) not null default 0 check (mobilization_cost_ngn >= 0),
  add column if not exists transaction_id uuid references public.financial_transactions (id) on delete set null;

-- Prevent double-posting the same Finance transaction across equipment records
create unique index if not exists uq_equipment_assets_purchase_tx
  on public.equipment_assets (purchase_transaction_id)
  where purchase_transaction_id is not null;

create unique index if not exists uq_equipment_maint_tx
  on public.equipment_maintenance_logs (transaction_id)
  where transaction_id is not null;

create unique index if not exists uq_equipment_asn_tx
  on public.equipment_assignments (transaction_id)
  where transaction_id is not null;

-- Performance indexes for chronological sorting & tag filtering
create index if not exists idx_fin_tx_source_module_date
  on public.financial_transactions (source_module, transaction_date desc, created_at desc);

create index if not exists idx_fin_tx_assignment_id
  on public.financial_transactions (assignment_id)
  where assignment_id is not null;

create index if not exists idx_fin_tx_equipment_id
  on public.financial_transactions (equipment_id)
  where equipment_id is not null;

-- 3. Backfill parent tags on all existing financial_transactions (auth.uid() is null in migrations)
-- 3a. Procurement POs
update public.financial_transactions ft
   set source_module = 'procurement_po',
       source_ref_code = po.po_code,
       source_record_id = po.id,
       project_id = coalesce(ft.project_id, po.project_id)
  from public.purchase_order_payments pop
  join public.purchase_orders po on po.id = pop.purchase_order_id
 where pop.transaction_id = ft.id
   and pop.status = 'active'
   and ft.source_module is null;

-- 3b. Equipment Maintenance
update public.financial_transactions ft
   set source_module = 'equipment_maintenance',
       source_ref_code = ml.maintenance_code,
       source_record_id = ml.id,
       equipment_id = coalesce(ft.equipment_id, ml.equipment_id),
       project_id = coalesce(ft.project_id, eq.current_project_id)
  from public.equipment_maintenance_logs ml
  join public.equipment_assets eq on eq.id = ml.equipment_id
 where ml.transaction_id = ft.id
   and ft.source_module is null;

-- 3c. Equipment Assignments
update public.financial_transactions ft
   set source_module = 'equipment_assignment',
       source_ref_code = ea.assignment_code,
       source_record_id = ea.id,
       equipment_id = coalesce(ft.equipment_id, ea.equipment_id),
       project_id = coalesce(ft.project_id, ea.project_id)
  from public.equipment_assignments ea
 where ea.transaction_id = ft.id
   and ft.source_module is null;

-- 3d. Equipment Purchases
update public.financial_transactions ft
   set source_module = 'equipment_purchase',
       source_ref_code = eq.asset_code,
       source_record_id = eq.id,
       equipment_id = coalesce(ft.equipment_id, eq.id),
       project_id = coalesce(ft.project_id, eq.current_project_id)
  from public.equipment_assets eq
 where eq.purchase_transaction_id = ft.id
   and ft.source_module is null;

-- 3e. Invoice Payments (defensive to_jsonb code lookup)
update public.financial_transactions ft
   set source_module = 'invoice_payment',
       source_ref_code = left(coalesce(
         to_jsonb(inv)->>'invoice_code',
         to_jsonb(inv)->>'invoice_number',
         'INV-' || upper(substring(replace(inv.id::text, '-', '') from 1 for 6))
       ), 120),
       source_record_id = inv.id,
       project_id = coalesce(ft.project_id, nullif(to_jsonb(inv)->>'project_id', '')::uuid)
  from public.invoice_payments ip
  join public.invoices inv on inv.id = ip.invoice_id
 where ip.transaction_id = ft.id
   and ip.status = 'active'
   and ft.source_module is null;

-- 3f. Payment Receipts
update public.financial_transactions ft
   set source_module = 'invoice_payment',
       source_ref_code = left(coalesce(
         to_jsonb(pr)->>'receipt_code',
         to_jsonb(pr)->>'receipt_number',
         'RCP-' || upper(substring(replace(pr.id::text, '-', '') from 1 for 6))
       ), 120),
       source_record_id = coalesce(pr.invoice_id, pr.id),
       project_id = coalesce(ft.project_id, pr.project_id)
  from public.payment_receipts pr
 where pr.transaction_id = ft.id
   and pr.status = 'issued'
   and ft.source_module is null;

-- 3g. Expense Requests (also copies assignment_id)
update public.financial_transactions ft
   set assignment_id = coalesce(ft.assignment_id, er.assignment_id),
       project_id = coalesce(ft.project_id, er.project_id),
       source_module = case
         when coalesce(ft.assignment_id, er.assignment_id) is not null then 'assignment_expense'
         when coalesce(ft.project_id, er.project_id) is not null then 'project_expense'
         else 'expense_request'
       end,
       source_ref_code = er.request_code,
       source_record_id = er.id
  from public.expense_requests er
 where (er.linked_transaction_id = ft.id or ft.expense_request_id = er.id)
   and ft.source_module is null;

-- 3h. Direct rows linked to a field assignment
update public.financial_transactions ft
   set source_module = case
         when ft.direction = 'expense' then 'assignment_expense'
         else 'general_income'
       end,
       source_ref_code = coalesce(ft.source_ref_code, left(wa.title, 100)),
       source_record_id = coalesce(ft.source_record_id, wa.id)
  from public.work_assignments wa
 where ft.assignment_id = wa.id
   and ft.source_module is null;

-- 3i. Direct rows linked to a project
update public.financial_transactions ft
   set source_module = case
         when ft.direction = 'expense' then 'project_expense'
         else 'project_income'
       end,
       source_ref_code = coalesce(ft.source_ref_code, p.project_code),
       source_record_id = coalesce(ft.source_record_id, p.id)
  from public.projects p
 where ft.project_id = p.id
   and ft.source_module is null;

-- 3j. Everything else -> general_expense / general_income
update public.financial_transactions ft
   set source_module = case
         when ft.direction = 'expense' then 'general_expense'
         else 'general_income'
       end,
       source_ref_code = coalesce(ft.source_ref_code, ft.tx_code),
       source_record_id = coalesce(ft.source_record_id, ft.id)
 where ft.source_module is null;

-- Enforce non-null parent tag permanently
alter table public.financial_transactions
  alter column source_module set not null;

-- 4. BEFORE INSERT trigger: guarantees NO transaction can ever enter untagged
create or replace function public.default_fin_tx_parent_tag()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
begin
  if new.source_module is null or trim(new.source_module) = '' then
    if new.equipment_id is not null then
      new.source_module := case when new.direction = 'expense' then 'equipment_maintenance' else 'general_income' end;
      if new.source_ref_code is null then
        select asset_code into v_code from public.equipment_assets where id = new.equipment_id;
        new.source_ref_code := v_code;
      end if;
      new.source_record_id := coalesce(new.source_record_id, new.equipment_id);
    elsif new.expense_request_id is not null then
      new.source_module := case
        when new.assignment_id is not null then 'assignment_expense'
        when new.project_id is not null then 'project_expense'
        else 'expense_request'
      end;
      if new.source_ref_code is null then
        select request_code into v_code from public.expense_requests where id = new.expense_request_id;
        new.source_ref_code := v_code;
      end if;
      new.source_record_id := coalesce(new.source_record_id, new.expense_request_id);
    elsif new.assignment_id is not null then
      new.source_module := case when new.direction = 'expense' then 'assignment_expense' else 'general_income' end;
      if new.source_ref_code is null then
        select left(title, 100) into v_code from public.work_assignments where id = new.assignment_id;
        new.source_ref_code := v_code;
      end if;
      new.source_record_id := coalesce(new.source_record_id, new.assignment_id);
    elsif new.project_id is not null then
      new.source_module := case when new.direction = 'expense' then 'project_expense' else 'project_income' end;
      if new.source_ref_code is null then
        select project_code into v_code from public.projects where id = new.project_id;
        new.source_ref_code := v_code;
      end if;
      new.source_record_id := coalesce(new.source_record_id, new.project_id);
    else
      new.source_module := case when new.direction = 'expense' then 'general_expense' else 'general_income' end;
      new.source_ref_code := coalesce(new.source_ref_code, new.tx_code);
      new.source_record_id := coalesce(new.source_record_id, new.id);
    end if;
  elsif new.source_ref_code is null then
    new.source_ref_code := new.tx_code;
  end if;

  new.source_ref_code := left(new.source_ref_code, 120);
  return new;
end;
$$;

drop trigger if exists trg_default_fin_tx_parent_tag on public.financial_transactions;
create trigger trg_default_fin_tx_parent_tag
  before insert on public.financial_transactions
  for each row execute function public.default_fin_tx_parent_tag();

-- 5. AFTER INSERT triggers to auto-tag PO, Invoice Payment, and Receipt links
create or replace function public.tag_tx_from_po_payment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_po public.purchase_orders%rowtype;
begin
  if new.status <> 'active' then
    return new;
  end if;

  select * into v_po from public.purchase_orders where id = new.purchase_order_id;
  if found then
    update public.financial_transactions ft
       set source_module = 'procurement_po',
           source_ref_code = left(v_po.po_code, 120),
           source_record_id = v_po.id,
           project_id = coalesce(ft.project_id, v_po.project_id)
     where ft.id = new.transaction_id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_tag_tx_from_po_payment on public.purchase_order_payments;
create trigger trg_tag_tx_from_po_payment
  after insert on public.purchase_order_payments
  for each row execute function public.tag_tx_from_po_payment();

create or replace function public.tag_tx_from_invoice_payment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
  v_proj_id uuid;
begin
  if new.status <> 'active' then
    return new;
  end if;

  select
    left(coalesce(
      to_jsonb(i)->>'invoice_code',
      to_jsonb(i)->>'invoice_number',
      'INV-' || upper(substring(replace(i.id::text, '-', '') from 1 for 6))
    ), 120),
    nullif(to_jsonb(i)->>'project_id', '')::uuid
  into v_code, v_proj_id
  from public.invoices i
  where i.id = new.invoice_id;

  update public.financial_transactions ft
     set source_module = 'invoice_payment',
         source_ref_code = coalesce(v_code, ft.source_ref_code),
         source_record_id = new.invoice_id,
         project_id = coalesce(ft.project_id, v_proj_id)
   where ft.id = new.transaction_id;

  return new;
end;
$$;

drop trigger if exists trg_tag_tx_from_invoice_payment on public.invoice_payments;
create trigger trg_tag_tx_from_invoice_payment
  after insert on public.invoice_payments
  for each row execute function public.tag_tx_from_invoice_payment();

create or replace function public.tag_tx_from_receipt()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
begin
  if new.status <> 'issued' then
    return new;
  end if;

  v_code := left(coalesce(
    to_jsonb(new)->>'receipt_code',
    to_jsonb(new)->>'receipt_number',
    'RCP-' || upper(substring(replace(new.id::text, '-', '') from 1 for 6))
  ), 120);

  update public.financial_transactions ft
     set source_module = 'invoice_payment',
         source_ref_code = case
           when ft.source_module = 'invoice_payment' and ft.source_ref_code is not null then ft.source_ref_code
           else v_code
         end,
         source_record_id = coalesce(
           case when ft.source_module = 'invoice_payment' then ft.source_record_id else null end,
           new.invoice_id,
           new.id
         ),
         project_id = coalesce(ft.project_id, new.project_id)
   where ft.id = new.transaction_id
     and ft.source_module in ('general_income', 'project_income', 'invoice_payment');

  return new;
end;
$$;

drop trigger if exists trg_tag_tx_from_receipt on public.payment_receipts;
create trigger trg_tag_tx_from_receipt
  after insert on public.payment_receipts
  for each row execute function public.tag_tx_from_receipt();

-- 6. Upgrade disburse_expense_request to copy assignment_id & parent tag
create or replace function public.disburse_expense_request(
  p_request_id uuid,
  p_payment_method public.payment_method,
  p_payment_reference text default null,
  p_paid_date date default null,
  p_payment_note text default null
)
returns table (request_id uuid, transaction_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_role public.app_role := public.current_user_role();
  v_req public.expense_requests%rowtype;
  v_tx_id uuid;
  v_amount numeric(16, 2);
  v_paid_date date := coalesce(p_paid_date, (now() at time zone 'Africa/Lagos')::date);
  v_source_module text;
begin
  if v_actor is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if not public.has_finance_perm('finance.release_money') then
    raise exception 'Permission required (finance.release_money) to disburse funds.'
      using errcode = '42501';
  end if;

  select * into v_req
  from public.expense_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'Expense request not found.' using errcode = 'P0002';
  end if;

  if v_req.status <> 'approved'::public.expense_request_status then
    raise exception 'Only approved expense requests can be disbursed (current status: %).', v_req.status
      using errcode = '22023';
  end if;

  if v_req.linked_transaction_id is not null then
    raise exception 'This expense request has already been linked to a payment transaction.'
      using errcode = '23505';
  end if;

  v_amount := coalesce(v_req.approved_amount_ngn, v_req.amount_ngn);
  v_source_module := case
    when v_req.assignment_id is not null then 'assignment_expense'
    when v_req.project_id is not null then 'project_expense'
    else 'expense_request'
  end;

  insert into public.financial_transactions (
    direction, status, category, title, description, amount_ngn, transaction_date,
    counterparty, payment_method, payment_reference,
    project_id, assignment_id, department_id, expense_request_id,
    source_module, source_ref_code, source_record_id,
    receipt_path, receipt_name,
    created_by, prepared_at, approved_by, approved_at, approval_note,
    authorised_by, authorised_at, paid_by, paid_at, paid_date, payment_note
  ) values (
    'expense'::public.transaction_direction,
    'paid'::public.transaction_status,
    v_req.category,
    v_req.title,
    v_req.description,
    v_amount,
    v_paid_date,
    v_req.payee_name,
    p_payment_method,
    nullif(trim(coalesce(p_payment_reference, '')), ''),
    v_req.project_id,
    v_req.assignment_id,
    v_req.department_id,
    v_req.id,
    v_source_module,
    left(v_req.request_code, 120),
    v_req.id,
    v_req.receipt_path,
    v_req.receipt_name,
    v_actor,
    v_req.submitted_at,
    v_req.reviewed_by,
    v_req.reviewed_at,
    v_req.review_note,
    v_actor,
    now(),
    v_actor,
    now(),
    v_paid_date,
    nullif(trim(coalesce(p_payment_note, '')), '')
  )
  returning id into v_tx_id;

  update public.expense_requests
  set
    status = 'paid'::public.expense_request_status,
    paid_by = v_actor,
    paid_at = now(),
    paid_date = v_paid_date,
    payment_method = p_payment_method,
    payment_reference = nullif(trim(coalesce(p_payment_reference, '')), ''),
    payment_note = nullif(trim(coalesce(p_payment_note, '')), ''),
    linked_transaction_id = v_tx_id
  where id = v_req.id;

  insert into public.finance_history (entity_type, entity_id, actor_id, actor_role, action, from_status, to_status, note)
  values
    ('expense_request', v_req.id, v_actor, v_role, 'disbursed', 'approved', 'paid', nullif(trim(coalesce(p_payment_note, '')), '')),
    ('transaction', v_tx_id, v_actor, v_role, 'disbursed_from_request', null, 'paid', 'Created from ' || v_req.request_code);

  return query select v_req.id, v_tx_id;
end;
$$;

-- 7. Upgrade record_po_payment to stamp parent tag + finance_history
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
    source_module, source_ref_code, source_record_id,
    created_by, paid_by, paid_at, paid_date, payment_note
  ) values (
    'expense', 'paid', 'Procurement / Supplier',
    left('PO Payment — ' || v_po.po_code, 160),
    v_po.title,
    v_amount,
    v_date,
    left(coalesce(v_vendor.name, 'Supplier'), 160),
    p_payment_method,
    nullif(trim(coalesce(p_payment_reference, '')), ''),
    v_po.project_id,
    'procurement_po',
    left(v_po.po_code, 120),
    v_po.id,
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

  insert into public.finance_history (entity_type, entity_id, actor_id, actor_role, action, from_status, to_status, note)
  values (
    'transaction', v_tx.id, auth.uid(), public.current_user_role(),
    'recorded_from_po', null, 'paid', 'PO payment for ' || v_po.po_code
  );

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

-- 8. NEW RPC: Record an Equipment Purchase directly in Finance (e.g. Caterpillar ₦5M)
create or replace function public.record_equipment_purchase_expense(
  p_equipment_id uuid,
  p_amount_ngn numeric default null,
  p_expense_status text default 'paid',
  p_transaction_date date default null,
  p_payment_method public.payment_method default null,
  p_payment_reference text default null,
  p_project_id uuid default null,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.trusted_equipment_rpc', true), '');
  v_eq public.equipment_assets%rowtype;
  v_existing public.financial_transactions%rowtype;
  v_tx public.financial_transactions%rowtype;
  v_status text := lower(trim(coalesce(p_expense_status, 'paid')));
  v_amount numeric(14,2);
  v_date date;
  v_counterparty text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  if not public.has_equipment_perm() then
    raise exception 'Permission denied: equipment.manage required.';
  end if;
  if v_status not in ('pending_approval', 'paid') then
    raise exception 'Expense status must be pending_approval or paid.';
  end if;

  if v_status = 'paid' then
    if not (
      public.current_user_role() = 'CEO'::public.app_role
      or (
        public.current_user_role() = 'ADMIN'::public.app_role
        and public.has_permission('finance.release_money')
      )
    ) then
      raise exception 'Permission denied: CEO or finance.release_money required to record a paid equipment purchase.';
    end if;
    if p_payment_method is null then
      raise exception 'Select a payment method when recording a paid equipment purchase.';
    end if;
  end if;

  select * into v_eq from public.equipment_assets where id = p_equipment_id for update;
  if not found then
    raise exception 'Equipment asset not found.';
  end if;

  if v_eq.purchase_transaction_id is not null then
    select * into v_existing from public.financial_transactions where id = v_eq.purchase_transaction_id for update;
    if found and v_existing.status <> 'voided'::public.transaction_status then
      if v_status = 'paid' and v_existing.status in ('draft', 'pending_approval', 'approved', 'authorised') then
        v_amount := round(coalesce(nullif(p_amount_ngn, 0), v_existing.amount_ngn, v_eq.purchase_cost_ngn, 0), 2);
        v_date := coalesce(p_transaction_date, v_existing.transaction_date, v_eq.purchase_date, (now() at time zone 'Africa/Lagos')::date);

        update public.financial_transactions
           set status = 'paid'::public.transaction_status,
               amount_ngn = v_amount,
               transaction_date = v_date,
               payment_method = p_payment_method,
               payment_reference = nullif(trim(coalesce(p_payment_reference, '')), ''),
               project_id = coalesce(p_project_id, project_id, v_eq.current_project_id),
               equipment_id = v_eq.id,
               source_module = 'equipment_purchase',
               source_ref_code = left(v_eq.asset_code, 120),
               source_record_id = v_eq.id,
               paid_by = auth.uid(),
               paid_at = now(),
               paid_date = v_date,
               payment_note = nullif(trim(coalesce(p_note, '')), '')
         where id = v_existing.id
         returning * into v_tx;

        insert into public.finance_history (entity_type, entity_id, actor_id, actor_role, action, from_status, to_status, note)
        values (
          'transaction', v_tx.id, auth.uid(), public.current_user_role(),
          'equipment_purchase_paid', v_existing.status::text, 'paid',
          'Settled purchase for ' || v_eq.asset_code
        );

        return jsonb_build_object(
          'asset_code', v_eq.asset_code,
          'transaction_id', v_tx.id,
          'tx_code', v_tx.tx_code,
          'status', v_tx.status,
          'amount_ngn', v_tx.amount_ngn
        );
      end if;

      raise exception 'Equipment purchase is already recorded in Finance (%).', v_existing.tx_code;
    end if;
  end if;

  v_amount := round(coalesce(nullif(p_amount_ngn, 0), v_eq.purchase_cost_ngn, 0), 2);
  if v_amount <= 0 then
    raise exception 'Purchase amount must be greater than zero.';
  end if;

  v_date := coalesce(p_transaction_date, v_eq.purchase_date, (now() at time zone 'Africa/Lagos')::date);

  if v_eq.vendor_id is not null then
    select name into v_counterparty from public.vendors where id = v_eq.vendor_id;
  end if;
  v_counterparty := coalesce(
    nullif(trim(coalesce(v_counterparty, '')), ''),
    nullif(trim(coalesce(v_eq.make, '')), ''),
    'Equipment Supplier'
  );

  insert into public.financial_transactions (
    direction, status, category, title, description, amount_ngn, transaction_date,
    counterparty, payment_method, payment_reference,
    project_id, equipment_id,
    source_module, source_ref_code, source_record_id,
    created_by, prepared_at,
    paid_by, paid_at, paid_date, payment_note
  ) values (
    'expense'::public.transaction_direction,
    v_status::public.transaction_status,
    'Equipment & Fuel',
    left('Equipment Purchase — ' || v_eq.name || ' (' || v_eq.asset_code || ')', 160),
    coalesce(
      nullif(trim(coalesce(p_note, '')), ''),
      'Capital purchase of ' || v_eq.name ||
        case when nullif(trim(coalesce(v_eq.make, '')), '') is not null then ' / ' || trim(v_eq.make) else '' end ||
        case when nullif(trim(coalesce(v_eq.model, '')), '') is not null then ' ' || trim(v_eq.model) else '' end
    ),
    v_amount,
    v_date,
    left(v_counterparty, 160),
    case when v_status = 'paid' then p_payment_method else null end,
    case when v_status = 'paid' then nullif(trim(coalesce(p_payment_reference, '')), '') else null end,
    coalesce(p_project_id, v_eq.current_project_id),
    v_eq.id,
    'equipment_purchase',
    left(v_eq.asset_code, 120),
    v_eq.id,
    auth.uid(),
    now(),
    case when v_status = 'paid' then auth.uid() else null end,
    case when v_status = 'paid' then now() else null end,
    case when v_status = 'paid' then v_date else null end,
    case when v_status = 'paid' then nullif(trim(coalesce(p_note, '')), '') else null end
  ) returning * into v_tx;

  perform set_config('app.trusted_equipment_rpc', 'on', true);

  update public.equipment_assets
     set purchase_transaction_id = v_tx.id,
         purchase_cost_ngn = case when purchase_cost_ngn <= 0 then v_amount else purchase_cost_ngn end,
         purchase_date = coalesce(purchase_date, v_date)
   where id = v_eq.id;

  perform set_config('app.trusted_equipment_rpc', v_prev, true);

  insert into public.finance_history (entity_type, entity_id, actor_id, actor_role, action, from_status, to_status, note)
  values (
    'transaction', v_tx.id, auth.uid(), public.current_user_role(),
    'recorded_equipment_purchase', null, v_status,
    'Equipment purchase: ' || v_eq.asset_code || ' — ' || v_eq.name
  );

  insert into public.equipment_history (equipment_id, event_type, summary, metadata, actor_id)
  values (
    v_eq.id,
    'purchase_expense_recorded',
    'Recorded equipment purchase expense ' || v_tx.tx_code || ' (' || v_status || ', NGN ' || v_amount::text || ').',
    jsonb_build_object('transaction_id', v_tx.id, 'tx_code', v_tx.tx_code, 'status', v_status, 'amount_ngn', v_amount),
    auth.uid()
  );

  return jsonb_build_object(
    'asset_code', v_eq.asset_code,
    'transaction_id', v_tx.id,
    'tx_code', v_tx.tx_code,
    'status', v_tx.status,
    'amount_ngn', v_tx.amount_ngn
  );
end;
$$;

-- 9. NEW RPC: Record or settle a Maintenance Expense immediately (even while In Progress)
create or replace function public.record_maintenance_expense(
  p_log_id uuid,
  p_amount_ngn numeric default null,
  p_expense_status text default 'pending_approval',
  p_transaction_date date default null,
  p_payment_method public.payment_method default null,
  p_payment_reference text default null,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.trusted_equipment_rpc', true), '');
  v_log public.equipment_maintenance_logs%rowtype;
  v_eq public.equipment_assets%rowtype;
  v_existing public.financial_transactions%rowtype;
  v_tx public.financial_transactions%rowtype;
  v_status text := lower(trim(coalesce(p_expense_status, 'pending_approval')));
  v_amount numeric(14,2);
  v_date date;
  v_counterparty text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  if not public.has_equipment_perm() then
    raise exception 'Permission denied: equipment.manage required.';
  end if;
  if v_status not in ('pending_approval', 'paid') then
    raise exception 'Expense status must be pending_approval or paid.';
  end if;

  if v_status = 'paid' then
    if not (
      public.current_user_role() = 'CEO'::public.app_role
      or (
        public.current_user_role() = 'ADMIN'::public.app_role
        and public.has_permission('finance.release_money')
      )
    ) then
      raise exception 'Permission denied: CEO or finance.release_money required to record a paid maintenance expense.';
    end if;
    if p_payment_method is null then
      raise exception 'Select a payment method when recording a paid maintenance expense.';
    end if;
  end if;

  select * into v_log from public.equipment_maintenance_logs where id = p_log_id for update;
  if not found then raise exception 'Maintenance log not found.'; end if;
  if v_log.status = 'cancelled' then
    raise exception 'Cannot record an expense on a cancelled maintenance log.';
  end if;

  select * into v_eq from public.equipment_assets where id = v_log.equipment_id for update;

  v_amount := round(
    coalesce(nullif(p_amount_ngn, 0), nullif(v_log.actual_cost_ngn, 0), nullif(v_log.estimated_cost_ngn, 0), 0),
    2
  );
  if v_amount <= 0 then
    raise exception 'Maintenance expense amount must be greater than zero.';
  end if;

  v_date := coalesce(p_transaction_date, v_log.completed_date, v_log.started_date, v_log.scheduled_date, (now() at time zone 'Africa/Lagos')::date);

  if v_log.transaction_id is not null then
    select * into v_existing from public.financial_transactions where id = v_log.transaction_id for update;
    if found and v_existing.status <> 'voided'::public.transaction_status then
      if v_status = 'paid' and v_existing.status in ('draft', 'pending_approval', 'approved', 'authorised') then
        update public.financial_transactions
           set status = 'paid'::public.transaction_status,
               amount_ngn = v_amount,
               transaction_date = v_date,
               payment_method = p_payment_method,
               payment_reference = nullif(trim(coalesce(p_payment_reference, v_log.invoice_reference, '')), ''),
               equipment_id = v_eq.id,
               source_module = 'equipment_maintenance',
               source_ref_code = left(v_log.maintenance_code, 120),
               source_record_id = v_log.id,
               paid_by = auth.uid(),
               paid_at = now(),
               paid_date = v_date,
               payment_note = nullif(trim(coalesce(p_note, '')), '')
         where id = v_existing.id
         returning * into v_tx;

        perform set_config('app.trusted_equipment_rpc', 'on', true);
        update public.equipment_maintenance_logs
           set actual_cost_ngn = v_amount
         where id = v_log.id;
        perform set_config('app.trusted_equipment_rpc', v_prev, true);

        insert into public.finance_history (entity_type, entity_id, actor_id, actor_role, action, from_status, to_status, note)
        values (
          'transaction', v_tx.id, auth.uid(), public.current_user_role(),
          'maintenance_expense_paid', v_existing.status::text, 'paid',
          'Settled maintenance ' || v_log.maintenance_code
        );

        return jsonb_build_object(
          'maintenance_code', v_log.maintenance_code,
          'transaction_id', v_tx.id,
          'tx_code', v_tx.tx_code,
          'status', v_tx.status,
          'amount_ngn', v_tx.amount_ngn
        );
      end if;

      raise exception 'Maintenance log is already linked to Finance transaction %.', v_existing.tx_code;
    end if;
  end if;

  if v_log.vendor_id is not null then
    select name into v_counterparty from public.vendors where id = v_log.vendor_id;
  end if;
  v_counterparty := coalesce(
    nullif(trim(coalesce(v_counterparty, '')), ''),
    nullif(trim(coalesce(v_log.technician_name, '')), ''),
    'Maintenance Workshop'
  );

  insert into public.financial_transactions (
    direction, status, category, title, description, amount_ngn, transaction_date,
    counterparty, payment_method, payment_reference,
    project_id, equipment_id,
    source_module, source_ref_code, source_record_id,
    created_by, prepared_at,
    paid_by, paid_at, paid_date, payment_note
  ) values (
    'expense'::public.transaction_direction,
    v_status::public.transaction_status,
    'Equipment & Fuel',
    left('Equipment Maintenance — ' || v_log.maintenance_code || ' (' || v_eq.asset_code || ')', 160),
    v_log.title,
    v_amount,
    v_date,
    left(v_counterparty, 160),
    case when v_status = 'paid' then p_payment_method else null end,
    case when v_status = 'paid' then nullif(trim(coalesce(p_payment_reference, v_log.invoice_reference, '')), '') else null end,
    v_eq.current_project_id,
    v_eq.id,
    'equipment_maintenance',
    left(v_log.maintenance_code, 120),
    v_log.id,
    auth.uid(),
    now(),
    case when v_status = 'paid' then auth.uid() else null end,
    case when v_status = 'paid' then now() else null end,
    case when v_status = 'paid' then v_date else null end,
    case when v_status = 'paid' then nullif(trim(coalesce(p_note, '')), '') else null end
  ) returning * into v_tx;

  perform set_config('app.trusted_equipment_rpc', 'on', true);
  update public.equipment_maintenance_logs
     set transaction_id = v_tx.id,
         actual_cost_ngn = case when v_status = 'paid' or actual_cost_ngn <= 0 then v_amount else actual_cost_ngn end
   where id = v_log.id;
  perform set_config('app.trusted_equipment_rpc', v_prev, true);

  insert into public.finance_history (entity_type, entity_id, actor_id, actor_role, action, from_status, to_status, note)
  values (
    'transaction', v_tx.id, auth.uid(), public.current_user_role(),
    'recorded_maintenance_expense', null, v_status,
    'Maintenance ' || v_log.maintenance_code || ' (' || v_eq.asset_code || ')'
  );

  insert into public.equipment_history (equipment_id, event_type, summary, metadata, actor_id)
  values (
    v_eq.id,
    'maintenance_expense_recorded',
    'Recorded maintenance expense ' || v_tx.tx_code || ' (' || v_status || ', NGN ' || v_amount::text || ') for ' || v_log.maintenance_code || '.',
    jsonb_build_object('maintenance_id', v_log.id, 'transaction_id', v_tx.id, 'tx_code', v_tx.tx_code, 'status', v_status, 'amount_ngn', v_amount),
    auth.uid()
  );

  return jsonb_build_object(
    'maintenance_code', v_log.maintenance_code,
    'transaction_id', v_tx.id,
    'tx_code', v_tx.tx_code,
    'status', v_tx.status,
    'amount_ngn', v_tx.amount_ngn
  );
end;
$$;

-- 10. Upgrade create_maintenance_log (drop old 10-arg signature first to avoid overload ambiguity)
drop function if exists public.create_maintenance_log(
  uuid, public.maintenance_type, text, text, uuid, text, date, numeric, boolean, text
);

create or replace function public.create_maintenance_log(
  p_equipment_id uuid,
  p_maintenance_type public.maintenance_type,
  p_title text,
  p_description text default null,
  p_vendor_id uuid default null,
  p_technician_name text default null,
  p_scheduled_date date default null,
  p_estimated_cost_ngn numeric default 0,
  p_start_immediately boolean default false,
  p_notes text default null,
  p_record_expense boolean default false,
  p_expense_status text default 'pending_approval',
  p_payment_method public.payment_method default null,
  p_payment_reference text default null
)
returns public.equipment_maintenance_logs
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.trusted_equipment_rpc', true), '');
  v_eq public.equipment_assets%rowtype;
  v_log public.equipment_maintenance_logs%rowtype;
  v_tx public.financial_transactions%rowtype;
  v_today date := (now() at time zone 'Africa/Lagos')::date;
  v_title text := trim(coalesce(p_title, ''));
  v_status public.maintenance_status;
  v_exp_status text := lower(trim(coalesce(p_expense_status, 'pending_approval')));
  v_est numeric(14,2) := round(coalesce(p_estimated_cost_ngn, 0), 2);
  v_counterparty text;
begin
  if not public.has_equipment_perm() then
    raise exception 'Permission denied: equipment.manage required.';
  end if;
  if length(v_title) < 3 then
    raise exception 'Maintenance title must be at least 3 characters.';
  end if;
  if v_est < 0 then
    raise exception 'Estimated cost cannot be negative.';
  end if;

  if coalesce(p_record_expense, false) then
    if v_est <= 0 then
      raise exception 'Enter an estimated cost greater than zero to record an expense in Finance.';
    end if;
    if v_exp_status not in ('pending_approval', 'paid') then
      raise exception 'Expense status must be pending_approval or paid.';
    end if;
    if v_exp_status = 'paid' then
      if not (
        public.current_user_role() = 'CEO'::public.app_role
        or (
          public.current_user_role() = 'ADMIN'::public.app_role
          and public.has_permission('finance.release_money')
        )
      ) then
        raise exception 'Permission denied: CEO or finance.release_money required to record a paid maintenance expense.';
      end if;
      if p_payment_method is null then
        raise exception 'Select a payment method when recording a paid maintenance expense.';
      end if;
    end if;
  end if;

  select * into v_eq from public.equipment_assets where id = p_equipment_id for update;
  if not found then raise exception 'Equipment asset not found.'; end if;
  if v_eq.status = 'disposed' then
    raise exception 'Cannot schedule maintenance for a disposed asset.';
  end if;

  if coalesce(p_start_immediately, false) then
    if v_eq.status = 'assigned' then
      raise exception 'Check in the equipment from site before starting maintenance.';
    end if;
    v_status := 'in_progress';
  else
    v_status := 'scheduled';
  end if;

  perform set_config('app.trusted_equipment_rpc', 'on', true);

  insert into public.equipment_maintenance_logs (
    equipment_id, maintenance_type, status, title, description,
    vendor_id, technician_name, scheduled_date, started_date,
    estimated_cost_ngn, notes, created_by
  ) values (
    p_equipment_id, p_maintenance_type, v_status, v_title,
    nullif(trim(coalesce(p_description, '')), ''),
    p_vendor_id,
    nullif(trim(coalesce(p_technician_name, '')), ''),
    coalesce(p_scheduled_date, v_today),
    case when v_status = 'in_progress' then v_today else null end,
    v_est,
    nullif(trim(coalesce(p_notes, '')), ''),
    auth.uid()
  ) returning * into v_log;

  if coalesce(p_record_expense, false) then
    if p_vendor_id is not null then
      select name into v_counterparty from public.vendors where id = p_vendor_id;
    end if;
    v_counterparty := coalesce(
      nullif(trim(coalesce(v_counterparty, '')), ''),
      nullif(trim(coalesce(p_technician_name, '')), ''),
      'Maintenance Workshop'
    );

    insert into public.financial_transactions (
      direction, status, category, title, description, amount_ngn, transaction_date,
      counterparty, payment_method, payment_reference,
      project_id, equipment_id,
      source_module, source_ref_code, source_record_id,
      created_by, prepared_at,
      paid_by, paid_at, paid_date, payment_note
    ) values (
      'expense'::public.transaction_direction,
      v_exp_status::public.transaction_status,
      'Equipment & Fuel',
      left('Equipment Maintenance — ' || v_log.maintenance_code || ' (' || v_eq.asset_code || ')', 160),
      v_title,
      v_est,
      coalesce(p_scheduled_date, v_today),
      left(v_counterparty, 160),
      case when v_exp_status = 'paid' then p_payment_method else null end,
      case when v_exp_status = 'paid' then nullif(trim(coalesce(p_payment_reference, '')), '') else null end,
      v_eq.current_project_id,
      v_eq.id,
      'equipment_maintenance',
      left(v_log.maintenance_code, 120),
      v_log.id,
      auth.uid(),
      now(),
      case when v_exp_status = 'paid' then auth.uid() else null end,
      case when v_exp_status = 'paid' then now() else null end,
      case when v_exp_status = 'paid' then coalesce(p_scheduled_date, v_today) else null end,
      case when v_exp_status = 'paid' then nullif(trim(coalesce(p_notes, '')), '') else null end
    ) returning * into v_tx;

    update public.equipment_maintenance_logs
       set transaction_id = v_tx.id,
           actual_cost_ngn = case when v_exp_status = 'paid' then v_est else actual_cost_ngn end
     where id = v_log.id
     returning * into v_log;

    insert into public.finance_history (entity_type, entity_id, actor_id, actor_role, action, from_status, to_status, note)
    values (
      'transaction', v_tx.id, auth.uid(), public.current_user_role(),
      'recorded_maintenance_expense', null, v_exp_status,
      'Auto-logged from ' || v_log.maintenance_code
    );
  end if;

  if v_status = 'in_progress' and v_eq.status in ('available', 'out_of_service') then
    update public.equipment_assets
       set status = 'in_maintenance'
     where id = p_equipment_id;
  end if;

  perform set_config('app.trusted_equipment_rpc', v_prev, true);

  insert into public.equipment_history (equipment_id, event_type, summary, metadata, actor_id)
  values (
    p_equipment_id,
    'maintenance_logged',
    'Logged ' || v_log.maintenance_code || ' (' || v_status::text || '): ' || v_title ||
      case when v_tx.tx_code is not null then ' — Finance ' || v_tx.tx_code || ' (' || v_exp_status || ')' else '' end,
    jsonb_build_object(
      'maintenance_id', v_log.id,
      'type', p_maintenance_type,
      'status', v_status,
      'transaction_id', v_tx.id,
      'tx_code', v_tx.tx_code
    ),
    auth.uid()
  );

  return v_log;
end;
$$;

-- 11. Upgrade complete_maintenance_log (stamps parent tags + settles existing pending tx cleanly)
create or replace function public.complete_maintenance_log(
  p_log_id uuid,
  p_completed_date date default null,
  p_meter_at_service numeric default null,
  p_next_service_due_date date default null,
  p_next_service_due_meter numeric default null,
  p_actual_cost_ngn numeric default 0,
  p_downtime_hours numeric default 0,
  p_parts_replaced text default null,
  p_invoice_reference text default null,
  p_new_condition public.equipment_condition default null,
  p_restore_available boolean default true,
  p_notes text default null,
  p_record_expense boolean default false,
  p_payment_method public.payment_method default null,
  p_payment_reference text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.trusted_equipment_rpc', true), '');
  v_log public.equipment_maintenance_logs%rowtype;
  v_eq public.equipment_assets%rowtype;
  v_existing public.financial_transactions%rowtype;
  v_tx public.financial_transactions%rowtype;
  v_date date := coalesce(p_completed_date, (now() at time zone 'Africa/Lagos')::date);
  v_cost numeric(14,2) := round(greatest(coalesce(p_actual_cost_ngn, 0), 0), 2);
  v_downtime numeric(10,2) := round(greatest(coalesce(p_downtime_hours, 0), 0), 2);
  v_meter numeric(14,2) := null;
  v_counterparty text := null;
  v_tx_id uuid := null;
  v_tx_code text := null;
  v_has_other_active boolean := false;
  v_next_status public.equipment_status;
begin
  if not public.has_equipment_perm() then
    raise exception 'Permission denied: equipment.manage required.';
  end if;

  select * into v_log from public.equipment_maintenance_logs where id = p_log_id for update;
  if not found then raise exception 'Maintenance log not found.'; end if;
  if v_log.status not in ('scheduled', 'in_progress') then
    raise exception 'Only scheduled or in-progress maintenance logs can be completed.';
  end if;

  select * into v_eq from public.equipment_assets where id = v_log.equipment_id for update;

  if v_eq.meter_unit <> 'none' and p_meter_at_service is not null then
    v_meter := round(p_meter_at_service, 2);
    if v_meter < v_eq.meter_reading then
      raise exception 'Service meter (%) cannot be lower than current reading (%).', v_meter, v_eq.meter_reading;
    end if;
  elsif v_eq.meter_unit <> 'none' then
    v_meter := v_eq.meter_reading;
  end if;

  if coalesce(p_record_expense, false) then
    if not (
      public.current_user_role() = 'CEO'::public.app_role
      or (
        public.current_user_role() = 'ADMIN'::public.app_role
        and public.has_permission('finance.release_money')
      )
    ) then
      raise exception 'Permission denied: CEO or finance.release_money required to record a paid maintenance expense.';
    end if;

    if v_cost <= 0 then
      raise exception 'Actual cost must be greater than zero to record a Finance expense.';
    end if;

    if p_payment_method is null then
      raise exception 'Select a payment method to record a Finance expense.';
    end if;

    if v_log.transaction_id is not null then
      select * into v_existing from public.financial_transactions where id = v_log.transaction_id for update;
      if found and v_existing.status = 'paid'::public.transaction_status then
        raise exception 'This maintenance log is already paid in Finance (%).', v_existing.tx_code;
      elsif found and v_existing.status in ('draft', 'pending_approval', 'approved', 'authorised') then
        update public.financial_transactions
           set status = 'paid'::public.transaction_status,
               amount_ngn = v_cost,
               transaction_date = v_date,
               payment_method = p_payment_method,
               payment_reference = nullif(trim(coalesce(p_payment_reference, p_invoice_reference, v_log.invoice_reference, '')), ''),
               project_id = coalesce(project_id, v_eq.current_project_id),
               equipment_id = v_eq.id,
               source_module = 'equipment_maintenance',
               source_ref_code = left(v_log.maintenance_code, 120),
               source_record_id = v_log.id,
               paid_by = auth.uid(),
               paid_at = now(),
               paid_date = v_date,
               payment_note = nullif(trim(coalesce(p_notes, '')), '')
         where id = v_existing.id
         returning * into v_tx;

        v_tx_id := v_tx.id;
        v_tx_code := v_tx.tx_code;

        insert into public.finance_history (entity_type, entity_id, actor_id, actor_role, action, from_status, to_status, note)
        values (
          'transaction', v_tx.id, auth.uid(), public.current_user_role(),
          'maintenance_expense_paid', v_existing.status::text, 'paid',
          'Settled on completion of ' || v_log.maintenance_code
        );
      end if;
    end if;

    if v_tx_id is null then
      if v_log.vendor_id is not null then
        select name into v_counterparty from public.vendors where id = v_log.vendor_id;
      end if;
      v_counterparty := coalesce(
        nullif(trim(coalesce(v_counterparty, '')), ''),
        nullif(trim(coalesce(v_log.technician_name, '')), ''),
        'Maintenance Workshop'
      );

      insert into public.financial_transactions (
        direction, status, category, title, description, amount_ngn, transaction_date,
        counterparty, payment_method, payment_reference,
        project_id, equipment_id,
        source_module, source_ref_code, source_record_id,
        created_by, paid_by, paid_at, paid_date, payment_note
      ) values (
        'expense', 'paid', 'Equipment & Fuel',
        left('Equipment Maintenance — ' || v_log.maintenance_code || ' (' || v_eq.asset_code || ')', 160),
        v_log.title,
        v_cost,
        v_date,
        left(v_counterparty, 160),
        p_payment_method,
        nullif(trim(coalesce(p_payment_reference, p_invoice_reference, '')), ''),
        v_eq.current_project_id,
        v_eq.id,
        'equipment_maintenance',
        left(v_log.maintenance_code, 120),
        v_log.id,
        auth.uid(),
        auth.uid(),
        now(),
        v_date,
        nullif(trim(coalesce(p_notes, '')), '')
      ) returning * into v_tx;

      v_tx_id := v_tx.id;
      v_tx_code := v_tx.tx_code;

      insert into public.finance_history (entity_type, entity_id, actor_id, actor_role, action, from_status, to_status, note)
      values (
        'transaction', v_tx.id, auth.uid(), public.current_user_role(),
        'recorded_maintenance_expense', null, 'paid',
        'Recorded on completion of ' || v_log.maintenance_code
      );
    end if;
  end if;

  select exists (
    select 1 from public.equipment_maintenance_logs
     where equipment_id = v_eq.id
       and status = 'in_progress'
       and id <> p_log_id
  ) into v_has_other_active;

  v_next_status := v_eq.status;
  if coalesce(p_restore_available, true)
     and not v_has_other_active
     and v_eq.status in ('in_maintenance', 'out_of_service') then
    v_next_status := 'available';
  end if;

  perform set_config('app.trusted_equipment_rpc', 'on', true);

  update public.equipment_maintenance_logs
     set status = 'completed',
         started_date = coalesce(started_date, v_date),
         completed_date = v_date,
         meter_at_service = v_meter,
         next_service_due_date = p_next_service_due_date,
         next_service_due_meter = case
           when p_next_service_due_meter is not null then round(p_next_service_due_meter, 2)
           else next_service_due_meter
         end,
         actual_cost_ngn = v_cost,
         downtime_hours = v_downtime,
         parts_replaced = nullif(trim(coalesce(p_parts_replaced, '')), ''),
         invoice_reference = coalesce(nullif(trim(coalesce(p_invoice_reference, '')), ''), invoice_reference),
         transaction_id = coalesce(v_tx_id, transaction_id),
         notes = coalesce(nullif(trim(coalesce(p_notes, '')), ''), notes),
         completed_by = auth.uid()
   where id = p_log_id
   returning * into v_log;

  update public.equipment_assets
     set status = v_next_status,
         condition = coalesce(p_new_condition, condition),
         meter_reading = greatest(meter_reading, coalesce(v_meter, meter_reading)),
         last_service_date = case
           when last_service_date is null or v_date >= last_service_date then v_date
           else last_service_date
         end,
         last_service_meter = case
           when v_meter is not null then greatest(coalesce(last_service_meter, 0), v_meter)
           else last_service_meter
         end,
         next_service_due_date = coalesce(p_next_service_due_date, next_service_due_date),
         next_service_due_meter = case
           when p_next_service_due_meter is not null then round(p_next_service_due_meter, 2)
           else next_service_due_meter
         end
   where id = v_eq.id;

  perform set_config('app.trusted_equipment_rpc', v_prev, true);

  insert into public.equipment_history (equipment_id, event_type, summary, metadata, actor_id)
  values (
    v_eq.id,
    'maintenance_completed',
    'Completed ' || v_log.maintenance_code || ' (cost NGN ' || v_cost::text || ')' ||
      case when v_tx_code is not null then ', Finance expense ' || v_tx_code else '' end || '.',
    jsonb_build_object(
      'maintenance_id', v_log.id,
      'actual_cost_ngn', v_cost,
      'transaction_id', v_tx_id,
      'tx_code', v_tx_code,
      'next_status', v_next_status
    ),
    auth.uid()
  );

  return jsonb_build_object(
    'maintenance_code', v_log.maintenance_code,
    'transaction_id', v_tx_id,
    'tx_code', v_tx_code,
    'asset_status', v_next_status
  );
end;
$$;

-- 12. Upgrade cancel_maintenance_log (voids unpaid tx cleanly if permitted; blocks paid)
create or replace function public.cancel_maintenance_log(
  p_log_id uuid,
  p_reason text
)
returns public.equipment_maintenance_logs
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.trusted_equipment_rpc', true), '');
  v_log public.equipment_maintenance_logs%rowtype;
  v_eq public.equipment_assets%rowtype;
  v_tx public.financial_transactions%rowtype;
  v_has_other_active boolean := false;
  v_reason text := trim(coalesce(p_reason, ''));
begin
  if not public.has_equipment_perm() then
    raise exception 'Permission denied: equipment.manage required.';
  end if;
  if length(v_reason) < 3 then
    raise exception 'Provide a cancellation reason (at least 3 characters).';
  end if;

  select * into v_log from public.equipment_maintenance_logs where id = p_log_id for update;
  if not found then raise exception 'Maintenance log not found.'; end if;
  if v_log.status in ('completed', 'cancelled') then
    raise exception 'Completed or already cancelled maintenance logs cannot be cancelled.';
  end if;

  if v_log.transaction_id is not null then
    select * into v_tx from public.financial_transactions where id = v_log.transaction_id for update;
    if found and v_tx.status = 'paid'::public.transaction_status then
      raise exception 'Cannot cancel a maintenance log linked to a paid Finance expense (%). Void it in Finance first.', v_tx.tx_code;
    elsif found and v_tx.status <> 'voided'::public.transaction_status then
      if not public.has_finance_perm('finance.manage_transactions') then
        raise exception 'Open Finance expense (%) is linked. Ask Finance or CEO to void it first.', v_tx.tx_code;
      end if;
      update public.financial_transactions
         set status = 'voided'::public.transaction_status,
             voided_by = auth.uid(),
             voided_at = now(),
             void_reason = left('Maintenance cancelled: ' || v_reason, 500)
       where id = v_tx.id;

      insert into public.finance_history (entity_type, entity_id, actor_id, actor_role, action, from_status, to_status, note)
      values (
        'transaction', v_tx.id, auth.uid(), public.current_user_role(),
        'voided_from_maintenance_cancel', v_tx.status::text, 'voided',
        'Cancelled ' || v_log.maintenance_code || ': ' || v_reason
      );
    end if;
  end if;

  select * into v_eq from public.equipment_assets where id = v_log.equipment_id for update;

  select exists (
    select 1 from public.equipment_maintenance_logs
     where equipment_id = v_eq.id
       and status = 'in_progress'
       and id <> p_log_id
  ) into v_has_other_active;

  perform set_config('app.trusted_equipment_rpc', 'on', true);

  update public.equipment_maintenance_logs
     set status = 'cancelled',
         notes = trim(coalesce(notes || E'\n', '') || 'Cancelled: ' || v_reason)
   where id = p_log_id
   returning * into v_log;

  if not v_has_other_active and v_eq.status = 'in_maintenance' then
    update public.equipment_assets
       set status = 'available'
     where id = v_eq.id;
  end if;

  perform set_config('app.trusted_equipment_rpc', v_prev, true);

  insert into public.equipment_history (equipment_id, event_type, summary, metadata, actor_id)
  values (
    v_eq.id,
    'maintenance_cancelled',
    'Cancelled maintenance ' || v_log.maintenance_code || ': ' || v_reason,
    jsonb_build_object('maintenance_id', v_log.id, 'reason', v_reason),
    auth.uid()
  );

  return v_log;
end;
$$;

-- 13. Upgrade link_transaction_to_maintenance to stamp parent tags & equipment_id
create or replace function public.link_transaction_to_maintenance(
  p_log_id uuid,
  p_transaction_id uuid,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.trusted_equipment_rpc', true), '');
  v_log public.equipment_maintenance_logs%rowtype;
  v_tx public.financial_transactions%rowtype;
  v_po_linked boolean := false;
begin
  if public.current_user_role() <> 'CEO'::public.app_role then
    raise exception 'Only the CEO can link an existing Finance expense to a maintenance log.';
  end if;

  select * into v_log from public.equipment_maintenance_logs where id = p_log_id for update;
  if not found then raise exception 'Maintenance log not found.'; end if;
  if v_log.status = 'cancelled' then
    raise exception 'Cannot link an expense to a cancelled maintenance log.';
  end if;
  if v_log.transaction_id is not null then
    raise exception 'This maintenance log is already linked to a Finance expense.';
  end if;

  select * into v_tx from public.financial_transactions where id = p_transaction_id for update;
  if not found then raise exception 'Finance transaction not found.'; end if;
  if v_tx.direction <> 'expense' or v_tx.status <> 'paid' then
    raise exception 'Only settled (paid) EXPENSE transactions can be linked.';
  end if;

  if exists (
    select 1 from public.equipment_maintenance_logs where transaction_id = p_transaction_id
  ) then
    raise exception 'This transaction is already linked to another maintenance log.';
  end if;

  select exists (
    select 1 from public.purchase_order_payments
     where transaction_id = p_transaction_id and status = 'active'
  ) into v_po_linked;
  if v_po_linked then
    raise exception 'This transaction is already allocated to a Purchase Order.';
  end if;

  update public.financial_transactions
     set source_module = 'equipment_maintenance',
         source_ref_code = left(v_log.maintenance_code, 120),
         source_record_id = v_log.id,
         equipment_id = coalesce(equipment_id, v_log.equipment_id)
   where id = p_transaction_id;

  perform set_config('app.trusted_equipment_rpc', 'on', true);
  update public.equipment_maintenance_logs
     set transaction_id = p_transaction_id,
         actual_cost_ngn = case
           when actual_cost_ngn <= 0 then v_tx.amount_ngn
           else actual_cost_ngn
         end,
         notes = case
           when nullif(trim(coalesce(p_note, '')), '') is not null
             then trim(coalesce(notes || E'\n', '') || trim(p_note))
           else notes
         end
   where id = p_log_id
   returning * into v_log;
  perform set_config('app.trusted_equipment_rpc', v_prev, true);

  insert into public.equipment_history (equipment_id, event_type, summary, metadata, actor_id)
  values (
    v_log.equipment_id,
    'maintenance_tx_linked',
    'Linked expense ' || v_tx.tx_code || ' (NGN ' || v_tx.amount_ngn::text || ') to ' || v_log.maintenance_code || '.',
    jsonb_build_object('maintenance_id', v_log.id, 'transaction_id', v_tx.id, 'tx_code', v_tx.tx_code),
    auth.uid()
  );

  return jsonb_build_object(
    'maintenance_code', v_log.maintenance_code,
    'transaction_id', v_tx.id,
    'tx_code', v_tx.tx_code,
    'amount_ngn', v_tx.amount_ngn
  );
end;
$$;

-- 14. Upgrade checkout_equipment with optional mobilization/deployment expense recording
drop function if exists public.checkout_equipment(
  uuid, uuid, uuid, text, text, date, date, public.equipment_condition, numeric, text, text
);

create or replace function public.checkout_equipment(
  p_equipment_id uuid,
  p_project_id uuid default null,
  p_custodian_profile_id uuid default null,
  p_custodian_name text default null,
  p_site_location text default null,
  p_checked_out_date date default null,
  p_expected_return_date date default null,
  p_checkout_condition public.equipment_condition default null,
  p_checkout_meter numeric default null,
  p_purpose text default null,
  p_checkout_notes text default null,
  p_mobilization_cost_ngn numeric default 0,
  p_record_expense boolean default false,
  p_expense_status text default 'pending_approval',
  p_payment_method public.payment_method default null,
  p_payment_reference text default null
)
returns public.equipment_assignments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.trusted_equipment_rpc', true), '');
  v_eq public.equipment_assets%rowtype;
  v_asn public.equipment_assignments%rowtype;
  v_tx public.financial_transactions%rowtype;
  v_date date := coalesce(p_checked_out_date, (now() at time zone 'Africa/Lagos')::date);
  v_custodian_name text := nullif(trim(coalesce(p_custodian_name, '')), '');
  v_cond public.equipment_condition;
  v_meter numeric(14,2) := null;
  v_mob_cost numeric(14,2) := round(greatest(coalesce(p_mobilization_cost_ngn, 0), 0), 2);
  v_exp_status text := lower(trim(coalesce(p_expense_status, 'pending_approval')));
begin
  if not public.has_equipment_perm() then
    raise exception 'Permission denied: equipment.manage required.';
  end if;

  if coalesce(p_record_expense, false) then
    if v_mob_cost <= 0 then
      raise exception 'Mobilization cost must be greater than zero to record an expense in Finance.';
    end if;
    if v_exp_status not in ('pending_approval', 'paid') then
      raise exception 'Expense status must be pending_approval or paid.';
    end if;
    if v_exp_status = 'paid' then
      if not (
        public.current_user_role() = 'CEO'::public.app_role
        or (
          public.current_user_role() = 'ADMIN'::public.app_role
          and public.has_permission('finance.release_money')
        )
      ) then
        raise exception 'Permission denied: CEO or finance.release_money required to record a paid mobilization expense.';
      end if;
      if p_payment_method is null then
        raise exception 'Select a payment method when recording a paid mobilization expense.';
      end if;
    end if;
  end if;

  select * into v_eq from public.equipment_assets where id = p_equipment_id for update;
  if not found then raise exception 'Equipment asset not found.'; end if;
  if not v_eq.is_active then
    raise exception 'Cannot check out an inactive asset.';
  end if;
  if v_eq.status <> 'available' then
    raise exception 'Equipment "%" is currently % and cannot be checked out.', v_eq.asset_code, v_eq.status;
  end if;

  if p_custodian_profile_id is not null and v_custodian_name is null then
    select full_name into v_custodian_name from public.profiles where id = p_custodian_profile_id;
  end if;

  if p_project_id is null and p_custodian_profile_id is null and v_custodian_name is null then
    raise exception 'Select a project or specify a custodian when checking out equipment.';
  end if;

  if p_expected_return_date is not null and p_expected_return_date < v_date then
    raise exception 'Expected return date cannot be earlier than checkout date.';
  end if;

  v_cond := coalesce(p_checkout_condition, v_eq.condition);

  if v_eq.meter_unit <> 'none' and p_checkout_meter is not null then
    v_meter := round(p_checkout_meter, 2);
    if v_meter < v_eq.meter_reading then
      raise exception 'Checkout meter (%) cannot be lower than current reading (%).', v_meter, v_eq.meter_reading;
    end if;
  elsif v_eq.meter_unit <> 'none' then
    v_meter := v_eq.meter_reading;
  end if;

  perform set_config('app.trusted_equipment_rpc', 'on', true);

  insert into public.equipment_assignments (
    equipment_id, project_id, custodian_profile_id, custodian_name, site_location,
    checked_out_date, expected_return_date, checkout_condition, checkout_meter,
    purpose, checkout_notes, mobilization_cost_ngn, status, checked_out_by
  ) values (
    p_equipment_id, p_project_id, p_custodian_profile_id, v_custodian_name,
    nullif(trim(coalesce(p_site_location, '')), ''),
    v_date, p_expected_return_date, v_cond, v_meter,
    nullif(trim(coalesce(p_purpose, '')), ''),
    nullif(trim(coalesce(p_checkout_notes, '')), ''),
    v_mob_cost,
    'active', auth.uid()
  ) returning * into v_asn;

  if coalesce(p_record_expense, false) and v_mob_cost > 0 then
    insert into public.financial_transactions (
      direction, status, category, title, description, amount_ngn, transaction_date,
      counterparty, payment_method, payment_reference,
      project_id, equipment_id,
      source_module, source_ref_code, source_record_id,
      created_by, prepared_at,
      paid_by, paid_at, paid_date, payment_note
    ) values (
      'expense'::public.transaction_direction,
      v_exp_status::public.transaction_status,
      'Logistics & Transport',
      left('Equipment Mobilization — ' || v_eq.asset_code || ' (' || v_asn.assignment_code || ')', 160),
      coalesce(nullif(trim(coalesce(p_purpose, '')), ''), 'Mobilization to ' || coalesce(nullif(trim(coalesce(p_site_location, '')), ''), 'site')),
      v_mob_cost,
      v_date,
      left(coalesce(v_custodian_name, 'Logistics / Haulage'), 160),
      case when v_exp_status = 'paid' then p_payment_method else null end,
      case when v_exp_status = 'paid' then nullif(trim(coalesce(p_payment_reference, '')), '') else null end,
      p_project_id,
      v_eq.id,
      'equipment_assignment',
      left(v_asn.assignment_code, 120),
      v_asn.id,
      auth.uid(),
      now(),
      case when v_exp_status = 'paid' then auth.uid() else null end,
      case when v_exp_status = 'paid' then now() else null end,
      case when v_exp_status = 'paid' then v_date else null end,
      case when v_exp_status = 'paid' then nullif(trim(coalesce(p_checkout_notes, '')), '') else null end
    ) returning * into v_tx;

    update public.equipment_assignments
       set transaction_id = v_tx.id
     where id = v_asn.id
     returning * into v_asn;

    insert into public.finance_history (entity_type, entity_id, actor_id, actor_role, action, from_status, to_status, note)
    values (
      'transaction', v_tx.id, auth.uid(), public.current_user_role(),
      'recorded_equipment_mobilization', null, v_exp_status,
      'Checkout ' || v_asn.assignment_code
    );
  end if;

  update public.equipment_assets
     set status = 'assigned',
         condition = v_cond,
         current_project_id = p_project_id,
         assigned_to_profile_id = p_custodian_profile_id,
         meter_reading = greatest(meter_reading, coalesce(v_meter, meter_reading))
   where id = p_equipment_id;

  perform set_config('app.trusted_equipment_rpc', v_prev, true);

  insert into public.equipment_history (equipment_id, event_type, summary, metadata, actor_id)
  values (
    p_equipment_id,
    'checked_out',
    'Checked out ' || v_eq.asset_code || ' (' || v_asn.assignment_code || ')' ||
      case when v_custodian_name is not null then ' to ' || v_custodian_name else '' end ||
      case when v_tx.tx_code is not null then ' — Finance ' || v_tx.tx_code else '' end || '.',
    jsonb_build_object(
      'assignment_id', v_asn.id,
      'project_id', p_project_id,
      'checkout_meter', v_meter,
      'checkout_condition', v_cond,
      'mobilization_cost_ngn', v_mob_cost,
      'transaction_id', v_tx.id,
      'tx_code', v_tx.tx_code
    ),
    auth.uid()
  );

  return v_asn;
end;
$$;

-- 15. Explicit execution grants (Supabase client calls run as authenticated)
revoke all on function public.record_equipment_purchase_expense(uuid, numeric, text, date, public.payment_method, text, uuid, text) from public, anon;
grant execute on function public.record_equipment_purchase_expense(uuid, numeric, text, date, public.payment_method, text, uuid, text) to authenticated;

revoke all on function public.record_maintenance_expense(uuid, numeric, text, date, public.payment_method, text, text) from public, anon;
grant execute on function public.record_maintenance_expense(uuid, numeric, text, date, public.payment_method, text, text) to authenticated;

revoke all on function public.create_maintenance_log(uuid, public.maintenance_type, text, text, uuid, text, date, numeric, boolean, text, boolean, text, public.payment_method, text) from public, anon;
grant execute on function public.create_maintenance_log(uuid, public.maintenance_type, text, text, uuid, text, date, numeric, boolean, text, boolean, text, public.payment_method, text) to authenticated;

revoke all on function public.checkout_equipment(uuid, uuid, uuid, text, text, date, date, public.equipment_condition, numeric, text, text, numeric, boolean, text, public.payment_method, text) from public, anon;
grant execute on function public.checkout_equipment(uuid, uuid, uuid, text, text, date, date, public.equipment_condition, numeric, text, text, numeric, boolean, text, public.payment_method, text) to authenticated;

notify pgrst, 'reload schema';

commit;