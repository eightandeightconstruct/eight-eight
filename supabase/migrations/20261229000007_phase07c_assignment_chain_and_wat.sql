-- Phase 07C: Mandatory Admin Verify -> CEO Final Approval Chain, Strict Separation of Duties,
-- CEO->Admin Delegation, and Nigeria Time (Africa/Lagos, WAT) Default Dates

-- 1. Add intermediate verification status
alter type public.assignment_status
  add value if not exists 'admin_verified' after 'submitted_for_review';

-- 2. Track Admin verification stamp separately from final CEO approval
alter table public.work_assignments
  add column if not exists verified_by uuid references public.profiles (id) on delete set null,
  add column if not exists verified_at timestamptz;

-- 3. Strict workflow & separation-of-duties trigger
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
      raise exception 'Only CEO or Admin can create assignments.' using errcode = '42501';
    end if;

    if new.assigned_by <> v_uid then
      raise exception 'assigned_by must match the signed-in manager.' using errcode = '42501';
    end if;

    select role_code, account_status into v_target_role, v_target_status
    from public.profiles
    where id = new.assigned_to;

    if v_target_status is distinct from 'active' then
      raise exception 'Assignments must be delegated to an active staff member.' using errcode = '22023';
    end if;

    if v_role = 'CEO'::public.app_role then
      if v_target_role not in ('SITE_SUPERVISOR'::public.app_role, 'ADMIN'::public.app_role) then
        raise exception 'CEO assignments must be delegated to an active Site Supervisor or Admin.' using errcode = '22023';
      end if;
    else
      if v_target_role is distinct from 'SITE_SUPERVISOR'::public.app_role then
        raise exception 'Admin can only delegate assignments to active Site Supervisors.' using errcode = '22023';
      end if;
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

    -- Case A & B: Assignee performing their OWN task (Site Supervisor OR Admin assigned by CEO)
    if old.assigned_to = v_uid and v_role in ('SITE_SUPERVISOR'::public.app_role, 'ADMIN'::public.app_role) then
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
         or new.require_evidence is distinct from old.require_evidence
         or new.review_note is distinct from old.review_note
         or new.reviewed_by is distinct from old.reviewed_by
         or new.reviewed_at is distinct from old.reviewed_at
         or new.verified_by is distinct from old.verified_by
         or new.verified_at is distinct from old.verified_at then
        raise exception 'Assignees can only update progress, notes, and submission status on their own task.' using errcode = '42501';
      end if;

      if new.status not in (
        'assigned'::public.assignment_status,
        'in_progress'::public.assignment_status,
        'submitted_for_review'::public.assignment_status
      ) then
        raise exception 'You cannot self-verify, complete, or cancel your own assignment.' using errcode = '42501';
      end if;

      if old.status = 'returned'::public.assignment_status
         and new.status = 'assigned'::public.assignment_status then
        raise exception 'Returned assignments must move to In Progress or Submitted for Review.' using errcode = '22023';
      end if;

      if new.status = 'submitted_for_review'::public.assignment_status
         and old.require_evidence = true
         and not exists (
           select 1 from public.assignment_evidence e
           where e.assignment_id = new.id
         ) then
        raise exception 'Attach at least one photo or video proof before submitting this assignment.' using errcode = '22023';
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

    -- Non-assignee Site Supervisor blocked
    if v_role = 'SITE_SUPERVISOR'::public.app_role then
      raise exception 'Site Supervisors can only update their own assignments.' using errcode = '42501';
    end if;

    -- Case C: Admin viewing/verifying someone else's assignment (strictly NO execution edits, NO complete/cancel/delete)
    if v_role = 'ADMIN'::public.app_role then
      if new.completed_quantity is distinct from old.completed_quantity
         or new.supervisor_note is distinct from old.supervisor_note then
        raise exception 'Admin cannot perform or alter a Site Supervisor''s work progress.' using errcode = '42501';
      end if;

      -- CEO-created assignments are strictly read-only for Admin metadata
      if old.assigned_by <> v_uid then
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
           or new.require_evidence is distinct from old.require_evidence then
          raise exception 'Admin is read-only on assignments delegated by the CEO.' using errcode = '42501';
        end if;
      end if;

      if new.status is distinct from old.status then
        if old.status <> 'submitted_for_review'::public.assignment_status then
          raise exception 'Admin can only verify or return assignments currently awaiting review.' using errcode = '42501';
        end if;

        if new.status not in (
          'admin_verified'::public.assignment_status,
          'returned'::public.assignment_status
        ) then
          raise exception 'Admin can only Verify & Send to CEO or Return for Correction.' using errcode = '42501';
        end if;

        if new.status = 'returned'::public.assignment_status
           and char_length(trim(coalesce(new.review_note, ''))) < 3 then
          raise exception 'Add a review note explaining what needs to be corrected.' using errcode = '22023';
        end if;

        if new.status = 'admin_verified'::public.assignment_status then
          new.verified_by := v_uid;
          new.verified_at := now();
          new.reviewed_by := v_uid;
          new.reviewed_at := now();
        else
          new.verified_by := null;
          new.verified_at := null;
          new.reviewed_by := v_uid;
          new.reviewed_at := now();
          new.completed_at := null;
        end if;
      end if;

      return new;
    end if;

    -- Case D: CEO final authority
    if new.assigned_to is distinct from old.assigned_to then
      select role_code, account_status into v_target_role, v_target_status
      from public.profiles
      where id = new.assigned_to;

      if v_target_status is distinct from 'active'
         or v_target_role not in ('SITE_SUPERVISOR'::public.app_role, 'ADMIN'::public.app_role) then
        raise exception 'CEO assignments must be delegated to an active Site Supervisor or Admin.' using errcode = '22023';
      end if;
    end if;

    if new.status = 'completed'::public.assignment_status
       and old.status is distinct from 'completed'::public.assignment_status then
      new.reviewed_by := v_uid;
      new.reviewed_at := now();
      new.completed_at := now();
    elsif new.status = 'returned'::public.assignment_status
       and old.status is distinct from 'returned'::public.assignment_status then
      if char_length(trim(coalesce(new.review_note, ''))) < 3 then
        raise exception 'Add a review note explaining what needs to be corrected.' using errcode = '22023';
      end if;
      new.verified_by := null;
      new.verified_at := null;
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

