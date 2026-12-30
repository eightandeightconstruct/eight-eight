-- Phase 14: Equipment Tracking, Site Assignments & Maintenance Logs
-- Security rules:
--   1. Seeds permission key 'equipment.manage' (CEO = true; ADMIN & SITE_SUPERVISOR fail-closed false).
--   2. ADMIN has NO access unless CEO enables 'equipment.manage'.
--   3. One equipment asset can have AT MOST ONE active assignment at a time (partial unique index).
--   4. Meter readings cannot roll back; status, assignments, and maintenance logs change ONLY via RPCs.
--   5. Retiring or disposing an asset is CEO-only; linking an existing Finance expense is CEO-only.
--   6. Recording a paid maintenance expense directly requires CEO or 'finance.release_money' and posts
--      to public.financial_transactions under category 'Equipment & Fuel'.
--   7. Explicit least-privilege table & function GRANTs for authenticated; none for anon/public.
-- Prerequisite: Phase 13 migration (public.vendors) must already be applied.

-- 1. Seed 'equipment.manage' permission (idempotent; preserves existing role toggles)
insert into public.permissions (
  key, label, description, category, is_financial, admin_configurable, sort_order
)
values (
  'equipment.manage',
  'Manage Equipment',
  'Manage equipment assets, site checkouts/returns, meter readings, and maintenance logs.',
  'Operations & Supply',
  false,
  true,
  180
)
on conflict (key) do update
set label = excluded.label,
    description = excluded.description,
    category = excluded.category,
    is_financial = excluded.is_financial,
    admin_configurable = excluded.admin_configurable,
    sort_order = excluded.sort_order;

insert into public.role_permissions (role_code, permission_key, granted)
select r.code, 'equipment.manage', (r.code = 'CEO')
from public.roles r
on conflict (role_code, permission_key) do nothing;

-- 2. Enums (idempotent)
do $$
begin
  if not exists (
    select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
    where t.typname = 'equipment_category' and n.nspname = 'public'
  ) then
    create type public.equipment_category as enum (
      'heavy_plant',
      'marine_vessel',
      'lifting_crane',
      'earthmoving',
      'power_generator',
      'pumping_dewatering',
      'welding_fabrication',
      'compaction_concrete',
      'vehicles_transport',
      'survey_testing',
      'tools_handheld',
      'other'
    );
  end if;

  if not exists (
    select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
    where t.typname = 'equipment_status' and n.nspname = 'public'
  ) then
    create type public.equipment_status as enum (
      'available',
      'assigned',
      'in_maintenance',
      'out_of_service',
      'retired',
      'disposed'
    );
  end if;

  if not exists (
    select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
    where t.typname = 'equipment_condition' and n.nspname = 'public'
  ) then
    create type public.equipment_condition as enum (
      'excellent',
      'good',
      'fair',
      'poor',
      'damaged'
    );
  end if;

  if not exists (
    select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
    where t.typname = 'equipment_meter_unit' and n.nspname = 'public'
  ) then
    create type public.equipment_meter_unit as enum ('hours', 'km', 'none');
  end if;

  if not exists (
    select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
    where t.typname = 'equipment_assignment_status' and n.nspname = 'public'
  ) then
    create type public.equipment_assignment_status as enum ('active', 'returned', 'cancelled');
  end if;

  if not exists (
    select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
    where t.typname = 'maintenance_type' and n.nspname = 'public'
  ) then
    create type public.maintenance_type as enum (
      'preventive',
      'corrective',
      'inspection_certification',
      'overhaul',
      'calibration',
      'breakdown'
    );
  end if;

  if not exists (
    select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
    where t.typname = 'maintenance_status' and n.nspname = 'public'
  ) then
    create type public.maintenance_status as enum (
      'scheduled',
      'in_progress',
      'completed',
      'cancelled'
    );
  end if;
end $$;

-- 3. Helper Functions
create or replace function public.set_equipment_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.has_equipment_perm()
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
      and public.has_permission('equipment.manage')
    );
