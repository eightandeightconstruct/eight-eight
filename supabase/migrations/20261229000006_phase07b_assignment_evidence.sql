-- Phase 07B: Assignment Photo & Video Verification Evidence

-- 1. Optional proof requirement flag on work_assignments
alter table public.work_assignments
  add column if not exists require_evidence boolean not null default false;

-- 2. Evidence metadata table
create table if not exists public.assignment_evidence (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.work_assignments (id) on delete cascade,
  uploaded_by uuid not null references public.profiles (id) on delete restrict,
  storage_path text not null unique,
  media_type text not null check (media_type in ('image', 'video')),
  mime_type text not null check (
    mime_type in (
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/heic',
      'image/heif',
      'video/mp4',
      'video/webm',
      'video/quicktime'
    )
  ),
  file_name text not null check (char_length(trim(file_name)) >= 1 and char_length(file_name) <= 255),
  file_size_bytes bigint not null check (file_size_bytes > 0 and file_size_bytes <= 52428800),
  caption text check (caption is null or char_length(caption) <= 300),
  created_at timestamptz not null default now()
);

create index if not exists idx_assignment_evidence_assignment
  on public.assignment_evidence (assignment_id, created_at asc);

-- 3. Private Storage bucket (50 MB max; images + videos only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'assignment-evidence',
  'assignment-evidence',
  false,
  52428800,
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/heic',
    'image/heif',
    'video/mp4',
    'video/webm',
    'video/quicktime'
  ]
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- 4. Update work_assignments workflow guard to enforce require_evidence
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
         or new.require_evidence is distinct from old.require_evidence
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

-- 5. Table write guard for assignment_evidence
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

    if v_role = 'SITE_SUPERVISOR'::public.app_role then
      if v_parent_owner <> v_uid then
        raise exception 'You can only attach proof to your own assignments.' using errcode = '42501';
      end if;
      if v_parent_status not in (
        'assigned'::public.assignment_status,
        'in_progress'::public.assignment_status,
        'returned'::public.assignment_status
      ) then
        raise exception 'Evidence is locked while awaiting review or after completion.' using errcode = '42501';
      end if;
    end if;

    return new;
  end if;

  -- DELETE
  select assigned_to, status into v_parent_owner, v_parent_status
  from public.work_assignments
  where id = old.assignment_id;

  if v_parent_status is null then
    -- Parent row deleted via cascade
    return old;
  end if;

  if v_role = 'CEO'::public.app_role then
    return old;
  end if;

  if v_role = 'ADMIN'::public.app_role then
    if v_parent_status = 'completed'::public.assignment_status and old.uploaded_by <> v_uid then
      raise exception 'Only the CEO can remove proof from a completed assignment.' using errcode = '42501';
    end if;
    return old;
  end if;

  if v_role = 'SITE_SUPERVISOR'::public.app_role then
    if v_parent_owner <> v_uid or old.uploaded_by <> v_uid then
      raise exception 'You can only remove your own uploaded proof.' using errcode = '42501';
    end if;
    if v_parent_status not in (
      'assigned'::public.assignment_status,
      'in_progress'::public.assignment_status,
      'returned'::public.assignment_status
    ) then
      raise exception 'Proof is locked after submission.' using errcode = '42501';
    end if;
    return old;
  end if;

  raise exception 'Unauthorized.' using errcode = '42501';
end;
$$;

drop trigger if exists trg_assignment_evidence_guard on public.assignment_evidence;
create trigger trg_assignment_evidence_guard
  before insert or delete on public.assignment_evidence
  for each row execute function public.guard_assignment_evidence_write();

