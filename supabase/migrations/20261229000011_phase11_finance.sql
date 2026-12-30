-- Phase 11: Financial Management & Expense Requests
-- Strict CEO-default lock: ADMIN has NO access unless CEO toggles the specific
-- finance.* permission key(s) in user_permissions.
-- Strict payment separation: Approval != Authorisation != Release of Money.
-- All default dates & codes use Nigeria Time (Africa/Lagos, WAT / UTC+1).

-- 1. Enums
do $$
begin
  if not exists (
    select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
    where t.typname = 'transaction_direction' and n.nspname = 'public'
  ) then
    create type public.transaction_direction as enum ('income', 'expense');
  end if;

  if not exists (
    select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
    where t.typname = 'transaction_status' and n.nspname = 'public'
  ) then
    create type public.transaction_status as enum (
      'draft',
      'pending_approval',
      'approved',
      'authorised',
      'paid',
      'voided'
    );
  end if;

  if not exists (
    select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
    where t.typname = 'payment_method' and n.nspname = 'public'
  ) then
    create type public.payment_method as enum (
      'bank_transfer',
      'cash',
      'pos',
      'cheque',
      'card',
      'other'
    );
  end if;

  if not exists (
    select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
    where t.typname = 'expense_request_status' and n.nspname = 'public'
  ) then
    create type public.expense_request_status as enum (
      'draft',
      'submitted',
      'approved',
      'returned',
      'rejected',
      'paid',
      'cancelled'
    );
  end if;
end $$;

-- 2. updated_at helper
create or replace function public.set_finance_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- 3. Permission helper (CEO always true; SITE_SUPERVISOR always false; ADMIN checks override)
create or replace function public.has_finance_perm(p_key text)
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

revoke all on function public.has_finance_perm(text) from public;
grant execute on function public.has_finance_perm(text) to authenticated;

create or replace function public.can_view_finance_ledger()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.has_finance_perm('finance.view_dashboard')
    or public.has_finance_perm('finance.view_transactions')
    or public.has_finance_perm('finance.calculate')
    or public.has_finance_perm('finance.view_reports')
    or public.has_finance_perm('finance.prepare_transaction')
    or public.has_finance_perm('finance.record_expenses')
    or public.has_finance_perm('finance.record_transaction')
    or public.has_finance_perm('finance.manage_transactions')
    or public.has_finance_perm('finance.approve_payments')
    or public.has_finance_perm('finance.authorise_payments')
    or public.has_finance_perm('finance.release_money');
$$;

revoke all on function public.can_view_finance_ledger() from public;
grant execute on function public.can_view_finance_ledger() to authenticated;