$$;

create or replace function public.is_trusted_equipment_rpc()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(current_setting('app.trusted_equipment_rpc', true), '') = 'on';
$$;

-- 4. Core Tables
create table if not exists public.equipment_assets (
  id uuid primary key default gen_random_uuid(),
  asset_code text not null unique default (
    'EQP-' || upper(substring(replace(gen_random_uuid()::text, '-', '') from 1 for 6))
  ),
  name text not null check (length(trim(name)) >= 2),
  category public.equipment_category not null default 'other',
  make text,
  model text,
  serial_number text,
  registration_number text,
  year_manufactured integer check (
    year_manufactured is null or (year_manufactured >= 1950 and year_manufactured <= 2100)
  ),
  purchase_date date,
  purchase_cost_ngn numeric(14,2) not null default 0 check (purchase_cost_ngn >= 0),
  vendor_id uuid references public.vendors (id) on delete set null,
  status public.equipment_status not null default 'available',
  condition public.equipment_condition not null default 'good',
  home_location text,
  current_project_id uuid references public.projects (id) on delete set null,
  assigned_to_profile_id uuid references public.profiles (id) on delete set null,
  meter_unit public.equipment_meter_unit not null default 'none',
  meter_reading numeric(14,2) not null default 0 check (meter_reading >= 0),
  last_service_date date,
  last_service_meter numeric(14,2) check (last_service_meter is null or last_service_meter >= 0),
  next_service_due_date date,
  next_service_due_meter numeric(14,2) check (next_service_due_meter is null or next_service_due_meter >= 0),
  insurance_expiry_date date,
  certification_expiry_date date,
  notes text,
  is_active boolean not null default true,
  created_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.equipment_assignments (
  id uuid primary key default gen_random_uuid(),
  assignment_code text not null unique default (
    'ASN-' || to_char(now() at time zone 'Africa/Lagos', 'YYYYMMDD') || '-' ||
    upper(substring(replace(gen_random_uuid()::text, '-', '') from 1 for 6))
  ),
  equipment_id uuid not null references public.equipment_assets (id) on delete restrict,
  project_id uuid references public.projects (id) on delete set null,
  custodian_profile_id uuid references public.profiles (id) on delete set null,
  custodian_name text,
  site_location text,
  checked_out_date date not null default (now() at time zone 'Africa/Lagos')::date,
  expected_return_date date,
  returned_date date,
  checkout_condition public.equipment_condition not null default 'good',
  return_condition public.equipment_condition,
  checkout_meter numeric(14,2) check (checkout_meter is null or checkout_meter >= 0),
  return_meter numeric(14,2) check (return_meter is null or return_meter >= 0),
  purpose text,
  checkout_notes text,
  return_notes text,
  status public.equipment_assignment_status not null default 'active',
  checked_out_by uuid not null default auth.uid() references public.profiles (id),
  checked_in_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_equipment_asn_return_date check (
    returned_date is null or returned_date >= checked_out_date
  ),
  constraint chk_equipment_asn_expected_date check (
    expected_return_date is null or expected_return_date >= checked_out_date
  )
);

create unique index if not exists uq_equipment_active_assignment
  on public.equipment_assignments (equipment_id)
  where status = 'active';

create table if not exists public.equipment_maintenance_logs (
  id uuid primary key default gen_random_uuid(),
  maintenance_code text not null unique default (
    'MNT-' || to_char(now() at time zone 'Africa/Lagos', 'YYYYMMDD') || '-' ||
    upper(substring(replace(gen_random_uuid()::text, '-', '') from 1 for 6))
  ),
  equipment_id uuid not null references public.equipment_assets (id) on delete restrict,
  maintenance_type public.maintenance_type not null default 'preventive',
  status public.maintenance_status not null default 'scheduled',
  title text not null check (length(trim(title)) >= 3),
  description text,
  vendor_id uuid references public.vendors (id) on delete set null,
  technician_name text,
  scheduled_date date,
  started_date date,
  completed_date date,
  meter_at_service numeric(14,2) check (meter_at_service is null or meter_at_service >= 0),
  next_service_due_date date,
  next_service_due_meter numeric(14,2) check (next_service_due_meter is null or next_service_due_meter >= 0),
  estimated_cost_ngn numeric(14,2) not null default 0 check (estimated_cost_ngn >= 0),
  actual_cost_ngn numeric(14,2) not null default 0 check (actual_cost_ngn >= 0),
  downtime_hours numeric(10,2) not null default 0 check (downtime_hours >= 0),
  parts_replaced text,
  transaction_id uuid references public.financial_transactions (id) on delete set null,
  invoice_reference text,
  notes text,
  created_by uuid not null default auth.uid() references public.profiles (id),
  completed_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists uq_equipment_maint_transaction
  on public.equipment_maintenance_logs (transaction_id)
  where transaction_id is not null;

create table if not exists public.equipment_history (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipment_assets (id) on delete cascade,
  event_type text not null,
  summary text not null,
  metadata jsonb not null default '{}'::jsonb,
  actor_id uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_equipment_assets_status on public.equipment_assets (status);
create index if not exists idx_equipment_assets_category on public.equipment_assets (category);
create index if not exists idx_equipment_assets_project on public.equipment_assets (current_project_id);
create index if not exists idx_equipment_assets_active on public.equipment_assets (is_active);
create index if not exists idx_equipment_asn_equipment on public.equipment_assignments (equipment_id, checked_out_date desc);
create index if not exists idx_equipment_asn_project on public.equipment_assignments (project_id);
create index if not exists idx_equipment_asn_status on public.equipment_assignments (status);
create index if not exists idx_equipment_maint_equipment on public.equipment_maintenance_logs (equipment_id, created_at desc);
create index if not exists idx_equipment_maint_status on public.equipment_maintenance_logs (status);
create index if not exists idx_equipment_maint_vendor on public.equipment_maintenance_logs (vendor_id);
create index if not exists idx_equipment_history_equipment on public.equipment_history (equipment_id, created_at desc);

-- 5. Triggers & Guards
drop trigger if exists trg_equipment_assets_updated_at on public.equipment_assets;
create trigger trg_equipment_assets_updated_at
  before update on public.equipment_assets
  for each row execute function public.set_equipment_updated_at();

drop trigger if exists trg_equipment_asn_updated_at on public.equipment_assignments;
create trigger trg_equipment_asn_updated_at
  before update on public.equipment_assignments
  for each row execute function public.set_equipment_updated_at();

drop trigger if exists trg_equipment_maint_updated_at on public.equipment_maintenance_logs;
create trigger trg_equipment_maint_updated_at
  before update on public.equipment_maintenance_logs
  for each row execute function public.set_equipment_updated_at();

create or replace function public.guard_equipment_asset_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_trusted_equipment_rpc() then
    if tg_op = 'INSERT' then
      if new.status <> 'available' then
        raise exception 'New equipment assets must start in available status.';
      end if;
      if new.current_project_id is not null or new.assigned_to_profile_id is not null then
        raise exception 'Use checkout_equipment RPC to assign equipment to a project or custodian.';
      end if;
    elsif tg_op = 'UPDATE' then
      if new.status is distinct from old.status then
        raise exception 'Equipment status changes must go through lifecycle RPCs.';
      end if;
      if new.current_project_id is distinct from old.current_project_id
         or new.assigned_to_profile_id is distinct from old.assigned_to_profile_id then
        raise exception 'Equipment assignment fields are managed strictly by checkout/check-in RPCs.';
      end if;
      if new.meter_reading is distinct from old.meter_reading then
        raise exception 'meter_reading must be updated via update_equipment_meter, checkout/check-in, or maintenance completion RPCs.';
      end if;
      if new.last_service_date is distinct from old.last_service_date
         or new.last_service_meter is distinct from old.last_service_meter then
        raise exception 'last_service fields are managed strictly by complete_maintenance_log RPC.';
      end if;
      if old.status in ('retired', 'disposed') and new.is_active is distinct from old.is_active then
        raise exception 'Retired or disposed assets can only be changed via CEO status RPC.';
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_equipment_asset on public.equipment_assets;
create trigger trg_guard_equipment_asset
  before insert or update on public.equipment_assets
  for each row execute function public.guard_equipment_asset_write();

-- 6. SECURITY DEFINER RPCs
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
  p_checkout_notes text default null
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
  v_date date := coalesce(p_checked_out_date, (now() at time zone 'Africa/Lagos')::date);
  v_custodian_name text := nullif(trim(coalesce(p_custodian_name, '')), '');
  v_cond public.equipment_condition;
  v_meter numeric(14,2) := null;
begin
  if not public.has_equipment_perm() then
    raise exception 'Permission denied: equipment.manage required.';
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
    purpose, checkout_notes, status, checked_out_by
  ) values (
    p_equipment_id, p_project_id, p_custodian_profile_id, v_custodian_name,
    nullif(trim(coalesce(p_site_location, '')), ''),
    v_date, p_expected_return_date, v_cond, v_meter,
    nullif(trim(coalesce(p_purpose, '')), ''),
    nullif(trim(coalesce(p_checkout_notes, '')), ''),
    'active', auth.uid()
  ) returning * into v_asn;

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
      case when v_custodian_name is not null then ' to ' || v_custodian_name else '' end || '.',
    jsonb_build_object(
      'assignment_id', v_asn.id,
      'project_id', p_project_id,
      'checkout_meter', v_meter,
      'checkout_condition', v_cond
    ),
    auth.uid()
  );

  return v_asn;
end;
$$;

create or replace function public.checkin_equipment(
  p_assignment_id uuid,
  p_returned_date date default null,
  p_return_condition public.equipment_condition default null,
  p_return_meter numeric default null,
  p_home_location text default null,
  p_return_notes text default null,
  p_send_to_maintenance boolean default false
)
returns public.equipment_assignments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.trusted_equipment_rpc', true), '');
  v_asn public.equipment_assignments%rowtype;
  v_eq public.equipment_assets%rowtype;
  v_date date := coalesce(p_returned_date, (now() at time zone 'Africa/Lagos')::date);
  v_cond public.equipment_condition;
  v_meter numeric(14,2) := null;
  v_next_status public.equipment_status;
begin
  if not public.has_equipment_perm() then
    raise exception 'Permission denied: equipment.manage required.';
  end if;

  select * into v_asn from public.equipment_assignments where id = p_assignment_id for update;
  if not found then raise exception 'Assignment record not found.'; end if;
  if v_asn.status <> 'active' then
    raise exception 'Only active assignments can be checked in.';
  end if;

  if v_date < v_asn.checked_out_date then
    raise exception 'Return date cannot be earlier than checkout date (%).', v_asn.checked_out_date;
  end if;

  select * into v_eq from public.equipment_assets where id = v_asn.equipment_id for update;
  if not found then raise exception 'Equipment asset not found.'; end if;

  v_cond := coalesce(p_return_condition, v_eq.condition);

  if v_eq.meter_unit <> 'none' and p_return_meter is not null then
    v_meter := round(p_return_meter, 2);
    if v_meter < greatest(coalesce(v_asn.checkout_meter, 0), v_eq.meter_reading) then
      raise exception 'Return meter (%) cannot be lower than previous reading (%).',
        v_meter, greatest(coalesce(v_asn.checkout_meter, 0), v_eq.meter_reading);
    end if;
  elsif v_eq.meter_unit <> 'none' then
    v_meter := v_eq.meter_reading;
  end if;

  v_next_status := case
    when coalesce(p_send_to_maintenance, false) then 'in_maintenance'::public.equipment_status
    when v_cond = 'damaged' then 'out_of_service'::public.equipment_status
    else 'available'::public.equipment_status
  end;

  perform set_config('app.trusted_equipment_rpc', 'on', true);

  update public.equipment_assignments
     set status = 'returned',
         returned_date = v_date,
         return_condition = v_cond,
         return_meter = v_meter,
         return_notes = nullif(trim(coalesce(p_return_notes, '')), ''),
         checked_in_by = auth.uid()
   where id = p_assignment_id
   returning * into v_asn;

  update public.equipment_assets
     set status = v_next_status,
         condition = v_cond,
         current_project_id = null,
         assigned_to_profile_id = null,
         home_location = coalesce(nullif(trim(coalesce(p_home_location, '')), ''), home_location),
         meter_reading = greatest(meter_reading, coalesce(v_meter, meter_reading))
   where id = v_eq.id;

  perform set_config('app.trusted_equipment_rpc', v_prev, true);

  insert into public.equipment_history (equipment_id, event_type, summary, metadata, actor_id)
  values (
    v_eq.id,
    'checked_in',
    'Returned ' || v_eq.asset_code || ' (' || v_asn.assignment_code || ') — status now ' || v_next_status::text || '.',
    jsonb_build_object(
      'assignment_id', v_asn.id,
      'return_meter', v_meter,
      'return_condition', v_cond,
      'next_status', v_next_status
    ),
    auth.uid()
  );

  return v_asn;
end;
$$;

create or replace function public.cancel_equipment_assignment(
  p_assignment_id uuid,
  p_reason text
)
returns public.equipment_assignments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.trusted_equipment_rpc', true), '');
  v_asn public.equipment_assignments%rowtype;
  v_eq public.equipment_assets%rowtype;
  v_reason text := trim(coalesce(p_reason, ''));
begin
  if not public.has_equipment_perm() then
    raise exception 'Permission denied: equipment.manage required.';
  end if;
  if length(v_reason) < 3 then
    raise exception 'Provide a cancellation reason (at least 3 characters).';
  end if;

  select * into v_asn from public.equipment_assignments where id = p_assignment_id for update;
  if not found then raise exception 'Assignment record not found.'; end if;
  if v_asn.status <> 'active' then
    raise exception 'Only active assignments can be cancelled.';
  end if;

  select * into v_eq from public.equipment_assets where id = v_asn.equipment_id for update;

  perform set_config('app.trusted_equipment_rpc', 'on', true);

  update public.equipment_assignments
     set status = 'cancelled',
         return_notes = 'Cancelled: ' || v_reason,
         checked_in_by = auth.uid()
   where id = p_assignment_id
   returning * into v_asn;

  update public.equipment_assets
     set status = 'available',
         current_project_id = null,
         assigned_to_profile_id = null
   where id = v_eq.id;

  perform set_config('app.trusted_equipment_rpc', v_prev, true);

  insert into public.equipment_history (equipment_id, event_type, summary, metadata, actor_id)
  values (
    v_eq.id,
    'assignment_cancelled',
    'Cancelled assignment ' || v_asn.assignment_code || ': ' || v_reason,
    jsonb_build_object('assignment_id', v_asn.id, 'reason', v_reason),
    auth.uid()
  );

  return v_asn;
end;
$$;

create or replace function public.update_equipment_status(
  p_equipment_id uuid,
  p_status public.equipment_status,
  p_condition public.equipment_condition default null,
  p_reason text default null
)
returns public.equipment_assets
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.trusted_equipment_rpc', true), '');
  v_eq public.equipment_assets%rowtype;
  v_has_active_asn boolean;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  if not public.has_equipment_perm() then
    raise exception 'Permission denied: equipment.manage required.';
  end if;

  if p_status = 'assigned' then
    raise exception 'Use checkout_equipment RPC to assign equipment.';
  end if;

  if p_status in ('retired', 'disposed') and public.current_user_role() <> 'CEO'::public.app_role then
    raise exception 'Only the CEO can retire or dispose of equipment assets.';
  end if;

  select * into v_eq from public.equipment_assets where id = p_equipment_id for update;
  if not found then raise exception 'Equipment asset not found.'; end if;

  select exists (
    select 1 from public.equipment_assignments
     where equipment_id = p_equipment_id and status = 'active'
  ) into v_has_active_asn;

  if v_has_active_asn then
    raise exception 'Check in the active site assignment before changing equipment status.';
  end if;

  if v_eq.status in ('retired', 'disposed') and p_status = 'available'
     and public.current_user_role() <> 'CEO'::public.app_role then
    raise exception 'Only the CEO can reactivate a retired or disposed asset.';
  end if;

  perform set_config('app.trusted_equipment_rpc', 'on', true);

  update public.equipment_assets
     set status = p_status,
         condition = coalesce(p_condition, condition),
         is_active = case when p_status in ('retired', 'disposed') then false else true end
   where id = p_equipment_id
   returning * into v_eq;

  perform set_config('app.trusted_equipment_rpc', v_prev, true);

  insert into public.equipment_history (equipment_id, event_type, summary, metadata, actor_id)
  values (
    p_equipment_id,
    'status_changed',
    'Status updated to ' || p_status::text || coalesce(' — ' || v_reason, '') || '.',
    jsonb_build_object('status', p_status, 'condition', v_eq.condition, 'reason', v_reason),
    auth.uid()
  );

  return v_eq;
end;
$$;

create or replace function public.update_equipment_meter(
  p_equipment_id uuid,
  p_meter_reading numeric,
  p_note text default null
)
returns public.equipment_assets
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text := coalesce(current_setting('app.trusted_equipment_rpc', true), '');
  v_eq public.equipment_assets%rowtype;
  v_new_meter numeric(14,2) := round(coalesce(p_meter_reading, -1), 2);
  v_old_meter numeric(14,2);
begin
  if not public.has_equipment_perm() then
    raise exception 'Permission denied: equipment.manage required.';
  end if;

  select * into v_eq from public.equipment_assets where id = p_equipment_id for update;
  if not found then raise exception 'Equipment asset not found.'; end if;
  if v_eq.meter_unit = 'none' then
    raise exception 'This asset is configured with no usage meter.';
  end if;
  if v_new_meter < v_eq.meter_reading then
    raise exception 'New meter reading (%) cannot be lower than current reading (%).', v_new_meter, v_eq.meter_reading;
  end if;

  v_old_meter := v_eq.meter_reading;

  perform set_config('app.trusted_equipment_rpc', 'on', true);
  update public.equipment_assets
     set meter_reading = v_new_meter
   where id = p_equipment_id
   returning * into v_eq;
  perform set_config('app.trusted_equipment_rpc', v_prev, true);

  insert into public.equipment_history (equipment_id, event_type, summary, metadata, actor_id)
  values (
    p_equipment_id,
    'meter_updated',
    'Meter updated from ' || v_old_meter::text || ' to ' || v_new_meter::text || ' ' || v_eq.meter_unit::text || '.',
    jsonb_build_object('previous', v_old_meter, 'current', v_new_meter, 'note', nullif(trim(coalesce(p_note, '')), '')),
    auth.uid()
  );

  return v_eq;
end;
$$;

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
  p_notes text default null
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
  v_today date := (now() at time zone 'Africa/Lagos')::date;
  v_title text := trim(coalesce(p_title, ''));
  v_status public.maintenance_status;
begin
  if not public.has_equipment_perm() then
    raise exception 'Permission denied: equipment.manage required.';
  end if;
  if length(v_title) < 3 then
    raise exception 'Maintenance title must be at least 3 characters.';
  end if;
  if coalesce(p_estimated_cost_ngn, 0) < 0 then
    raise exception 'Estimated cost cannot be negative.';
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
    round(coalesce(p_estimated_cost_ngn, 0), 2),
    nullif(trim(coalesce(p_notes, '')), ''),
    auth.uid()
  ) returning * into v_log;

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
    'Logged ' || v_log.maintenance_code || ' (' || v_status::text || '): ' || v_title,
    jsonb_build_object('maintenance_id', v_log.id, 'type', p_maintenance_type, 'status', v_status),
    auth.uid()
  );

  return v_log;