-- 6. Audit logging for evidence added / removed
create or replace function public.audit_assignment_evidence_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.audit_logs (
      actor_id, actor_role, action, entity_type, entity_id,
      before_data, after_data, metadata
    ) values (
      auth.uid(),
      public.current_user_role(),
      'assignment.evidence_added',
      'work_assignments',
      new.assignment_id,
      null,
      jsonb_build_object(
        'evidence_id', new.id,
        'media_type', new.media_type,
        'file_name', new.file_name,
        'storage_path', new.storage_path
      ),
      jsonb_build_object(
        'mime_type', new.mime_type,
        'file_size_bytes', new.file_size_bytes,
        'caption', new.caption
      )
    );
    return new;
  end if;

  -- DELETE (skip if parent assignment itself was just cascade-deleted)
  if exists (select 1 from public.work_assignments where id = old.assignment_id) then
    insert into public.audit_logs (
      actor_id, actor_role, action, entity_type, entity_id,
      before_data, after_data, metadata
    ) values (
      auth.uid(),
      public.current_user_role(),
      'assignment.evidence_removed',
      'work_assignments',
      old.assignment_id,
      jsonb_build_object(
        'evidence_id', old.id,
        'media_type', old.media_type,
        'file_name', old.file_name,
        'storage_path', old.storage_path
      ),
      null,
      jsonb_build_object('file_size_bytes', old.file_size_bytes)
    );
  end if;

  return old;
end;
$$;

drop trigger if exists trg_assignment_evidence_audit on public.assignment_evidence;
create trigger trg_assignment_evidence_audit
  after insert or delete on public.assignment_evidence
  for each row execute function public.audit_assignment_evidence_change();

-- 7. Table RLS policies
alter table public.assignment_evidence enable row level security;

drop policy if exists assignment_evidence_select on public.assignment_evidence;
create policy assignment_evidence_select on public.assignment_evidence
  for select to authenticated
  using (
    exists (
      select 1 from public.work_assignments a
      where a.id = assignment_id
        and (a.assigned_to = auth.uid() or public.is_ceo() or public.is_admin())
    )
  );

drop policy if exists assignment_evidence_insert on public.assignment_evidence;
create policy assignment_evidence_insert on public.assignment_evidence
  for insert to authenticated
  with check (
    uploaded_by = auth.uid()
    and exists (
      select 1 from public.work_assignments a
      where a.id = assignment_id
        and (a.assigned_to = auth.uid() or public.is_ceo() or public.is_admin())
    )
  );

drop policy if exists assignment_evidence_delete on public.assignment_evidence;
create policy assignment_evidence_delete on public.assignment_evidence
  for delete to authenticated
  using (
    public.is_ceo()
    or public.is_admin()
    or uploaded_by = auth.uid()
  );

-- 8. Safe path-check helpers for storage.objects RLS
create or replace function public.can_access_assignment_path(p_object_name text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parts text[] := storage.foldername(p_object_name);
  v_assignment_id uuid;
begin
  if auth.uid() is null or array_length(v_parts, 1) < 2 then
    return false;
  end if;

  if v_parts[1] !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;

  v_assignment_id := v_parts[1]::uuid;

  return exists (
    select 1 from public.work_assignments a
    where a.id = v_assignment_id
      and (a.assigned_to = auth.uid() or public.is_ceo() or public.is_admin())
  );
end;
$$;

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

  if v_role in ('CEO'::public.app_role, 'ADMIN'::public.app_role) then
    return exists (
      select 1 from public.work_assignments a where a.id = v_assignment_id
    );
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

  if v_role = 'ADMIN'::public.app_role then
    return v_parts[2] = auth.uid()::text or exists (
      select 1 from public.work_assignments a
      where a.id = v_assignment_id
        and a.status <> 'completed'::public.assignment_status
    );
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

drop policy if exists assignment_evidence_storage_select on storage.objects;
create policy assignment_evidence_storage_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'assignment-evidence'
    and public.can_access_assignment_path(name)
  );

drop policy if exists assignment_evidence_storage_insert on storage.objects;
create policy assignment_evidence_storage_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'assignment-evidence'
    and public.can_upload_assignment_path(name)
  );

drop policy if exists assignment_evidence_storage_delete on storage.objects;
create policy assignment_evidence_storage_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'assignment-evidence'
    and public.can_delete_assignment_path(name)
  );

-- 9. Explicit Least-Privilege Grants (Zero anon access)
grant select, insert, delete on table public.assignment_evidence to authenticated;
grant select, insert, update, delete on table public.assignment_evidence to service_role;
grant execute on function
  public.can_access_assignment_path(text),
  public.can_upload_assignment_path(text),
  public.can_delete_assignment_path(text)
to authenticated, service_role;