-- Eight&Eight Phase 03: Authentication, Three-Role Model, Granular Permissions, Audit Logs & Public Intake
-- Run in Supabase SQL Editor or via Supabase CLI migration push.

create extension if not exists pgcrypto;

-- 1. Strict Enums (Only 3 official roles)
do $$
begin
  if not exists (select 1 from pg_type where typname = 'app_role') then
    create type public.app_role as enum ('CEO', 'ADMIN', 'SITE_SUPERVISOR');
  end if;
  if not exists (select 1 from pg_type where typname = 'account_status') then
    create type public.account_status as enum ('active', 'suspended', 'inactive');
  end if;
end
$$;

-- 2. Updated-at helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 3. Core Tables
create table if not exists public.roles (
  code public.app_role primary key,
  label text not null,
  description text not null,
  created_at timestamptz not null default now(),
  constraint roles_allowed_codes_chk check (code in ('CEO', 'ADMIN', 'SITE_SUPERVISOR'))
);

create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  full_name text not null,
  phone text,
  job_title text,
  role_code public.app_role not null references public.roles (code),
  department_id uuid references public.departments (id) on delete set null,
  account_status public.account_status not null default 'active',
  avatar_path text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_role_code on public.profiles (role_code);
create index if not exists idx_profiles_account_status on public.profiles (account_status);
create index if not exists idx_profiles_department_id on public.profiles (department_id);

create table if not exists public.permissions (
  key text primary key,
  label text not null,
  description text not null,
  category text not null,
  is_financial boolean not null default false,
  admin_configurable boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.role_permissions (
  role_code public.app_role not null references public.roles (code) on delete cascade,
  permission_key text not null references public.permissions (key) on delete cascade,
  granted boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (role_code, permission_key)
);

create table if not exists public.user_permissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  permission_key text not null references public.permissions (key) on delete cascade,
  granted boolean not null default false,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, permission_key)
);

create index if not exists idx_user_permissions_user_id on public.user_permissions (user_id);

create table if not exists public.permission_change_logs (
  id uuid primary key default gen_random_uuid(),
  target_user_id uuid not null references public.profiles (id) on delete cascade,
  permission_key text not null references public.permissions (key) on delete restrict,
  previous_value boolean not null,
  new_value boolean not null,
  changed_by uuid not null references public.profiles (id) on delete restrict,
  reason text,
  changed_at timestamptz not null default now()
);

create index if not exists idx_perm_change_logs_target on public.permission_change_logs (target_user_id, changed_at desc);
create index if not exists idx_perm_change_logs_changed_at on public.permission_change_logs (changed_at desc);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  actor_role public.app_role,
  action text not null,
  entity_type text not null,
  entity_id text,
  before_data jsonb,
  after_data jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created_at on public.audit_logs (created_at desc);
create index if not exists idx_audit_logs_entity on public.audit_logs (entity_type, entity_id);

