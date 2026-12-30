-- Phase 06: Staff, Department, HR History & Site Supervisor Management

-- 1. Extend departments safely (compatible with existing Phase 03 table)
alter table public.departments
  add column if not exists description text,
  add column if not exists is_active boolean not null default true,
  add column if not exists updated_at timestamptz not null default now();

drop trigger if exists trg_departments_updated_at on public.departments;
create trigger trg_departments_updated_at
  before update on public.departments
  for each row execute function public.set_updated_at();

-- 2. Extend profiles with optional HR columns (nullable so existing rows remain untouched)
alter table public.profiles
  add column if not exists department_id uuid references public.departments (id) on delete set null,
  add column if not exists employee_code text,
  add column if not exists employment_type text,
  add column if not exists hire_date date,
  add column if not exists emergency_contact_name text,
  add column if not exists emergency_contact_phone text,
  add column if not exists address text,
  add column if not exists staff_notes text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_employment_type_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_employment_type_check
      check (
        employment_type is null
        or employment_type in ('full_time', 'part_time', 'contract', 'casual')
      );
  end if;
end $$;

create unique index if not exists idx_profiles_employee_code_unique
  on public.profiles (upper(trim(employee_code)))
  where employee_code is not null and char_length(trim(employee_code)) > 0;

create index if not exists idx_profiles_department_id
  on public.profiles (department_id);

-- 3. Immutable Staff HR History table
create table if not exists public.staff_history_logs (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  event_type text not null check (
    event_type in (
      'hired',
      'profile_updated',
      'role_changed',
      'department_changed',
      'status_changed',
      'note'
    )
  ),
  summary text not null check (char_length(trim(summary)) >= 2),
  details jsonb,
  effective_date date not null default current_date,
  created_at timestamptz not null default now()
);

create index if not exists idx_staff_history_logs_staff_created
  on public.staff_history_logs (staff_id, created_at desc);

-- 4. Guard privileged profile columns & prevent CEO lockout
create or replace function public.guard_profile_privileged_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role public.app_role := public.current_user_role();
  v_db_role text := current_setting('role', true);
begin
  -- Allow privileged SQL Editor / service_role maintenance
  if v_uid is null and v_db_role in ('postgres', 'service_role') then
    return new;
  end if;

  -- Prevent demoting a CEO account or suspending yourself
  if old.role_code = 'CEO'::public.app_role and new.role_code is distinct from old.role_code then
    raise exception 'CEO role cannot be reassigned directly.' using errcode = '42501';
  end if;

  if new.id = v_uid and new.account_status is distinct from old.account_status then
    raise exception 'You cannot suspend or change the status of your own account.' using errcode = '42501';
  end if;

  if v_role = 'CEO'::public.app_role then
    return new;
  end if;

  -- Non-CEO users cannot alter role, status, or email
  if new.role_code is distinct from old.role_code then
    raise exception 'Only the CEO can change staff roles.' using errcode = '42501';
  end if;

  if new.account_status is distinct from old.account_status then
    raise exception 'Only the CEO can suspend or reactivate staff accounts.' using errcode = '42501';
  end if;

  if new.email is distinct from old.email then
    raise exception 'Email address cannot be changed here.' using errcode = '42501';
  end if;

  if v_role = 'ADMIN'::public.app_role then
    if old.role_code <> 'SITE_SUPERVISOR'::public.app_role and new.id <> v_uid then
      raise exception 'Admin can only update Site Supervisor HR records.' using errcode = '42501';
    end if;
    return new;
  end if;

  -- SITE_SUPERVISOR self-update: only full_name and phone allowed
  if new.id <> v_uid then
    raise exception 'You can only update your own profile.' using errcode = '42501';
  end if;

  if new.department_id is distinct from old.department_id
     or new.employee_code is distinct from old.employee_code
     or new.employment_type is distinct from old.employment_type
     or new.hire_date is distinct from old.hire_date
     or new.job_title is distinct from old.job_title
     or new.staff_notes is distinct from old.staff_notes then
    raise exception 'Only management can edit employment and HR fields.' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_profiles_guard_privileged on public.profiles;
create trigger trg_profiles_guard_privileged
  before update on public.profiles
  for each row execute function public.guard_profile_privileged_fields();

-- 5. Automatic Audit + HR History logging on role/status/department changes
create or replace function public.audit_profile_management_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := auth.uid();
  v_actor_role public.app_role := public.current_user_role();
  v_old_dept text;
  v_new_dept text;