end;
$$;

create or replace function public.start_maintenance_log(
  p_log_id uuid,
  p_started_date date default null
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
  v_date date := coalesce(p_started_date, (now() at time zone 'Africa/Lagos')::date);
begin
  if not public.has_equipment_perm() then
    raise exception 'Permission denied: equipment.manage required.';
  end if;

  select * into v_log from public.equipment_maintenance_logs where id = p_log_id for update;
  if not found then raise exception 'Maintenance log not found.'; end if;
  if v_log.status <> 'scheduled' then
    raise exception 'Only scheduled maintenance logs can be started.';
  end if;

  select * into v_eq from public.equipment_assets where id = v_log.equipment_id for update;
  if v_eq.status = 'assigned' then
    raise exception 'Check in "%" from site before placing it in maintenance.', v_eq.asset_code;
  end if;

  perform set_config('app.trusted_equipment_rpc', 'on', true);

  update public.equipment_maintenance_logs
     set status = 'in_progress',
         started_date = v_date
   where id = p_log_id
   returning * into v_log;

  if v_eq.status in ('available', 'out_of_service') then
    update public.equipment_assets
       set status = 'in_maintenance'
     where id = v_eq.id;
  end if;

  perform set_config('app.trusted_equipment_rpc', v_prev, true);

  insert into public.equipment_history (equipment_id, event_type, summary, metadata, actor_id)
  values (
    v_eq.id,
    'maintenance_started',
    'Started maintenance ' || v_log.maintenance_code || ': ' || v_log.title,
    jsonb_build_object('maintenance_id', v_log.id, 'started_date', v_date),
    auth.uid()
  );

  return v_log;
end;
$$;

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

    if v_log.transaction_id is not null then
      raise exception 'This maintenance log is already linked to a Finance expense.';
    end if;

    if v_cost <= 0 then
      raise exception 'Actual cost must be greater than zero to record a Finance expense.';
    end if;

    if p_payment_method is null then
      raise exception 'Select a payment method to record a Finance expense.';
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
      counterparty, payment_method, payment_reference, project_id,
      created_by, paid_by, paid_at, paid_date, payment_note
    ) values (
      'expense', 'paid', 'Equipment & Fuel',
      'Equipment Maintenance — ' || v_log.maintenance_code || ' (' || v_eq.asset_code || ')',
      v_log.title,
      v_cost,
      v_date,
      v_counterparty,
      p_payment_method,
      nullif(trim(coalesce(p_payment_reference, p_invoice_reference, '')), ''),
      v_eq.current_project_id,
      auth.uid(),
      auth.uid(),
      now(),
      v_date,
      nullif(trim(coalesce(p_notes, '')), '')
    ) returning * into v_tx;

    v_tx_id := v_tx.id;
    v_tx_code := v_tx.tx_code;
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
      case when v_tx_code is not null then ', recorded expense ' || v_tx_code else '' end || '.',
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
    raise exception 'Cannot cancel a maintenance log linked to a Finance expense.';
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