-- Singleton company settings row (nullable fiscal defaults until confirmed by Eight&Eight)
create table if not exists public.company_settings (
  id boolean primary key default true check (id = true),
  company_name text not null default 'Eight&Eight',
  currency_code text,
  tax_rate numeric(5, 4) check (tax_rate is null or (tax_rate >= 0 and tax_rate <= 1)),
  contact_email text,
  contact_phone text,
  office_address text,
  invoice_prefix text,
  receipt_prefix text,
  quotation_prefix text,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

-- Public website intake tables (wired to Phase 02 forms)
create table if not exists public.contact_inquiries (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null,
  phone text,
  subject text not null,
  message text not null,
  status text not null default 'new' check (status in ('new', 'reviewed', 'archived')),
  reviewed_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.quotation_requests (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  company text,
  email text not null,
  phone text not null,
  service_category text not null,
  project_location text not null,
  estimated_budget text,
  target_timeline text,
  project_scope text not null,
  status text not null default 'new' check (status in ('new', 'reviewing', 'quoted', 'closed')),
  reviewed_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Seed Roles & 17 Granular Permissions (idempotent)
insert into public.roles (code, label, description)
values
  ('CEO', 'CEO (Super Admin)', 'Full executive and administrative platform authority, including Admin financial permissions.'),
  ('ADMIN', 'Admin (Manager & Secretary)', 'Daily operations, project coordination, report review gate, and CEO-controlled financial/supply permissions.'),
  ('SITE_SUPERVISOR', 'Site Supervisor', 'Field operations staff handling site monitoring, inspections, daily diaries, photos, and reports.')
on conflict (code) do update
set label = excluded.label,
    description = excluded.description;

insert into public.permissions (key, label, description, category, is_financial, admin_configurable, sort_order)
values
  ('finance.view_dashboard', 'View Financial Dashboard', 'Access financial overview totals, KPIs, and performance charts.', 'Financial Visibility & Calculation', true, true, 10),
  ('finance.view_transactions', 'View Transactions', 'View company and project financial transaction ledgers.', 'Financial Visibility & Calculation', true, true, 20),
  ('finance.calculate', 'Calculate Finances', 'Run financial calculations, summaries, and reconciliations.', 'Financial Visibility & Calculation', true, true, 30),
  ('finance.view_reports', 'View Financial Reports', 'Access and export financial summary and profitability reports.', 'Financial Visibility & Calculation', true, true, 40),
  ('finance.prepare_transaction', 'Prepare Transactions', 'Draft transaction entries prior to formal recording or approval.', 'Financial Operations & Controls', true, true, 50),
  ('finance.record_expenses', 'Record Expenses', 'Log operational and project expense entries.', 'Financial Operations & Controls', true, true, 60),
  ('finance.record_transaction', 'Record Transactions', 'Commit actual paid/received financial transaction records.', 'Financial Operations & Controls', true, true, 70),
  ('finance.manage_transactions', 'Manage Transactions', 'Edit metadata and organize transaction records within audit rules.', 'Financial Operations & Controls', true, true, 80),
  ('finance.approve_expense_requests', 'Approve Expense Requests', 'Approve or reject expense requests submitted by Site Supervisors.', 'Financial Operations & Controls', true, true, 90),
  ('finance.approve_payments', 'Approve Payments', 'Approve pending transactions or payments (does not release funds).', 'Financial Operations & Controls', true, true, 100),
  ('finance.authorise_payments', 'Authorise Payments', 'Authorise approved payments for execution (separate from release).', 'Financial Operations & Controls', true, true, 110),
  ('finance.release_money', 'Release Money', 'Execute or confirm disbursement of authorised company funds.', 'Financial Operations & Controls', true, true, 120),
  ('documents.generate_invoices', 'Generate Invoices', 'Create, issue, and export client invoices.', 'Document Generators', true, true, 130),
  ('documents.generate_receipts', 'Generate Receipts', 'Generate payment receipts linked to actual recorded payments.', 'Document Generators', true, true, 140),
  ('documents.generate_quotations', 'Generate Quotations', 'Prepare and issue formal project quotations.', 'Document Generators', true, true, 150),
  ('procurement.manage', 'Manage Procurement', 'Manage suppliers, purchase requests, and purchase orders.', 'Operations & Supply', false, true, 160),
  ('inventory.manage', 'Manage Inventory', 'Manage material stock levels, allocations, and transfers.', 'Operations & Supply', false, true, 170)
on conflict (key) do update
set label = excluded.label,
    description = excluded.description,
    category = excluded.category,
    is_financial = excluded.is_financial,
    admin_configurable = excluded.admin_configurable,
    sort_order = excluded.sort_order;

-- CEO gets all permissions; ADMIN and SITE_SUPERVISOR start fail-closed (false)
insert into public.role_permissions (role_code, permission_key, granted)
select r.code, p.key, (r.code = 'CEO')
from public.roles r
cross join public.permissions p
on conflict (role_code, permission_key) do update
set granted = case when excluded.role_code = 'CEO' then true else public.role_permissions.granted end;

insert into public.company_settings (id)
values (true)
on conflict (id) do nothing;

-- 5. SECURITY DEFINER Authorization Helpers (search_path = '' avoids hijacking; prevents RLS recursion)
create or replace function public.current_user_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role_code
  from public.profiles p
  where p.id = auth.uid()
    and p.account_status = 'active'
  limit 1;
$$;

create or replace function public.is_ceo()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_user_role() = 'CEO'::public.app_role, false);
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_user_role() = 'ADMIN'::public.app_role, false);
$$;

create or replace function public.is_staff_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_user_role() is not null;
$$;

create or replace function public.has_permission(p_permission_key text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role public.app_role;
  v_override boolean;
  v_default boolean;
begin
  v_role := public.current_user_role();

  if v_role is null then
    return false;
  end if;

  if v_role = 'CEO'::public.app_role then
    return true;
  end if;

  if v_role = 'SITE_SUPERVISOR'::public.app_role then
    return false;
  end if;

  select up.granted into v_override
  from public.user_permissions up
  where up.user_id = auth.uid()
    and up.permission_key = p_permission_key
  limit 1;

  if v_override is not null then
    return v_override;
  end if;

  select rp.granted into v_default
  from public.role_permissions rp
  where rp.role_code = 'ADMIN'::public.app_role
    and rp.permission_key = p_permission_key
  limit 1;

  return coalesce(v_default, false);
end;
$$;

-- 6. Privilege Escalation & Integrity Triggers
create or replace function public.guard_profile_privilege_escalation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_uid uuid := auth.uid();
  v_actor_role public.app_role;
begin
  -- Allow server-side SQL Editor / secret-key admin bootstrap
  if v_actor_uid is null then
    return new;
  end if;

  v_actor_role := public.current_user_role();

  if v_actor_role is null then
    raise exception 'Inactive or unauthorized account cannot modify profiles.' using errcode = '42501';
  end if;

  if tg_op = 'INSERT' then
    if v_actor_role = 'CEO'::public.app_role then
      return new;
    end if;
    if v_actor_role = 'ADMIN'::public.app_role and new.role_code = 'SITE_SUPERVISOR'::public.app_role then
      return new;
    end if;
    raise exception 'Only CEO can create CEO or ADMIN profiles.' using errcode = '42501';
  end if;

  if tg_op = 'UPDATE' then
    if v_actor_role = 'CEO'::public.app_role then
      if new.id = v_actor_uid and (new.role_code is distinct from old.role_code or new.account_status <> 'active'::public.account_status) then
        raise exception 'CEO cannot demote or suspend their own account.' using errcode = '42501';
      end if;
      return new;
    end if;

    if v_actor_role = 'ADMIN'::public.app_role then
      if new.id = v_actor_uid then
        if new.role_code is distinct from old.role_code
          or new.account_status is distinct from old.account_status
          or new.email is distinct from old.email then
          raise exception 'Admin cannot modify their own role, account status, or email.' using errcode = '42501';
        end if;
        return new;
      end if;

      if old.role_code = 'SITE_SUPERVISOR'::public.app_role
        and new.role_code = 'SITE_SUPERVISOR'::public.app_role then
        return new;
      end if;

      raise exception 'Admin can only manage Site Supervisor accounts.' using errcode = '42501';
    end if;

    -- SITE_SUPERVISOR can only update safe fields on their own profile
    if new.id = v_actor_uid
      and new.role_code is not distinct from old.role_code
      and new.account_status is not distinct from old.account_status
      and new.email is not distinct from old.email
      and new.department_id is not distinct from old.department_id
      and new.job_title is not distinct from old.job_title then
      return new;
    end if;

    raise exception 'Insufficient permissions to modify this profile.' using errcode = '42501';
  end if;

  return new;
end;
$$;

create or replace function public.guard_user_permissions_target()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target_role public.app_role;
begin
  select p.role_code into v_target_role
  from public.profiles p
  where p.id = new.user_id;

  if v_target_role is distinct from 'ADMIN'::public.app_role then
    raise exception 'Granular permission overrides apply only to ADMIN accounts.' using errcode = '22023';
  end if;
  return new;
end;
$$;

create or replace function public.prevent_authenticated_log_mutation()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null then
    raise exception 'Audit and permission change logs are immutable.' using errcode = '42501';
  end if;
  return coalesce(new, old);
end;
$$;

-- Attach triggers idempotently
drop trigger if exists trg_departments_updated_at on public.departments;
create trigger trg_departments_updated_at before update on public.departments
  for each row execute function public.set_updated_at();

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_profiles_guard on public.profiles;
create trigger trg_profiles_guard before insert or update on public.profiles
  for each row execute function public.guard_profile_privilege_escalation();

drop trigger if exists trg_user_permissions_updated_at on public.user_permissions;
create trigger trg_user_permissions_updated_at before update on public.user_permissions
  for each row execute function public.set_updated_at();

drop trigger if exists trg_user_permissions_target on public.user_permissions;
create trigger trg_user_permissions_target before insert or update on public.user_permissions
  for each row execute function public.guard_user_permissions_target();

drop trigger if exists trg_perm_logs_immutable on public.permission_change_logs;
create trigger trg_perm_logs_immutable before update or delete on public.permission_change_logs
  for each row execute function public.prevent_authenticated_log_mutation();

drop trigger if exists trg_audit_logs_immutable on public.audit_logs;
create trigger trg_audit_logs_immutable before update or delete on public.audit_logs
  for each row execute function public.prevent_authenticated_log_mutation();

drop trigger if exists trg_company_settings_updated_at on public.company_settings;
create trigger trg_company_settings_updated_at before update on public.company_settings
  for each row execute function public.set_updated_at();

drop trigger if exists trg_contact_inquiries_updated_at on public.contact_inquiries;
create trigger trg_contact_inquiries_updated_at before update on public.contact_inquiries
  for each row execute function public.set_updated_at();

drop trigger if exists trg_quotation_requests_updated_at on public.quotation_requests;
create trigger trg_quotation_requests_updated_at before update on public.quotation_requests
  for each row execute function public.set_updated_at();

-- 7. Atomic CEO RPC for Toggling Admin Permissions + Writing Immutable Logs
create or replace function public.set_admin_permission(
  p_target_user_id uuid,
  p_permission_key text,
  p_granted boolean,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := auth.uid();
  v_target_role public.app_role;
  v_configurable boolean;
  v_previous boolean;
begin
  if not public.is_ceo() then
    raise exception 'Only the CEO can modify Admin permissions.' using errcode = '42501';
  end if;

  select p.role_code into v_target_role
  from public.profiles p
  where p.id = p_target_user_id;

  if v_target_role is null then
    raise exception 'Target staff account not found.' using errcode = '22023';
  end if;

  if v_target_role <> 'ADMIN'::public.app_role then
    raise exception 'Granular permissions can only be toggled for ADMIN accounts.' using errcode = '22023';
  end if;

  select perm.admin_configurable into v_configurable
  from public.permissions perm
  where perm.key = p_permission_key;

  if v_configurable is null then
    raise exception 'Unknown permission key: %', p_permission_key using errcode = '22023';
  end if;

  if not v_configurable then
    raise exception 'Permission % is not configurable.', p_permission_key using errcode = '42501';
  end if;

  select coalesce(
    (
      select up.granted
      from public.user_permissions up
      where up.user_id = p_target_user_id
        and up.permission_key = p_permission_key
    ),
    (
      select rp.granted
      from public.role_permissions rp
      where rp.role_code = 'ADMIN'::public.app_role
        and rp.permission_key = p_permission_key
    ),
    false
  ) into v_previous;

  insert into public.user_permissions (user_id, permission_key, granted, updated_by)
  values (p_target_user_id, p_permission_key, p_granted, v_actor_id)
  on conflict (user_id, permission_key) do update
  set granted = excluded.granted,
      updated_by = excluded.updated_by,
      updated_at = now();

  if v_previous is distinct from p_granted then
    insert into public.permission_change_logs (
      target_user_id,
      permission_key,
      previous_value,
      new_value,
      changed_by,
      reason
    ) values (
      p_target_user_id,
      p_permission_key,
      v_previous,
      p_granted,
      v_actor_id,
      nullif(trim(coalesce(p_reason, '')), '')
    );

    insert into public.audit_logs (
      actor_id,
      actor_role,
      action,
      entity_type,
      entity_id,
      before_data,
      after_data,
      metadata
    ) values (
      v_actor_id,
      'CEO'::public.app_role,
      'admin_permission.updated',
      'user_permissions',
      p_target_user_id::text,
      jsonb_build_object('permission_key', p_permission_key, 'granted', v_previous),
      jsonb_build_object('permission_key', p_permission_key, 'granted', p_granted),
      jsonb_build_object('reason', nullif(trim(coalesce(p_reason, '')), ''))
    );
  end if;

  return jsonb_build_object(
    'target_user_id', p_target_user_id,
    'permission_key', p_permission_key,
    'previous_value', v_previous,
    'new_value', p_granted,
    'changed', (v_previous is distinct from p_granted)
  );
end;
$$;

revoke all on function public.set_admin_permission(uuid, text, boolean, text) from public, anon;
grant execute on function public.set_admin_permission(uuid, text, boolean, text) to authenticated;

-- 8. Row Level Security (RLS)
alter table public.roles enable row level security;
alter table public.departments enable row level security;
alter table public.profiles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.user_permissions enable row level security;
alter table public.permission_change_logs enable row level security;
alter table public.audit_logs enable row level security;
alter table public.company_settings enable row level security;
alter table public.contact_inquiries enable row level security;
alter table public.quotation_requests enable row level security;

-- roles & permissions catalogs
drop policy if exists roles_select_auth on public.roles;
create policy roles_select_auth on public.roles
  for select to authenticated using (true);

drop policy if exists permissions_select_auth on public.permissions;
create policy permissions_select_auth on public.permissions
  for select to authenticated using (public.is_staff_active());

drop policy if exists role_permissions_select_auth on public.role_permissions;
create policy role_permissions_select_auth on public.role_permissions
  for select to authenticated using (public.is_staff_active());

-- departments
drop policy if exists departments_select_active on public.departments;
create policy departments_select_active on public.departments
  for select to authenticated using (public.is_staff_active());

drop policy if exists departments_manage_ceo_admin on public.departments;
create policy departments_manage_ceo_admin on public.departments
  for all to authenticated
  using (public.is_ceo() or public.is_admin())
  with check (public.is_ceo() or public.is_admin());

-- profiles (users can always read their own row so the UI can show a suspended state cleanly)
drop policy if exists profiles_select_policy on public.profiles;
create policy profiles_select_policy on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_ceo() or public.is_admin());

drop policy if exists profiles_insert_policy on public.profiles;
create policy profiles_insert_policy on public.profiles
  for insert to authenticated
  with check (
    public.is_ceo()
    or (public.is_admin() and role_code = 'SITE_SUPERVISOR'::public.app_role)
  );

drop policy if exists profiles_update_policy on public.profiles;
create policy profiles_update_policy on public.profiles
  for update to authenticated
  using (
    public.is_ceo()
    or (public.is_admin() and (id = auth.uid() or role_code = 'SITE_SUPERVISOR'::public.app_role))
    or id = auth.uid()
  )
  with check (
    public.is_ceo()
    or (public.is_admin() and (id = auth.uid() or role_code = 'SITE_SUPERVISOR'::public.app_role))
    or id = auth.uid()
  );

drop policy if exists profiles_delete_ceo on public.profiles;
create policy profiles_delete_ceo on public.profiles
  for delete to authenticated
  using (public.is_ceo() and id <> auth.uid());

-- user_permissions (Admin reads own; CEO manages all Admin overrides)
drop policy if exists user_permissions_select on public.user_permissions;
create policy user_permissions_select on public.user_permissions
  for select to authenticated
  using (public.is_ceo() or user_id = auth.uid());

drop policy if exists user_permissions_write_ceo on public.user_permissions;
create policy user_permissions_write_ceo on public.user_permissions
  for all to authenticated
  using (public.is_ceo())
  with check (public.is_ceo());

-- permission_change_logs & audit_logs (CEO read-only; inserts happen via RPC/server)
drop policy if exists perm_logs_select_ceo on public.permission_change_logs;
create policy perm_logs_select_ceo on public.permission_change_logs
  for select to authenticated using (public.is_ceo());

drop policy if exists audit_logs_select_ceo on public.audit_logs;
create policy audit_logs_select_ceo on public.audit_logs
  for select to authenticated using (public.is_ceo());

-- company_settings (active staff read; CEO updates)
drop policy if exists company_settings_select_active on public.company_settings;
create policy company_settings_select_active on public.company_settings
  for select to authenticated using (public.is_staff_active());

drop policy if exists company_settings_update_ceo on public.company_settings;
create policy company_settings_update_ceo on public.company_settings
  for update to authenticated
  using (public.is_ceo())
  with check (public.is_ceo());

-- public website intake (anon insert-only; CEO/ADMIN read & review)
drop policy if exists contact_inquiries_insert_public on public.contact_inquiries;
create policy contact_inquiries_insert_public on public.contact_inquiries
  for insert to anon, authenticated
  with check (status = 'new');

drop policy if exists contact_inquiries_select_staff on public.contact_inquiries;
create policy contact_inquiries_select_staff on public.contact_inquiries
  for select to authenticated using (public.is_ceo() or public.is_admin());

drop policy if exists contact_inquiries_update_staff on public.contact_inquiries;
create policy contact_inquiries_update_staff on public.contact_inquiries
  for update to authenticated
  using (public.is_ceo() or public.is_admin())
  with check (public.is_ceo() or public.is_admin());

drop policy if exists quotation_requests_insert_public on public.quotation_requests;
create policy quotation_requests_insert_public on public.quotation_requests
  for insert to anon, authenticated
  with check (status = 'new');

drop policy if exists quotation_requests_select_staff on public.quotation_requests;
create policy quotation_requests_select_staff on public.quotation_requests
  for select to authenticated using (public.is_ceo() or public.is_admin());

drop policy if exists quotation_requests_update_staff on public.quotation_requests;
create policy quotation_requests_update_staff on public.quotation_requests
  for update to authenticated
  using (public.is_ceo() or public.is_admin())
  with check (public.is_ceo() or public.is_admin());