begin
  if new.role_code is distinct from old.role_code then
    insert into public.staff_history_logs (
      staff_id, actor_id, event_type, summary, details
    ) values (
      new.id,
      v_actor_id,
      'role_changed',
      'Role changed from ' || old.role_code::text || ' to ' || new.role_code::text,
      jsonb_build_object('before', old.role_code::text, 'after', new.role_code::text)
    );

    insert into public.audit_logs (
      actor_id, actor_role, action, entity_type, entity_id, before_data, after_data
    ) values (
      v_actor_id,
      v_actor_role,
      'staff.role_changed',
      'profiles',
      new.id,
      jsonb_build_object('role_code', old.role_code::text),
      jsonb_build_object('role_code', new.role_code::text)
    );
  end if;

  if new.account_status is distinct from old.account_status then
    insert into public.staff_history_logs (
      staff_id, actor_id, event_type, summary, details
    ) values (
      new.id,
      v_actor_id,
      'status_changed',
      'Account status changed from ' || old.account_status::text || ' to ' || new.account_status::text,
      jsonb_build_object('before', old.account_status::text, 'after', new.account_status::text)
    );

    insert into public.audit_logs (
      actor_id, actor_role, action, entity_type, entity_id, before_data, after_data
    ) values (
      v_actor_id,
      v_actor_role,
      'staff.status_changed',
      'profiles',
      new.id,
      jsonb_build_object('account_status', old.account_status::text),
      jsonb_build_object('account_status', new.account_status::text)
    );
  end if;

  if new.department_id is distinct from old.department_id then
    select name into v_old_dept from public.departments where id = old.department_id;
    select name into v_new_dept from public.departments where id = new.department_id;

    insert into public.staff_history_logs (
      staff_id, actor_id, event_type, summary, details
    ) values (
      new.id,
      v_actor_id,
      'department_changed',
      'Department changed from ' || coalesce(v_old_dept, 'Unassigned') || ' to ' || coalesce(v_new_dept, 'Unassigned'),
      jsonb_build_object(
        'before_id', old.department_id,
        'after_id', new.department_id,
        'before_name', v_old_dept,
        'after_name', v_new_dept
      )
    );

    insert into public.audit_logs (
      actor_id, actor_role, action, entity_type, entity_id, before_data, after_data
    ) values (
      v_actor_id,
      v_actor_role,
      'staff.department_changed',
      'profiles',
      new.id,
      jsonb_build_object('department_id', old.department_id, 'department_name', v_old_dept),
      jsonb_build_object('department_id', new.department_id, 'department_name', v_new_dept)
    );
  end if;

  return new;
end;
$$;

drop trigger if exists trg_profiles_audit_management on public.profiles;
create trigger trg_profiles_audit_management
  after update on public.profiles
  for each row execute function public.audit_profile_management_changes();

-- 6. Row Level Security
alter table public.departments enable row level security;
alter table public.profiles enable row level security;
alter table public.staff_history_logs enable row level security;

-- departments policies (permissive, additive)
drop policy if exists departments_select_phase06 on public.departments;
create policy departments_select_phase06 on public.departments
  for select to authenticated
  using (public.is_staff_active());

drop policy if exists departments_insert_mgmt on public.departments;
create policy departments_insert_mgmt on public.departments
  for insert to authenticated
  with check (public.is_ceo() or public.is_admin());

drop policy if exists departments_update_mgmt on public.departments;
create policy departments_update_mgmt on public.departments
  for update to authenticated
  using (public.is_ceo() or public.is_admin())
  with check (public.is_ceo() or public.is_admin());

drop policy if exists departments_delete_ceo on public.departments;
create policy departments_delete_ceo on public.departments
  for delete to authenticated
  using (public.is_ceo());

-- profiles management update policies (trigger enforces column-level rules)
drop policy if exists profiles_update_ceo_mgmt on public.profiles;
create policy profiles_update_ceo_mgmt on public.profiles
  for update to authenticated
  using (public.is_ceo())
  with check (public.is_ceo());

drop policy if exists profiles_update_admin_supervisors on public.profiles;
create policy profiles_update_admin_supervisors on public.profiles
  for update to authenticated
  using (
    public.is_admin()
    and role_code = 'SITE_SUPERVISOR'::public.app_role
  )
  with check (
    public.is_admin()
    and role_code = 'SITE_SUPERVISOR'::public.app_role
  );

-- staff_history_logs policies (management read/append only; immutable)
drop policy if exists staff_history_logs_select_mgmt on public.staff_history_logs;
create policy staff_history_logs_select_mgmt on public.staff_history_logs
  for select to authenticated
  using (public.is_ceo() or public.is_admin());

drop policy if exists staff_history_logs_insert_mgmt on public.staff_history_logs;
create policy staff_history_logs_insert_mgmt on public.staff_history_logs
  for insert to authenticated
  with check (
    (public.is_ceo() or public.is_admin())
    and (actor_id is null or actor_id = auth.uid())
  );

-- 7. Explicit Least-Privilege Grants (2026 Supabase grants policy; ZERO anon access)
grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on table
  public.departments,
  public.profiles
to authenticated;

grant select, insert on table
  public.staff_history_logs
to authenticated;

grant select, insert, update, delete on table
  public.departments,
  public.profiles,
  public.staff_history_logs
to service_role;

grant usage, select on all sequences in schema public to authenticated, service_role;