-- 4. financial_transactions table
create table if not exists public.financial_transactions (
  id uuid primary key default gen_random_uuid(),
  tx_code text not null unique default (
    'TXN-' || to_char(now() at time zone 'Africa/Lagos', 'YYYYMMDD') || '-' ||
    upper(substring(replace(gen_random_uuid()::text, '-', '') from 1 for 6))
  ),
  direction public.transaction_direction not null,
  status public.transaction_status not null default 'draft',
  category text not null check (char_length(trim(category)) between 2 and 80),
  title text not null check (char_length(trim(title)) between 3 and 160),
  description text,
  amount_ngn numeric(16, 2) not null check (amount_ngn > 0),
  transaction_date date not null default ((now() at time zone 'Africa/Lagos')::date),
  counterparty text check (counterparty is null or char_length(counterparty) <= 160),
  payment_method public.payment_method,
  payment_reference text check (payment_reference is null or char_length(payment_reference) <= 120),
  project_id uuid references public.projects (id) on delete set null,
  department_id uuid references public.departments (id) on delete set null,
  expense_request_id uuid unique,
  receipt_path text,
  receipt_name text,
  created_by uuid not null references public.profiles (id) on delete restrict,
  prepared_at timestamptz,
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  approval_note text,
  authorised_by uuid references public.profiles (id) on delete set null,
  authorised_at timestamptz,
  authorisation_note text,
  paid_by uuid references public.profiles (id) on delete set null,
  paid_at timestamptz,
  paid_date date,
  payment_note text,
  voided_by uuid references public.profiles (id) on delete set null,
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_fin_tx_date_status
  on public.financial_transactions (transaction_date desc, status, created_at desc);
create index if not exists idx_fin_tx_project_id
  on public.financial_transactions (project_id)
  where project_id is not null;

drop trigger if exists trg_fin_tx_updated_at on public.financial_transactions;
create trigger trg_fin_tx_updated_at
  before update on public.financial_transactions
  for each row execute function public.set_finance_updated_at();

-- 5. expense_requests table
create table if not exists public.expense_requests (
  id uuid primary key default gen_random_uuid(),
  request_code text not null unique default (
    'EXP-' || to_char(now() at time zone 'Africa/Lagos', 'YYYYMMDD') || '-' ||
    upper(substring(replace(gen_random_uuid()::text, '-', '') from 1 for 6))
  ),
  title text not null check (char_length(trim(title)) between 3 and 160),
  category text not null check (char_length(trim(category)) between 2 and 80),
  description text not null check (char_length(trim(description)) between 5 and 3000),
  amount_ngn numeric(16, 2) not null check (amount_ngn > 0),
  approved_amount_ngn numeric(16, 2) check (approved_amount_ngn is null or approved_amount_ngn > 0),
  needed_by_date date not null default ((now() at time zone 'Africa/Lagos')::date),
  project_id uuid references public.projects (id) on delete set null,
  assignment_id uuid references public.work_assignments (id) on delete set null,
  department_id uuid references public.departments (id) on delete set null,
  payee_name text check (payee_name is null or char_length(payee_name) <= 160),
  payment_details text check (payment_details is null or char_length(payment_details) <= 400),
  receipt_path text,
  receipt_name text,
  status public.expense_request_status not null default 'submitted',
  requested_by uuid not null references public.profiles (id) on delete restrict,
  submitted_at timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  paid_by uuid references public.profiles (id) on delete set null,
  paid_at timestamptz,
  paid_date date,
  payment_method public.payment_method,
  payment_reference text check (payment_reference is null or char_length(payment_reference) <= 120),
  payment_note text,
  linked_transaction_id uuid references public.financial_transactions (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_exp_req_status_date
  on public.expense_requests (status, needed_by_date desc, created_at desc);
create index if not exists idx_exp_req_requested_by
  on public.expense_requests (requested_by, created_at desc);
create index if not exists idx_exp_req_project_id
  on public.expense_requests (project_id)
  where project_id is not null;

drop trigger if exists trg_exp_req_updated_at on public.expense_requests;
create trigger trg_exp_req_updated_at
  before update on public.expense_requests
  for each row execute function public.set_finance_updated_at();

-- Add cross-FK from financial_transactions.expense_request_id -> expense_requests(id)
do $$
begin
  alter table public.financial_transactions
    add constraint fk_fin_tx_expense_request
    foreign key (expense_request_id)
    references public.expense_requests (id)
    on delete set null;
exception
  when duplicate_object then null;
end $$;

-- 6. Immutable finance history audit trail
create table if not exists public.finance_history (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('transaction', 'expense_request')),
  entity_id uuid not null,
  actor_id uuid references public.profiles (id) on delete set null,
  actor_role public.app_role,
  action text not null check (char_length(trim(action)) between 2 and 60),
  from_status text,
  to_status text,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_fin_history_entity
  on public.finance_history (entity_type, entity_id, created_at desc);

-- 7. DB-level transition guards (cannot be bypassed via REST API)
create or replace function public.guard_financial_transaction_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status = 'paid'::public.transaction_status then
      if new.direction = 'expense'::public.transaction_direction
         and not public.has_finance_perm('finance.release_money') then
        raise exception 'Permission required (finance.release_money) to record a paid expense.'
          using errcode = '42501';
      end if;
      if new.direction = 'income'::public.transaction_direction
         and not public.has_finance_perm('finance.record_transaction')
         and not public.has_finance_perm('finance.release_money') then
        raise exception 'Permission required (finance.record_transaction) to record settled income.'
          using errcode = '42501';
      end if;
    elsif new.status in ('approved'::public.transaction_status, 'authorised'::public.transaction_status) then
      if public.current_user_role() <> 'CEO'::public.app_role then
        raise exception 'Transactions must start as draft or pending_approval.'
          using errcode = '42501';
      end if;
    end if;
    return new;
  end if;

  -- UPDATE guards
  if old.status = 'paid'::public.transaction_status and new.status <> 'voided'::public.transaction_status then
    if new.amount_ngn <> old.amount_ngn or new.direction <> old.direction then
      raise exception 'Paid transaction amounts and direction are immutable.'
        using errcode = '42501';
    end if;
  end if;

  if old.status = 'voided'::public.transaction_status and new.status <> old.status then
    raise exception 'Voided transactions cannot be reopened.'
      using errcode = '42501';
  end if;

  if new.status is distinct from old.status then
    if new.status = 'approved'::public.transaction_status
       and not public.has_finance_perm('finance.approve_payments') then
      raise exception 'Permission required (finance.approve_payments) to approve payments.'
        using errcode = '42501';
    end if;
    if new.status = 'authorised'::public.transaction_status
       and not public.has_finance_perm('finance.authorise_payments') then
      raise exception 'Permission required (finance.authorise_payments) to authorise payments.'
        using errcode = '42501';
    end if;
    if new.status = 'paid'::public.transaction_status then
      if new.direction = 'expense'::public.transaction_direction
         and not public.has_finance_perm('finance.release_money') then
        raise exception 'Permission required (finance.release_money) to release payment.'
          using errcode = '42501';
      end if;
      if new.direction = 'income'::public.transaction_direction
         and not public.has_finance_perm('finance.record_transaction')
         and not public.has_finance_perm('finance.release_money') then
        raise exception 'Permission required (finance.record_transaction) to mark income received.'
          using errcode = '42501';
      end if;
    end if;
    if new.status = 'voided'::public.transaction_status then
      if old.status = 'paid'::public.transaction_status
         and public.current_user_role() <> 'CEO'::public.app_role then
        raise exception 'Only the CEO can void a paid transaction.'
          using errcode = '42501';
      end if;
      if old.status <> 'paid'::public.transaction_status
         and not public.has_finance_perm('finance.manage_transactions') then
        raise exception 'Permission required (finance.manage_transactions) to void transactions.'
          using errcode = '42501';
      end if;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_fin_tx on public.financial_transactions;
create trigger trg_guard_fin_tx
  before insert or update on public.financial_transactions
  for each row execute function public.guard_financial_transaction_write();

create or replace function public.guard_expense_request_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status not in ('draft'::public.expense_request_status, 'submitted'::public.expense_request_status) then
      raise exception 'Expense requests must start as draft or submitted.'
        using errcode = '42501';
    end if;
    return new;
  end if;

  -- UPDATE guards
  if old.status = 'paid'::public.expense_request_status then
    raise exception 'Paid expense requests are locked and cannot be modified.'
      using errcode = '42501';
  end if;

  if new.status is distinct from old.status then
    if new.status in (
      'approved'::public.expense_request_status,
      'rejected'::public.expense_request_status,
      'returned'::public.expense_request_status
    ) and not public.has_finance_perm('finance.approve_expense_requests') then
      raise exception 'Permission required (finance.approve_expense_requests) to review expense requests.'
        using errcode = '42501';
    end if;

    if new.status = 'paid'::public.expense_request_status then
      if old.status <> 'approved'::public.expense_request_status then
        raise exception 'Only approved expense requests can be marked paid.'
          using errcode = '22023';
      end if;
      if not public.has_finance_perm('finance.release_money') then
        raise exception 'Permission required (finance.release_money) to disburse an approved expense request.'
          using errcode = '42501';
      end if;
    end if;
  end if;

  -- Requesters cannot change approved_amount_ngn or payment fields
  if new.approved_amount_ngn is distinct from old.approved_amount_ngn
     and not public.has_finance_perm('finance.approve_expense_requests') then
    raise exception 'Only approvers can set the approved amount.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_exp_req on public.expense_requests;
create trigger trg_guard_exp_req
  before insert or update on public.expense_requests
  for each row execute function public.guard_expense_request_write();

-- 8. Enable RLS & explicit grants
alter table public.financial_transactions enable row level security;
alter table public.expense_requests enable row level security;
alter table public.finance_history enable row level security;

revoke all on public.financial_transactions from anon, public;
revoke all on public.expense_requests from anon, public;
revoke all on public.finance_history from anon, public;

grant select, insert, update, delete on public.financial_transactions to authenticated;
grant select, insert, update, delete on public.expense_requests to authenticated;
grant select, insert on public.finance_history to authenticated;

-- financial_transactions policies
drop policy if exists fin_tx_select on public.financial_transactions;
create policy fin_tx_select
  on public.financial_transactions for select to authenticated
  using (public.can_view_finance_ledger());

drop policy if exists fin_tx_insert on public.financial_transactions;
create policy fin_tx_insert
  on public.financial_transactions for insert to authenticated
  with check (
    created_by = auth.uid()
    and (
      public.has_finance_perm('finance.prepare_transaction')
      or public.has_finance_perm('finance.record_expenses')
      or public.has_finance_perm('finance.record_transaction')
      or public.has_finance_perm('finance.release_money')
    )
  );

drop policy if exists fin_tx_update on public.financial_transactions;
create policy fin_tx_update
  on public.financial_transactions for update to authenticated
  using (
    public.has_finance_perm('finance.manage_transactions')
    or public.has_finance_perm('finance.approve_payments')
    or public.has_finance_perm('finance.authorise_payments')
    or public.has_finance_perm('finance.release_money')
    or public.has_finance_perm('finance.record_transaction')
    or (
      created_by = auth.uid()
      and status = 'draft'::public.transaction_status
      and (
        public.has_finance_perm('finance.prepare_transaction')
        or public.has_finance_perm('finance.record_expenses')
      )
    )
  )
  with check (
    public.has_finance_perm('finance.manage_transactions')
    or public.has_finance_perm('finance.approve_payments')
    or public.has_finance_perm('finance.authorise_payments')
    or public.has_finance_perm('finance.release_money')
    or public.has_finance_perm('finance.record_transaction')
    or (
      created_by = auth.uid()
      and status in ('draft'::public.transaction_status, 'pending_approval'::public.transaction_status)
      and (
        public.has_finance_perm('finance.prepare_transaction')
        or public.has_finance_perm('finance.record_expenses')
      )
    )
  );

drop policy if exists fin_tx_delete on public.financial_transactions;
create policy fin_tx_delete
  on public.financial_transactions for delete to authenticated
  using (
    public.current_user_role() = 'CEO'::public.app_role
    and status = 'draft'::public.transaction_status
  );

-- expense_requests policies
drop policy if exists exp_req_select on public.expense_requests;
create policy exp_req_select
  on public.expense_requests for select to authenticated
  using (
    requested_by = auth.uid()
    or public.has_finance_perm('finance.approve_expense_requests')
    or public.has_finance_perm('finance.release_money')
    or public.has_finance_perm('finance.view_transactions')
    or public.has_finance_perm('finance.view_dashboard')
    or public.has_finance_perm('finance.view_reports')
  );

drop policy if exists exp_req_insert on public.expense_requests;
create policy exp_req_insert
  on public.expense_requests for insert to authenticated
  with check (
    requested_by = auth.uid()
    and (
      public.current_user_role() in ('CEO'::public.app_role, 'SITE_SUPERVISOR'::public.app_role)
      or public.has_finance_perm('finance.record_expenses')
      or public.has_finance_perm('finance.prepare_transaction')
      or public.has_finance_perm('finance.approve_expense_requests')
    )
  );

drop policy if exists exp_req_update on public.expense_requests;
create policy exp_req_update
  on public.expense_requests for update to authenticated
  using (
    public.has_finance_perm('finance.approve_expense_requests')
    or public.has_finance_perm('finance.release_money')
    or (
      requested_by = auth.uid()
      and status in ('draft'::public.expense_request_status, 'returned'::public.expense_request_status, 'submitted'::public.expense_request_status)
    )
  )
  with check (
    public.has_finance_perm('finance.approve_expense_requests')
    or public.has_finance_perm('finance.release_money')
    or (
      requested_by = auth.uid()
      and status in ('draft'::public.expense_request_status, 'submitted'::public.expense_request_status, 'cancelled'::public.expense_request_status)
    )
  );

drop policy if exists exp_req_delete on public.expense_requests;
create policy exp_req_delete
  on public.expense_requests for delete to authenticated
  using (
    (requested_by = auth.uid() and status = 'draft'::public.expense_request_status)
    or (
      public.current_user_role() = 'CEO'::public.app_role
      and status in ('draft'::public.expense_request_status, 'cancelled'::public.expense_request_status)
    )
  );

-- finance_history policies (append-only)
drop policy if exists fin_history_select on public.finance_history;
create policy fin_history_select
  on public.finance_history for select to authenticated
  using (
    public.can_view_finance_ledger()
    or (
      entity_type = 'expense_request'
      and (
        public.has_finance_perm('finance.approve_expense_requests')
        or exists (
          select 1 from public.expense_requests er
          where er.id = finance_history.entity_id
            and er.requested_by = auth.uid()
        )
      )
    )
  );

drop policy if exists fin_history_insert on public.finance_history;
create policy fin_history_insert
  on public.finance_history for insert to authenticated
  with check (actor_id = auth.uid());

-- 9. Atomic disbursement RPC: approved expense_request -> paid + real ledger entry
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

  insert into public.financial_transactions (
    direction,
    status,
    category,
    title,
    description,
    amount_ngn,
    transaction_date,
    counterparty,
    payment_method,
    payment_reference,
    project_id,
    department_id,
    expense_request_id,
    receipt_path,
    receipt_name,
    created_by,
    prepared_at,
    approved_by,
    approved_at,
    approval_note,
    authorised_by,
    authorised_at,
    paid_by,
    paid_at,
    paid_date,
    payment_note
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
    v_req.department_id,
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

revoke all on function public.disburse_expense_request(uuid, public.payment_method, text, date, text) from public;
grant execute on function public.disburse_expense_request(uuid, public.payment_method, text, date, text) to authenticated;

-- 10. Project Finance Summary RPC (strictly gated; zero leakage to supervisors or untoggled admins)
create or replace function public.get_project_finance_summary(p_project_id uuid)
returns table (
  budget_ngn numeric,
  total_income_ngn numeric,
  total_paid_expense_ngn numeric,
  total_committed_expense_ngn numeric,
  pending_requests_count bigint,
  pending_requests_ngn numeric,
  remaining_budget_ngn numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_budget numeric := 0;
  v_income numeric := 0;
  v_paid_exp numeric := 0;
  v_tx_committed numeric := 0;
  v_req_committed numeric := 0;
  v_pending_cnt bigint := 0;
  v_pending_amt numeric := 0;
begin
  if not (
    public.has_finance_perm('finance.view_dashboard')
    or public.has_finance_perm('finance.view_transactions')
    or public.has_finance_perm('finance.calculate')
    or public.has_finance_perm('finance.view_reports')
  ) then
    return;
  end if;

  select coalesce(p.budget_ngn, 0) into v_budget
  from public.projects p
  where p.id = p_project_id;

  if not found then
    return;
  end if;

  select
    coalesce(sum(amount_ngn) filter (where direction = 'income' and status = 'paid'), 0),
    coalesce(sum(amount_ngn) filter (where direction = 'expense' and status = 'paid'), 0),
    coalesce(sum(amount_ngn) filter (where direction = 'expense' and status in ('approved', 'authorised')), 0)
  into v_income, v_paid_exp, v_tx_committed
  from public.financial_transactions
  where project_id = p_project_id;

  select
    coalesce(sum(coalesce(approved_amount_ngn, amount_ngn)) filter (where status = 'approved' and linked_transaction_id is null), 0),
    count(*) filter (where status = 'submitted'),
    coalesce(sum(amount_ngn) filter (where status = 'submitted'), 0)
  into v_req_committed, v_pending_cnt, v_pending_amt
  from public.expense_requests
  where project_id = p_project_id;

  return query select
    v_budget,
    v_income,
    v_paid_exp,
    (v_tx_committed + v_req_committed),
    v_pending_cnt,
    v_pending_amt,
    (v_budget - v_paid_exp - (v_tx_committed + v_req_committed));
end;
$$;

revoke all on function public.get_project_finance_summary(uuid) from public;
grant execute on function public.get_project_finance_summary(uuid) to authenticated;

-- 11. Private Storage Bucket: finance-receipts
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'finance-receipts',
  'finance-receipts',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf']
)
on conflict (id) do nothing;

create or replace function public.can_read_finance_receipt_path(p_object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_parts text[];
  v_entity_id uuid;
begin
  v_parts := storage.foldername(p_object_name);
  if array_length(v_parts, 1) < 2 then
    return false;
  end if;
  if v_parts[2] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  v_entity_id := v_parts[2]::uuid;

  if v_parts[1] = 'transactions' then
    return public.can_view_finance_ledger();
  end if;

  if v_parts[1] = 'expense-requests' then
    return public.can_view_finance_ledger()
      or public.has_finance_perm('finance.approve_expense_requests')
      or exists (
        select 1 from public.expense_requests er
        where er.id = v_entity_id and er.requested_by = auth.uid()
      );
  end if;

  return false;
end;
$$;

create or replace function public.can_upload_finance_receipt_path(p_object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_parts text[];
  v_entity_id uuid;
begin
  v_parts := storage.foldername(p_object_name);
  if array_length(v_parts, 1) < 2 then
    return false;
  end if;
  if v_parts[2] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  v_entity_id := v_parts[2]::uuid;

  if v_parts[1] = 'transactions' then
    return public.has_finance_perm('finance.prepare_transaction')
      or public.has_finance_perm('finance.record_expenses')
      or public.has_finance_perm('finance.record_transaction')
      or public.has_finance_perm('finance.manage_transactions')
      or public.has_finance_perm('finance.release_money');
  end if;

  if v_parts[1] = 'expense-requests' then
    return public.current_user_role() = 'CEO'::public.app_role
      or public.has_finance_perm('finance.release_money')
      or exists (
        select 1 from public.expense_requests er
        where er.id = v_entity_id
          and er.requested_by = auth.uid()
          and er.status in ('draft'::public.expense_request_status, 'submitted'::public.expense_request_status, 'returned'::public.expense_request_status)
      );
  end if;

  return false;
end;
$$;

create or replace function public.can_delete_finance_receipt_path(p_object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_parts text[];
  v_entity_id uuid;
begin
  v_parts := storage.foldername(p_object_name);
  if array_length(v_parts, 1) < 2 then
    return false;
  end if;
  if v_parts[2] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  v_entity_id := v_parts[2]::uuid;

  if v_parts[1] = 'transactions' then
    return public.current_user_role() = 'CEO'::public.app_role;
  end if;

  if v_parts[1] = 'expense-requests' then
    return public.current_user_role() = 'CEO'::public.app_role
      or exists (
        select 1 from public.expense_requests er
        where er.id = v_entity_id
          and er.requested_by = auth.uid()
          and er.status in ('draft'::public.expense_request_status, 'returned'::public.expense_request_status)
      );
  end if;

  return false;
end;
$$;

revoke all on function public.can_read_finance_receipt_path(text) from public;
revoke all on function public.can_upload_finance_receipt_path(text) from public;
revoke all on function public.can_delete_finance_receipt_path(text) from public;
grant execute on function public.can_read_finance_receipt_path(text) to authenticated;
grant execute on function public.can_upload_finance_receipt_path(text) to authenticated;
grant execute on function public.can_delete_finance_receipt_path(text) to authenticated;

drop policy if exists finance_receipts_select on storage.objects;
create policy finance_receipts_select
  on storage.objects for select to authenticated
  using (
    bucket_id = 'finance-receipts'
    and public.can_read_finance_receipt_path(name)
  );

drop policy if exists finance_receipts_insert on storage.objects;
create policy finance_receipts_insert
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'finance-receipts'
    and public.can_upload_finance_receipt_path(name)
  );

drop policy if exists finance_receipts_delete on storage.objects;
create policy finance_receipts_delete
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'finance-receipts'
    and public.can_delete_finance_receipt_path(name)
  );