-- 4. Checklist guard: only assignee ticks/updates progress; CEO or creator-Admin edits items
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
  v_parent_creator uuid;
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
    select assigned_to, assigned_by, status into v_parent_owner, v_parent_creator, v_parent_status
    from public.work_assignments
    where id = old.assignment_id;

    if v_parent_status is null then return old; end if;

    if v_role = 'CEO'::public.app_role then return old; end if;

    if v_role = 'ADMIN'::public.app_role
       and v_parent_creator = v_uid
       and v_parent_owner <> v_uid
       and v_parent_status not in ('completed'::public.assignment_status, 'cancelled'::public.assignment_status) then
      return old;
    end if;

    raise exception 'Only the CEO (or creator Admin before closure) can delete checklist targets.' using errcode = '42501';
  end if;

  if tg_op = 'INSERT' then
    select assigned_to, assigned_by, status into v_parent_owner, v_parent_creator, v_parent_status
    from public.work_assignments
    where id = new.assignment_id;

    if v_parent_status is null then
      raise exception 'Parent assignment not found.' using errcode = '22023';
    end if;

    if v_role = 'CEO'::public.app_role then
      if new.is_completed then new.completed_at := coalesce(new.completed_at, now()); end if;
      return new;
    end if;

    if v_role = 'ADMIN'::public.app_role
       and v_parent_creator = v_uid
       and v_parent_owner <> v_uid
       and v_parent_status not in ('completed'::public.assignment_status, 'cancelled'::public.assignment_status) then
      if new.is_completed then new.completed_at := coalesce(new.completed_at, now()); end if;
      return new;
    end if;

    raise exception 'Only the CEO (or creator Admin before closure) can add checklist targets.' using errcode = '42501';
  end if;

  -- UPDATE: ticking/actual progress strictly restricted to the assigned performer
  select assigned_to, assigned_by, status into v_parent_owner, v_parent_creator, v_parent_status
  from public.work_assignments
  where id = old.assignment_id;

  if v_parent_owner <> v_uid then
    raise exception 'Only the assigned performer can tick or update checklist progress.' using errcode = '42501';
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
    raise exception 'Assignees can only update completion status and actual values.' using errcode = '42501';
  end if;

  if new.is_completed and not old.is_completed then
    new.completed_at := now();
  elsif not new.is_completed then
    new.completed_at := null;
  end if;

  return new;
end;
$$;