-- 7. Enable RLS & Policies
alter table public.equipment_assets enable row level security;
alter table public.equipment_assignments enable row level security;
alter table public.equipment_maintenance_logs enable row level security;
alter table public.equipment_history enable row level security;

-- equipment_assets
drop policy if exists equipment_assets_select on public.equipment_assets;
create policy equipment_assets_select on public.equipment_assets for select to authenticated
  using (public.has_equipment_perm());
drop policy if exists equipment_assets_insert on public.equipment_assets;
create policy equipment_assets_insert on public.equipment_assets for insert to authenticated
  with check (public.has_equipment_perm() and status = 'available');
drop policy if exists equipment_assets_update on public.equipment_assets;
create policy equipment_assets_update on public.equipment_assets for update to authenticated
  using (public.has_equipment_perm()) with check (public.has_equipment_perm());

-- equipment_assignments (read-only direct; RPC-only writes)
drop policy if exists equipment_assignments_select on public.equipment_assignments;
create policy equipment_assignments_select on public.equipment_assignments for select to authenticated
  using (public.has_equipment_perm());

-- equipment_maintenance_logs (read-only direct; RPC-only writes)
drop policy if exists equipment_maint_select on public.equipment_maintenance_logs;
create policy equipment_maint_select on public.equipment_maintenance_logs for select to authenticated
  using (public.has_equipment_perm());

