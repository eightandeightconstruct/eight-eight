-- Phase 08: Daily Site Reporting with Mandatory Chain
-- SITE_SUPERVISOR (submit + proof) -> ADMIN (Verify & Send to CEO) -> CEO (Final Approve)
-- All dates & report codes default to Nigeria Time (Africa/Lagos, WAT / UTC+1).

-- 1. Fresh status enum (avoids ALTER TYPE ... ADD VALUE transaction restrictions)
do $$
begin
  if not exists (
    select 1
    from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where t.typname = 'site_report_status'
      and n.nspname = 'public'
  ) then
    create type public.site_report_status as enum (
      'draft',
      'submitted_for_review',
      'admin_verified',
      'approved',
      'returned'
    );
  end if;
end $$;

-- 2. Main site_reports table
create table if not exists public.site_reports (
  id uuid primary key default gen_random_uuid(),
  report_code text not null unique default (
    'SR-' || to_char(now() at time zone 'Africa/Lagos', 'YYYYMMDD') || '-' ||
    upper(substring(replace(gen_random_uuid()::text, '-', '') from 1 for 6))
  ),
  title text not null check (char_length(trim(title)) between 3 and 160),
  site_location text not null check (char_length(trim(site_location)) between 2 and 160),
  report_date date not null default ((now() at time zone 'Africa/Lagos')::date),
  shift_label text not null default 'Day Shift' check (
    shift_label in ('Day Shift', 'Morning Shift', 'Afternoon Shift', 'Night Shift', 'Full Day')
  ),
  weather_condition text check (weather_condition is null or char_length(weather_condition) <= 80),
  headcount integer not null default 0 check (headcount >= 0 and headcount <= 5000),
  assignment_id uuid references public.work_assignments (id) on delete set null,
  department_id uuid references public.departments (id) on delete set null,
  work_completed_summary text not null check (char_length(trim(work_completed_summary)) >= 5),
  materials_used text,
  equipment_notes text,
  safety_incidents text,
  blockers_or_risks text,
  next_day_plan text,
  require_evidence boolean not null default true,
  status public.site_report_status not null default 'draft',
  submitted_by uuid not null references public.profiles (id) on delete restrict,
  submitted_at timestamptz,
  verified_by uuid references public.profiles (id) on delete set null,
  verified_at timestamptz,
  verify_note text,
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  approval_note text,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_site_reports_status_date
  on public.site_reports (status, report_date desc, created_at desc);
create index if not exists idx_site_reports_submitted_by
  on public.site_reports (submitted_by, report_date desc);
create index if not exists idx_site_reports_assignment_id
  on public.site_reports (assignment_id)
  where assignment_id is not null;

-- 3. Photo & video proof table
create table if not exists public.site_report_evidence (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.site_reports (id) on delete cascade,
  uploaded_by uuid not null references public.profiles (id) on delete restrict,
  storage_path text not null unique,
  media_type text not null check (media_type in ('image', 'video')),
  mime_type text not null,
  file_name text not null check (char_length(trim(file_name)) between 1 and 255),
  file_size_bytes bigint not null check (file_size_bytes > 0 and file_size_bytes <= 52428800),
  caption text check (caption is null or char_length(caption) <= 300),
  created_at timestamptz not null default now()
);

create index if not exists idx_site_report_evidence_report_id
  on public.site_report_evidence (report_id, created_at asc);

-- 4. Immutable status transition history (audit timeline)
create table if not exists public.site_report_history (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.site_reports (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  actor_role public.app_role,
  from_status public.site_report_status,
  to_status public.site_report_status not null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_site_report_history_report_id
  on public.site_report_history (report_id, created_at desc);

-- 5. Enable RLS
alter table public.site_reports enable row level security;
alter table public.site_report_evidence enable row level security;
alter table public.site_report_history enable row level security;

grant select, insert, update, delete on public.site_reports to authenticated;
grant select, insert, delete on public.site_report_evidence to authenticated;
grant select on public.site_report_history to authenticated;

-- 6. Policies on site_reports
drop policy if exists site_reports_select on public.site_reports;
create policy site_reports_select
  on public.site_reports for select to authenticated
  using (
    (public.current_user_role() in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
      and status <> 'draft'::public.site_report_status)
    or submitted_by = auth.uid()
  );

drop policy if exists site_reports_insert on public.site_reports;
create policy site_reports_insert
  on public.site_reports for insert to authenticated
  with check (
    public.current_user_role() = 'SITE_SUPERVISOR'::public.app_role
    and submitted_by = auth.uid()
  );

drop policy if exists site_reports_update on public.site_reports;
create policy site_reports_update
  on public.site_reports for update to authenticated
  using (
    (public.current_user_role() in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
      and status <> 'draft'::public.site_report_status)
    or (public.current_user_role() = 'SITE_SUPERVISOR'::public.app_role
      and submitted_by = auth.uid())
  )
  with check (
    public.current_user_role() in ('CEO'::public.app_role, 'ADMIN'::public.app_role, 'SITE_SUPERVISOR'::public.app_role)
  );

-- Admin can NEVER delete any site report; Supervisor only own draft; CEO any report.
drop policy if exists site_reports_delete on public.site_reports;
create policy site_reports_delete
  on public.site_reports for delete to authenticated
  using (
    public.current_user_role() = 'CEO'::public.app_role
    or (
      public.current_user_role() = 'SITE_SUPERVISOR'::public.app_role
      and submitted_by = auth.uid()
      and status = 'draft'::public.site_report_status
    )
  );

-- 7. Policies on site_report_evidence
drop policy if exists site_report_evidence_select on public.site_report_evidence;
create policy site_report_evidence_select
  on public.site_report_evidence for select to authenticated
  using (
    exists (
      select 1 from public.site_reports r
      where r.id = report_id
        and (
          (public.current_user_role() in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
            and r.status <> 'draft'::public.site_report_status)
          or r.submitted_by = auth.uid()
        )
    )
  );

drop policy if exists site_report_evidence_insert on public.site_report_evidence;
create policy site_report_evidence_insert
  on public.site_report_evidence for insert to authenticated
  with check (
    public.current_user_role() = 'SITE_SUPERVISOR'::public.app_role
    and uploaded_by = auth.uid()
  );

drop policy if exists site_report_evidence_delete on public.site_report_evidence;
create policy site_report_evidence_delete
  on public.site_report_evidence for delete to authenticated
  using (
    public.current_user_role() = 'CEO'::public.app_role
    or (
      public.current_user_role() = 'SITE_SUPERVISOR'::public.app_role
      and uploaded_by = auth.uid()
    )
  );

-- 8. Policies on site_report_history (append-only via trigger)
drop policy if exists site_report_history_select on public.site_report_history;
create policy site_report_history_select
  on public.site_report_history for select to authenticated
  using (
    exists (
      select 1 from public.site_reports r
      where r.id = report_id
        and (
          (public.current_user_role() in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
            and r.status <> 'draft'::public.site_report_status)
          or r.submitted_by = auth.uid()
        )
    )
  );

-- 9. Strict Workflow Guard Trigger
create or replace function public.guard_site_report_workflow()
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
  if v_uid is null and v_db_role in ('postgres', 'service_role') then
    new.updated_at := now();
    return new;
  end if;

  if v_role is null then
    raise exception 'Active staff role required.' using errcode = '42501';
  end if;

  if tg_op = 'INSERT' then
    if v_role <> 'SITE_SUPERVISOR'::public.app_role then
      raise exception 'Only Site Supervisors can create daily site reports.' using errcode = '42501';
    end if;

    if new.submitted_by <> v_uid then
      raise exception 'submitted_by must match the signed-in supervisor.' using errcode = '42501';
    end if;

    if new.status not in ('draft'::public.site_report_status, 'submitted_for_review'::public.site_report_status) then
      raise exception 'New site reports must start as draft.' using errcode = '22023';
    end if;

    if new.status = 'submitted_for_review'::public.site_report_status and new.require_evidence = true then
      raise exception 'Save as Draft, upload at least one photo or video proof, then submit for Admin verification.' using errcode = '22023';
    end if;

    new.verified_by := null;
    new.verified_at := null;
    new.verify_note := null;
    new.approved_by := null;
    new.approved_at := null;
    new.approval_note := null;
    new.reviewed_by := null;
    new.reviewed_at := null;
    new.review_note := null;
    if new.status = 'submitted_for_review'::public.site_report_status then
      new.submitted_at := now();
    else
      new.submitted_at := null;
    end if;
    new.updated_at := now();
    return new;
  end if;

  -- UPDATE
  if new.submitted_by <> old.submitted_by or new.report_code <> old.report_code then
    raise exception 'Report ownership and code cannot be changed.' using errcode = '42501';
  end if;

  if old.status = 'approved'::public.site_report_status then
    raise exception 'Approved site reports are permanently closed and cannot be modified.' using errcode = '42501';
  end if;

  -- Case A: Site Supervisor editing or submitting own Draft / Returned report
  if v_role = 'SITE_SUPERVISOR'::public.app_role then
    if old.submitted_by <> v_uid then
      raise exception 'Site Supervisors can only edit their own reports.' using errcode = '42501';
    end if;

    if old.status not in ('draft'::public.site_report_status, 'returned'::public.site_report_status) then
      raise exception 'This report is locked while under review or after approval.' using errcode = '42501';
    end if;

    if new.require_evidence is distinct from old.require_evidence
       or new.verified_by is distinct from old.verified_by
       or new.verified_at is distinct from old.verified_at
       or new.verify_note is distinct from old.verify_note
       or new.approved_by is distinct from old.approved_by
       or new.approved_at is distinct from old.approved_at
       or new.approval_note is distinct from old.approval_note
       or new.reviewed_by is distinct from old.reviewed_by
       or new.reviewed_at is distinct from old.reviewed_at
       or new.review_note is distinct from old.review_note then
      raise exception 'Supervisors cannot alter proof requirements or management review fields.' using errcode = '42501';
    end if;

    if new.status not in ('draft'::public.site_report_status, 'submitted_for_review'::public.site_report_status) then
      raise exception 'Supervisors can only save drafts or submit for Admin verification.' using errcode = '42501';
    end if;

    if old.status = 'returned'::public.site_report_status and new.status = 'draft'::public.site_report_status then
      new.status := 'returned'::public.site_report_status;
    end if;

    if new.status = 'submitted_for_review'::public.site_report_status then
      if old.require_evidence = true and not exists (
        select 1 from public.site_report_evidence e
        where e.report_id = new.id
      ) then
        raise exception 'Attach at least one photo or video proof before submitting this site report.' using errcode = '22023';
      end if;
      new.submitted_at := now();
      new.verified_by := null;
      new.verified_at := null;
      new.verify_note := null;
      new.reviewed_by := null;
      new.reviewed_at := null;
      new.review_note := null;
    end if;

    new.updated_at := now();
    return new;
  end if;

  -- Case B: Admin (strictly read-only on report content; ONLY Verify & Send to CEO or Return)
  if v_role = 'ADMIN'::public.app_role then
    if new.title is distinct from old.title
       or new.site_location is distinct from old.site_location
       or new.report_date is distinct from old.report_date
       or new.shift_label is distinct from old.shift_label
       or new.weather_condition is distinct from old.weather_condition
       or new.headcount is distinct from old.headcount
       or new.assignment_id is distinct from old.assignment_id
       or new.department_id is distinct from old.department_id
       or new.work_completed_summary is distinct from old.work_completed_summary
       or new.materials_used is distinct from old.materials_used
       or new.equipment_notes is distinct from old.equipment_notes
       or new.safety_incidents is distinct from old.safety_incidents
       or new.blockers_or_risks is distinct from old.blockers_or_risks
       or new.next_day_plan is distinct from old.next_day_plan
       or new.require_evidence is distinct from old.require_evidence
       or new.approved_by is distinct from old.approved_by
       or new.approved_at is distinct from old.approved_at
       or new.approval_note is distinct from old.approval_note then
      raise exception 'Admin is read-only on site report content and proof requirements.' using errcode = '42501';
    end if;

    if old.status <> 'submitted_for_review'::public.site_report_status then
      raise exception 'Admin can only act on reports currently awaiting Admin verification.' using errcode = '42501';
    end if;

    if new.status not in ('admin_verified'::public.site_report_status, 'returned'::public.site_report_status) then
      raise exception 'Admin can only Verify & Send to CEO or Return for Correction.' using errcode = '42501';
    end if;

    if new.status = 'returned'::public.site_report_status then
      if char_length(trim(coalesce(new.review_note, ''))) < 3 then
        raise exception 'Add a note explaining what needs to be corrected.' using errcode = '22023';
      end if;
      new.verified_by := null;
      new.verified_at := null;
      new.verify_note := null;
      new.reviewed_by := v_uid;
      new.reviewed_at := now();
    else
      new.verified_by := v_uid;
      new.verified_at := now();
      new.reviewed_by := v_uid;
      new.reviewed_at := now();
      new.review_note := new.verify_note;
    end if;

    new.updated_at := now();
    return new;
  end if;

  -- Case C: CEO (Final Approve STRICTLY requires admin_verified first!)
  if v_role = 'CEO'::public.app_role then
    if new.title is distinct from old.title
       or new.site_location is distinct from old.site_location
       or new.report_date is distinct from old.report_date
       or new.shift_label is distinct from old.shift_label
       or new.weather_condition is distinct from old.weather_condition
       or new.headcount is distinct from old.headcount
       or new.assignment_id is distinct from old.assignment_id
       or new.department_id is distinct from old.department_id
       or new.work_completed_summary is distinct from old.work_completed_summary
       or new.materials_used is distinct from old.materials_used
       or new.equipment_notes is distinct from old.equipment_notes
       or new.safety_incidents is distinct from old.safety_incidents
       or new.blockers_or_risks is distinct from old.blockers_or_risks
       or new.next_day_plan is distinct from old.next_day_plan then
      raise exception 'Site report content can only be edited by the submitting Site Supervisor.' using errcode = '42501';
    end if;

    if new.status is distinct from old.status then
      if new.status = 'approved'::public.site_report_status then
        if old.status <> 'admin_verified'::public.site_report_status then
          raise exception 'Reports must be verified by Admin before CEO Final Approval.' using errcode = '42501';
        end if;
        new.approved_by := v_uid;
        new.approved_at := now();
        new.reviewed_by := v_uid;
        new.reviewed_at := now();
        new.review_note := new.approval_note;
      elsif new.status = 'returned'::public.site_report_status then
        if old.status not in ('submitted_for_review'::public.site_report_status, 'admin_verified'::public.site_report_status) then
          raise exception 'Only submitted or verified reports can be returned for correction.' using errcode = '42501';
        end if;
        if char_length(trim(coalesce(new.review_note, ''))) < 3 then
          raise exception 'Add a note explaining what needs to be corrected.' using errcode = '22023';
        end if;
        new.verified_by := null;
        new.verified_at := null;
        new.verify_note := null;
        new.approved_by := null;
        new.approved_at := null;
        new.approval_note := null;
        new.reviewed_by := v_uid;
        new.reviewed_at := now();
      else
        raise exception 'CEO can only Final Approve verified reports or Return for Correction.' using errcode = '42501';
      end if;
    end if;

    new.updated_at := now();
    return new;
  end if;

  raise exception 'Unauthorized site report operation.' using errcode = '42501';
end;
$$;

drop trigger if exists trg_guard_site_report_workflow on public.site_reports;
create trigger trg_guard_site_report_workflow
  before insert or update on public.site_reports
  for each row execute function public.guard_site_report_workflow();

-- 10. Immutable History Trigger
create or replace function public.log_site_report_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role public.app_role := public.current_user_role();
  v_note text;
begin
  if tg_op = 'INSERT' then
    insert into public.site_report_history (report_id, actor_id, actor_role, from_status, to_status, note)
    values (new.id, v_uid, v_role, null, new.status, 'Report created');
    return new;
  end if;

  if new.status is distinct from old.status then
    if new.status = 'admin_verified'::public.site_report_status then
      v_note := coalesce(nullif(trim(new.verify_note), ''), 'Verified and forwarded to CEO');
    elsif new.status = 'approved'::public.site_report_status then
      v_note := coalesce(nullif(trim(new.approval_note), ''), 'Final CEO approval granted');
    elsif new.status = 'returned'::public.site_report_status then
      v_note := new.review_note;
    elsif new.status = 'submitted_for_review'::public.site_report_status then
      v_note := 'Submitted for Admin verification';
    else
      v_note := null;
    end if;

    insert into public.site_report_history (report_id, actor_id, actor_role, from_status, to_status, note)
    values (new.id, v_uid, v_role, old.status, new.status, v_note);
  end if;

  return new;
end;
$$;

drop trigger if exists trg_log_site_report_history on public.site_reports;
create trigger trg_log_site_report_history
  after insert or update on public.site_reports
  for each row execute function public.log_site_report_history();

-- 11. Evidence Table Guard Trigger (Supervisor own draft/returned only; CEO delete only; Admin read-only)
create or replace function public.guard_site_report_evidence_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role public.app_role := public.current_user_role();
  v_db_role text := current_setting('role', true);
  v_owner uuid;
  v_status public.site_report_status;
  v_count integer;
begin
  if v_uid is null and v_db_role in ('postgres', 'service_role') then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if v_role is null then
    raise exception 'Active staff role required.' using errcode = '42501';
  end if;

  if tg_op = 'INSERT' then
    if v_role <> 'SITE_SUPERVISOR'::public.app_role then
      raise exception 'Only the submitting Site Supervisor can attach report proof.' using errcode = '42501';
    end if;

    if new.uploaded_by <> v_uid then
      raise exception 'uploaded_by must match the signed-in supervisor.' using errcode = '42501';
    end if;

    if new.storage_path not like (new.report_id::text || '/' || v_uid::text || '/%') then
      raise exception 'Invalid report evidence storage path.' using errcode = '22023';
    end if;

    if new.media_type = 'image' and new.file_size_bytes > 10485760 then
      raise exception 'Photos must be 10 MB or smaller.' using errcode = '22023';
    end if;

    if new.media_type = 'video' and new.file_size_bytes > 52428800 then
      raise exception 'Videos must be 50 MB or smaller.' using errcode = '22023';
    end if;

    select submitted_by, status into v_owner, v_status
    from public.site_reports
    where id = new.report_id;

    if v_status is null then
      raise exception 'Parent site report not found.' using errcode = '22023';
    end if;

    if v_owner <> v_uid then
      raise exception 'You can only attach proof to your own site report.' using errcode = '42501';
    end if;

    if v_status not in ('draft'::public.site_report_status, 'returned'::public.site_report_status) then
      raise exception 'Proof uploads are locked while under review or after approval.' using errcode = '42501';
    end if;

    select count(*) into v_count
    from public.site_report_evidence
    where report_id = new.report_id;

    if v_count >= 20 then
      raise exception 'Maximum of 20 photos/videos per site report reached.' using errcode = '22023';
    end if;

    return new;
  end if;

  -- DELETE
  select submitted_by, status into v_owner, v_status
  from public.site_reports
  where id = old.report_id;

  if v_status is null then
    return old;
  end if;

  if v_role = 'CEO'::public.app_role then
    return old;
  end if;

  if v_role = 'SITE_SUPERVISOR'::public.app_role
     and v_owner = v_uid
     and old.uploaded_by = v_uid
     and v_status in ('draft'::public.site_report_status, 'returned'::public.site_report_status) then
    return old;
  end if;

  raise exception 'Only the CEO (or the supervisor before submission) can remove report proof.' using errcode = '42501';
end;
$$;

drop trigger if exists trg_guard_site_report_evidence_write on public.site_report_evidence;
create trigger trg_guard_site_report_evidence_write
  before insert or delete on public.site_report_evidence
  for each row execute function public.guard_site_report_evidence_write();

-- 12. Private Storage Bucket & Storage RLS
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'site-report-evidence',
  'site-report-evidence',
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
on conflict (id) do update set
  public = false,
  file_size_limit = 52428800,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.can_read_site_report_path(p_object_name text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parts text[] := storage.foldername(p_object_name);
  v_report_id uuid;
  v_role public.app_role := public.current_user_role();
begin
  if auth.uid() is null or v_role is null or array_length(v_parts, 1) < 2 then
    return false;
  end if;

  if v_parts[1] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;

  v_report_id := v_parts[1]::uuid;

  return exists (
    select 1 from public.site_reports r
    where r.id = v_report_id
      and (
        (v_role in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
          and r.status <> 'draft'::public.site_report_status)
        or r.submitted_by = auth.uid()
      )
  );
end;
$$;

create or replace function public.can_upload_site_report_path(p_object_name text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parts text[] := storage.foldername(p_object_name);
  v_report_id uuid;
  v_role public.app_role := public.current_user_role();
begin
  if auth.uid() is null or v_role <> 'SITE_SUPERVISOR'::public.app_role or array_length(v_parts, 1) < 2 then
    return false;
  end if;

  if v_parts[1] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;

  if v_parts[2] <> auth.uid()::text then
    return false;
  end if;

  v_report_id := v_parts[1]::uuid;

  return exists (
    select 1 from public.site_reports r
    where r.id = v_report_id
      and r.submitted_by = auth.uid()
      and r.status in ('draft'::public.site_report_status, 'returned'::public.site_report_status)
  );
end;
$$;

create or replace function public.can_delete_site_report_path(p_object_name text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parts text[] := storage.foldername(p_object_name);
  v_report_id uuid;
  v_role public.app_role := public.current_user_role();
begin
  if auth.uid() is null or v_role is null or array_length(v_parts, 1) < 2 then
    return false;
  end if;

  if v_parts[1] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;

  if v_role = 'CEO'::public.app_role then
    return true;
  end if;

  v_report_id := v_parts[1]::uuid;

  return v_role = 'SITE_SUPERVISOR'::public.app_role
    and v_parts[2] = auth.uid()::text
    and exists (
      select 1 from public.site_reports r
      where r.id = v_report_id
        and r.submitted_by = auth.uid()
        and r.status in ('draft'::public.site_report_status, 'returned'::public.site_report_status)
    );
end;
$$;

drop policy if exists site_report_evidence_storage_select on storage.objects;
create policy site_report_evidence_storage_select
  on storage.objects for select to authenticated
  using (
    bucket_id = 'site-report-evidence'
    and public.can_read_site_report_path(name)
  );

drop policy if exists site_report_evidence_storage_insert on storage.objects;
create policy site_report_evidence_storage_insert
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'site-report-evidence'
    and public.can_upload_site_report_path(name)
  );

drop policy if exists site_report_evidence_storage_delete on storage.objects;
create policy site_report_evidence_storage_delete
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'site-report-evidence'
    and public.can_delete_site_report_path(name)
  );