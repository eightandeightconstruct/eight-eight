-- Phase 07: Assignment and Daily Target System

-- 1. Enums
do $$
begin
  if not exists (
    select 1 from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typname = 'assignment_priority'
  ) then
    create type public.assignment_priority as enum ('low', 'normal', 'high', 'urgent');
  end if;

  if not exists (
    select 1 from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typname = 'assignment_status'
  ) then
    create type public.assignment_status as enum (
      'assigned',
      'in_progress',
      'submitted_for_review',
      'completed',
      'returned',
      'cancelled'
    );
  end if;
end $$;

-- 2. Work Assignments table
create table if not exists public.work_assignments (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) >= 3),
  description text,
  site_location text not null check (char_length(trim(site_location)) >= 2),
  department_id uuid references public.departments (id) on delete set null,
  assigned_to uuid not null references public.profiles (id) on delete restrict,
  assigned_by uuid not null references public.profiles (id) on delete restrict,
  target_date date not null default current_date,
  due_time text check (due_time is null or due_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  priority public.assignment_priority not null default 'normal',
  status public.assignment_status not null default 'assigned',
  daily_target_summary text,
  target_metric_label text,
  target_quantity numeric(12, 2) check (target_quantity is null or target_quantity >= 0),
  completed_quantity numeric(12, 2) not null default 0 check (completed_quantity >= 0),
  supervisor_note text,
  review_note text,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  started_at timestamptz,
  submitted_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_work_assignments_assigned_to_date
  on public.work_assignments (assigned_to, target_date desc, created_at desc);
create index if not exists idx_work_assignments_status_date
  on public.work_assignments (status, target_date desc);

-- 3. Daily Target Checklist items inside each assignment
create table if not exists public.assignment_targets (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.work_assignments (id) on delete cascade,
  title text not null check (char_length(trim(title)) >= 2),
  unit text,
  target_value numeric(12, 2) check (target_value is null or target_value >= 0),
  actual_value numeric(12, 2) not null default 0 check (actual_value >= 0),
  is_completed boolean not null default false,
  completed_at timestamptz,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_assignment_targets_assignment_sort
  on public.assignment_targets (assignment_id, sort_order asc, created_at asc);

-- 4. Updated-at triggers (reuse Phase 03 helper)
drop trigger if exists trg_work_assignments_updated_at on public.work_assignments;
create trigger trg_work_assignments_updated_at
  before update on public.work_assignments
  for each row execute function public.set_updated_at();

drop trigger if exists trg_assignment_targets_updated_at on public.assignment_targets;
create trigger trg_assignment_targets_updated_at
  before update on public.assignment_targets
  for each row execute function public.set_updated_at();

-- 5. Strict Workflow & Role Guard for work_assignments
create or replace function public.guard_work_assignment_workflow()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role public.app_role := public.current_user_role();
  v_db_role text := current_setting('role', true);
  v_target_role public.app_role;
  v_target_status text;
begin
  if v_uid is null and v_db_role in ('postgres', 'service_role') then
    return new;
  end if;

  if v_role is null then
    raise exception 'Active staff role required.' using errcode = '42501';
  end if;

  if tg_op = 'INSERT' then
    if v_role not in ('CEO'::public.app_role, 'ADMIN'::public.app_role) then
      raise exception 'Only CEO or Admin can assign work to Site Supervisors.' using errcode = '42501';
    end if;

    if new.assigned_by <> v_uid then
      raise exception 'assigned_by must match the signed-in manager.' using errcode = '42501';
    end if;

    select role_code, account_status into v_target_role, v_target_status
    from public.profiles
    where id = new.assigned_to;

    if v_target_role is distinct from 'SITE_SUPERVISOR'::public.app_role
       or v_target_status is distinct from 'active' then
      raise exception 'Assignments must be delegated to an active Site Supervisor.' using errcode = '22023';
    end if;

    if new.status <> 'assigned'::public.assignment_status then
      raise exception 'New assignments must start with status assigned.' using errcode = '22023';
    end if;

    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.assigned_by <> old.assigned_by then
      raise exception 'Assignment creator cannot be changed.' using errcode = '42501';
    end if;

    if v_role = 'SITE_SUPERVISOR'::public.app_role then
      if old.assigned_to <> v_uid then
        raise exception 'Site Supervisors can only update their own assignments.' using errcode = '42501';
      end if;

      if old.status not in (
        'assigned'::public.assignment_status,
        'in_progress'::public.assignment_status,
        'returned'::public.assignment_status
      ) then
        raise exception 'This assignment is locked and cannot be edited right now.' using errcode = '42501';
      end if;

      if new.title is distinct from old.title
         or new.description is distinct from old.description
         or new.site_location is distinct from old.site_location
         or new.department_id is distinct from old.department_id
         or new.assigned_to is distinct from old.assigned_to
         or new.target_date is distinct from old.target_date
         or new.due_time is distinct from old.due_time
         or new.priority is distinct from old.priority
         or new.daily_target_summary is distinct from old.daily_target_summary
         or new.target_metric_label is distinct from old.target_metric_label
         or new.target_quantity is distinct from old.target_quantity
         or new.review_note is distinct from old.review_note
         or new.reviewed_by is distinct from old.reviewed_by
         or new.reviewed_at is distinct from old.reviewed_at then
        raise exception 'Site Supervisors can only update progress, notes, and status.' using errcode = '42501';
      end if;

      if new.status not in (
        'assigned'::public.assignment_status,
        'in_progress'::public.assignment_status,
        'submitted_for_review'::public.assignment_status
      ) then
        raise exception 'Site Supervisors cannot mark assignments completed or cancelled.' using errcode = '42501';
      end if;

      if old.status = 'returned'::public.assignment_status
         and new.status = 'assigned'::public.assignment_status then
        raise exception 'Returned assignments must move to In Progress or Submitted for Review.' using errcode = '22023';
      end if;

      if new.status = 'in_progress'::public.assignment_status
         and old.started_at is null then
        new.started_at := now();
      end if;

      if new.status = 'submitted_for_review'::public.assignment_status
         and old.status is distinct from 'submitted_for_review'::public.assignment_status then
        new.started_at := coalesce(old.started_at, now());
        new.submitted_at := now();
      end if;

      return new;
    end if;

    -- CEO / ADMIN updates
    if old.status = 'completed'::public.assignment_status
       and new.status is distinct from old.status
       and v_role <> 'CEO'::public.app_role then
      raise exception 'Only the CEO can reopen a completed assignment.' using errcode = '42501';
    end if;

    if new.assigned_to is distinct from old.assigned_to then
      select role_code, account_status into v_target_role, v_target_status
      from public.profiles
      where id = new.assigned_to;

      if v_target_role is distinct from 'SITE_SUPERVISOR'::public.app_role
         or v_target_status is distinct from 'active' then
        raise exception 'Assignments must be delegated to an active Site Supervisor.' using errcode = '22023';
      end if;
    end if;

    if new.status = 'completed'::public.assignment_status
       and old.status is distinct from 'completed'::public.assignment_status then
      new.reviewed_by := v_uid;
      new.reviewed_at := now();
      new.completed_at := now();
    elsif new.status = 'returned'::public.assignment_status
       and old.status is distinct from 'returned'::public.assignment_status then
      new.reviewed_by := v_uid;
      new.reviewed_at := now();
      new.completed_at := null;
    elsif new.status in ('assigned'::public.assignment_status, 'in_progress'::public.assignment_status)
       and old.status = 'completed'::public.assignment_status then
      new.completed_at := null;
    end if;

    return new;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_work_assignments_workflow on public.work_assignments;
create trigger trg_work_assignments_workflow
  before insert or update on public.work_assignments
  for each row execute function public.guard_work_assignment_workflow();

-- 6. Guard for assignment_targets checklist items
create or replace function public.guard_assignment_target_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role public.app_role := public.current_user_role();
  v_db_role text := current_setting('role', true);
  v_parent_owner uuid;
  v_parent_status public.assignment_status;
begin
  if v_uid is null and v_db_role in ('postgres', 'service_role') then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if v_role is null then
    raise exception 'Active staff role required.' using errcode = '42501';
  end if;

  if tg_op = 'DELETE' then
    if v_role not in ('CEO'::public.app_role, 'ADMIN'::public.app_role) then
      raise exception 'Only CEO or Admin can delete target checklist items.' using errcode = '42501';
    end if;
    return old;
  end if;

  if tg_op = 'INSERT' then
    if v_role not in ('CEO'::public.app_role, 'ADMIN'::public.app_role) then
      raise exception 'Only CEO or Admin can add target checklist items.' using errcode = '42501';
    end if;
    if new.is_completed then
      new.completed_at := coalesce(new.completed_at, now());
    end if;
    return new;
  end if;

  -- UPDATE
  select assigned_to, status into v_parent_owner, v_parent_status
  from public.work_assignments
  where id = old.assignment_id;

  if v_role = 'SITE_SUPERVISOR'::public.app_role then
    if v_parent_owner <> v_uid then
      raise exception 'You can only update targets on your own assignments.' using errcode = '42501';
    end if;
    if v_parent_status not in (
      'assigned'::public.assignment_status,
      'in_progress'::public.assignment_status,
      'returned'::public.assignment_status
    ) then
      raise exception 'Target checklist is locked while awaiting review or after completion.' using errcode = '42501';
    end if;
    if new.assignment_id is distinct from old.assignment_id
       or new.title is distinct from old.title
       or new.unit is distinct from old.unit
       or new.target_value is distinct from old.target_value
       or new.sort_order is distinct from old.sort_order then
      raise exception 'Site Supervisors can only update completion status and actual values.' using errcode = '42501';
    end if;
  end if;

  if new.is_completed and not old.is_completed then
    new.completed_at := now();
  elsif not new.is_completed then
    new.completed_at := null;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_assignment_targets_guard on public.assignment_targets;
create trigger trg_assignment_targets_guard
  before insert or update or delete on public.assignment_targets
  for each row execute function public.guard_assignment_target_write();

-- 7. Automatic Immutable Audit Logging
create or replace function public.audit_work_assignment_transition()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_action text;
  v_prev_status text := case when tg_op = 'UPDATE' then old.status::text else null end;
begin
  if tg_op = 'INSERT' then
    v_action := 'assignment.created';
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    v_action := 'assignment.' || new.status::text;
  end if;

  if v_action is not null then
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
      auth.uid(),
      public.current_user_role(),
      v_action,
      'work_assignments',
      new.id,
      case when v_prev_status is null then null else jsonb_build_object('status', v_prev_status) end,
      jsonb_build_object(
        'status', new.status::text,
        'title', new.title,
        'site_location', new.site_location,
        'target_date', new.target_date,
        'assigned_to', new.assigned_to
      ),
      jsonb_build_object(
        'priority', new.priority::text,
        'completed_quantity', new.completed_quantity,
        'target_quantity', new.target_quantity
      )
    );
  end if;

  return new;
end;
$$;

drop trigger if exists trg_work_assignments_audit on public.work_assignments;
create trigger trg_work_assignments_audit
  after insert or update on public.work_assignments
  for each row execute function public.audit_work_assignment_transition();

-- 8. Row Level Security
alter table public.work_assignments enable row level security;
alter table public.assignment_targets enable row level security;

-- work_assignments policies
drop policy if exists work_assignments_select on public.work_assignments;
create policy work_assignments_select on public.work_assignments
  for select to authenticated
  using (assigned_to = auth.uid() or public.is_ceo() or public.is_admin());

drop policy if exists work_assignments_insert on public.work_assignments;
create policy work_assignments_insert on public.work_assignments
  for insert to authenticated
  with check (
    (public.is_ceo() or public.is_admin())
    and assigned_by = auth.uid()
  );

drop policy if exists work_assignments_update on public.work_assignments;
create policy work_assignments_update on public.work_assignments
  for update to authenticated
  using (assigned_to = auth.uid() or public.is_ceo() or public.is_admin())
  with check (assigned_to = auth.uid() or public.is_ceo() or public.is_admin());

drop policy if exists work_assignments_delete_ceo on public.work_assignments;
create policy work_assignments_delete_ceo on public.work_assignments
  for delete to authenticated
  using (public.is_ceo());

-- assignment_targets policies
drop policy if exists assignment_targets_select on public.assignment_targets;
create policy assignment_targets_select on public.assignment_targets
  for select to authenticated
  using (
    exists (
      select 1 from public.work_assignments a
      where a.id = assignment_id
        and (a.assigned_to = auth.uid() or public.is_ceo() or public.is_admin())
    )
  );

drop policy if exists assignment_targets_insert on public.assignment_targets;
create policy assignment_targets_insert on public.assignment_targets
  for insert to authenticated
  with check (public.is_ceo() or public.is_admin());

drop policy if exists assignment_targets_update on public.assignment_targets;
create policy assignment_targets_update on public.assignment_targets
  for update to authenticated
  using (
    exists (
      select 1 from public.work_assignments a
      where a.id = assignment_id
        and (a.assigned_to = auth.uid() or public.is_ceo() or public.is_admin())
    )
  )
  with check (
    exists (
      select 1 from public.work_assignments a
      where a.id = assignment_id
        and (a.assigned_to = auth.uid() or public.is_ceo() or public.is_admin())
    )
  );

drop policy if exists assignment_targets_delete on public.assignment_targets;
create policy assignment_targets_delete on public.assignment_targets
  for delete to authenticated
  using (public.is_ceo() or public.is_admin());

-- 9. Explicit Least-Privilege Grants (2026 Supabase grants policy; ZERO anon access)
grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on table
  public.work_assignments,
  public.assignment_targets
to authenticated;

grant select, insert, update, delete on table
  public.work_assignments,
  public.assignment_targets
to service_role;

grant usage, select on all sequences in schema public to authenticated, service_role;