-- equipment_history (append-only)
drop policy if exists equipment_history_select on public.equipment_history;
create policy equipment_history_select on public.equipment_history for select to authenticated
  using (public.has_equipment_perm());
drop policy if exists equipment_history_insert on public.equipment_history;
create policy equipment_history_insert on public.equipment_history for insert to authenticated
  with check (public.has_equipment_perm() and actor_id = auth.uid());

-- 8. Explicit Least-Privilege Grants
revoke all on table public.equipment_assets from public, anon;
revoke all on table public.equipment_assignments from public, anon;
revoke all on table public.equipment_maintenance_logs from public, anon;
revoke all on table public.equipment_history from public, anon;

grant select, insert, update on table public.equipment_assets to authenticated;
grant select on table public.equipment_assignments to authenticated;
grant select on table public.equipment_maintenance_logs to authenticated;
grant select, insert on table public.equipment_history to authenticated;

revoke all on function public.has_equipment_perm() from public;
revoke all on function public.is_trusted_equipment_rpc() from public;
revoke all on function public.checkout_equipment(uuid, uuid, uuid, text, text, date, date, public.equipment_condition, numeric, text, text) from public;
revoke all on function public.checkin_equipment(uuid, date, public.equipment_condition, numeric, text, text, boolean) from public;
revoke all on function public.cancel_equipment_assignment(uuid, text) from public;
revoke all on function public.update_equipment_status(uuid, public.equipment_status, public.equipment_condition, text) from public;
revoke all on function public.update_equipment_meter(uuid, numeric, text) from public;
revoke all on function public.create_maintenance_log(uuid, public.maintenance_type, text, text, uuid, text, date, numeric, boolean, text) from public;
revoke all on function public.start_maintenance_log(uuid, date) from public;
revoke all on function public.complete_maintenance_log(uuid, date, numeric, date, numeric, numeric, numeric, text, text, public.equipment_condition, boolean, text, boolean, public.payment_method, text) from public;
revoke all on function public.cancel_maintenance_log(uuid, text) from public;
revoke all on function public.link_transaction_to_maintenance(uuid, uuid, text) from public;