-- 5. Evidence table guard: only assignee (or CEO) can upload/remove proof
create or replace function public.guard_assignment_evidence_write()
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

  if tg_op = 'INSERT' then
    if new.uploaded_by <> v_uid then
      raise exception 'uploaded_by must match the signed-in user.' using errcode = '42501';
    end if;

    if new.storage_path not like (new.assignment_id::text || '/' || v_uid::text || '/%') then
      raise exception 'Invalid evidence storage path.' using errcode = '22023';
    end if;

    if new.media_type = 'image' and new.file_size_bytes > 10485760 then
      raise exception 'Photos must be 10 MB or smaller.' using errcode = '22023';
    end if;

    if new.media_type = 'video' and new.file_size_bytes > 52428800 then
      raise exception 'Videos must be 50 MB or smaller.' using errcode = '22023';
    end if;

    select assigned_to, status into v_parent_owner, v_parent_status
    from public.work_assignments
    where id = new.assignment_id;

    if v_parent_status is null then
      raise exception 'Parent assignment not found.' using errcode = '22023';
    end if;

    if v_role = 'CEO'::public.app_role then
      return new;
    end if;

    if v_parent_owner <> v_uid then
      raise exception 'Only the assigned performer or CEO can upload site proof.' using errcode = '42501';
    end if;

    if v_parent_status not in (
      'assigned'::public.assignment_status,
      'in_progress'::public.assignment_status,
      'returned'::public.assignment_status
    ) then
      raise exception 'Evidence is locked while awaiting review or after completion.' using errcode = '42501';
    end if;

    return new;
  end if;

  -- DELETE
  select assigned_to, status into v_parent_owner, v_parent_status
  from public.work_assignments
  where id = old.assignment_id;

  if v_parent_status is null then
    return old;
  end if;

  if v_role = 'CEO'::public.app_role then
    return old;
  end if;

  if v_parent_owner = v_uid
     and old.uploaded_by = v_uid
     and v_parent_status in (
       'assigned'::public.assignment_status,
       'in_progress'::public.assignment_status,
       'returned'::public.assignment_status
     ) then
    return old;
  end if;

  raise exception 'Only the CEO (or the assignee before submission) can remove site proof.' using errcode = '42501';
end;
$$;

-- 6. Storage RLS helpers aligned with separation of duties
create or replace function public.can_upload_assignment_path(p_object_name text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parts text[] := storage.foldername(p_object_name);
  v_assignment_id uuid;
  v_role public.app_role := public.current_user_role();
begin
  if auth.uid() is null or v_role is null or array_length(v_parts, 1) < 2 then
    return false;
  end if;

  if v_parts[1] !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;

  if v_parts[2] <> auth.uid()::text then
    return false;
  end if;

  v_assignment_id := v_parts[1]::uuid;

  if v_role = 'CEO'::public.app_role then
    return exists (select 1 from public.work_assignments a where a.id = v_assignment_id);
  end if;

  return exists (
    select 1 from public.work_assignments a
    where a.id = v_assignment_id
      and a.assigned_to = auth.uid()
      and a.status in (
        'assigned'::public.assignment_status,
        'in_progress'::public.assignment_status,
        'returned'::public.assignment_status
      )
  );
end;
$$;

create or replace function public.can_delete_assignment_path(p_object_name text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parts text[] := storage.foldername(p_object_name);
  v_assignment_id uuid;
  v_role public.app_role := public.current_user_role();
begin
  if auth.uid() is null or v_role is null or array_length(v_parts, 1) < 2 then
    return false;
  end if;

  if v_parts[1] !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;

  v_assignment_id := v_parts[1]::uuid;

  if v_role = 'CEO'::public.app_role then
    return true;
  end if;

  return v_parts[2] = auth.uid()::text and exists (
    select 1 from public.work_assignments a
    where a.id = v_assignment_id
      and a.assigned_to = auth.uid()
      and a.status in (
        'assigned'::public.assignment_status,
        'in_progress'::public.assignment_status,
        'returned'::public.assignment_status
      )
  );
end;
$$;

-- 7. Switch all date column defaults across public schema to Nigeria time (Africa/Lagos, WAT)
do $$
declare
  r record;
begin
  for r in
    select table_name, column_name
    from information_schema.columns
    where table_schema = 'public'
      and data_type = 'date'
      and column_name in ('work_date', 'report_date', 'effective_date', 'target_date')
  loop
    execute format(
      'alter table public.%I alter column %I set default ((now() at time zone ''Africa/Lagos'')::date)',
      r.table_name,
      r.column_name
    );
  end loop;
end $$;