grant execute on function public.has_equipment_perm() to authenticated;
grant execute on function public.is_trusted_equipment_rpc() to authenticated;
grant execute on function public.checkout_equipment(uuid, uuid, uuid, text, text, date, date, public.equipment_condition, numeric, text, text) to authenticated;
grant execute on function public.checkin_equipment(uuid, date, public.equipment_condition, numeric, text, text, boolean) to authenticated;
grant execute on function public.cancel_equipment_assignment(uuid, text) to authenticated;
grant execute on function public.update_equipment_status(uuid, public.equipment_status, public.equipment_condition, text) to authenticated;
grant execute on function public.update_equipment_meter(uuid, numeric, text) to authenticated;
grant execute on function public.create_maintenance_log(uuid, public.maintenance_type, text, text, uuid, text, date, numeric, boolean, text) to authenticated;
grant execute on function public.start_maintenance_log(uuid, date) to authenticated;
grant execute on function public.complete_maintenance_log(uuid, date, numeric, date, numeric, numeric, numeric, text, text, public.equipment_condition, boolean, text, boolean, public.payment_method, text) to authenticated;
grant execute on function public.cancel_maintenance_log(uuid, text) to authenticated;
grant execute on function public.link_transaction_to_maintenance(uuid, uuid, text) to authenticated;

notify pgrst, 'reload schema';