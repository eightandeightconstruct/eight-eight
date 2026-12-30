-- Phase 05: Site Supervisor Field Operations (Check-ins, Daily Reports, Private Site Photos)

-- 1. Workflow status enum enforcing SITE_SUPERVISOR -> ADMIN -> CEO
do $$
begin
  if not exists (
    select 1 from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typname = 'field_report_status'
  ) then
    create type public.field_report_status as enum (
      'draft',
      'submitted_to_admin',
      'admin_approved',
      'admin_rejected',
      'ceo_approved',
      'ceo_rejected'
    );
  end if;
end $$;

-- 2. Daily Check-Ins / Attendance foundation
create table if not exists public.field_check_ins (
  id uuid primary key default gen_random_uuid(),
  supervisor_id uuid not null references public.profiles (id) on delete cascade,
  work_date date not null default current_date,
  site_location text not null check (char_length(trim(site_location)) >= 2),
  checked_in_at timestamptz not null default now(),
  checked_out_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (supervisor_id, work_date)
);

create index if not exists idx_field_check_ins_supervisor_date
  on public.field_check_ins (supervisor_id, work_date desc);

-- 3. Daily Site Field Reports
create table if not exists public.site_field_reports (
  id uuid primary key default gen_random_uuid(),
  supervisor_id uuid not null references public.profiles (id) on delete cascade,
  report_date date not null default current_date,
  site_location text not null check (char_length(trim(site_location)) >= 2),
  work_completed text not null check (char_length(trim(work_completed)) >= 10),
  workforce_count integer not null default 0 check (workforce_count >= 0 and workforce_count <= 5000),
  weather_condition text,
  materials_used text,
  issues_or_blockers text,
  safety_incident boolean not null default false,
  safety_notes text,
  status public.field_report_status not null default 'draft',
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_site_field_reports_supervisor_date
  on public.site_field_reports (supervisor_id, report_date desc, created_at desc);
create index if not exists idx_site_field_reports_status
  on public.site_field_reports (status, created_at desc);

-- 4. Site Field Report Photo Metadata (objects live in private Storage bucket 'site-photos')
create table if not exists public.site_field_report_photos (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.site_field_reports (id) on delete cascade,
  supervisor_id uuid not null references public.profiles (id) on delete cascade,
  storage_path text not null unique,
  original_filename text not null,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 5242880),
  caption text,
  created_at timestamptz not null default now()
);

create index if not exists idx_site_field_report_photos_report
  on public.site_field_report_photos (report_id, created_at asc);

-- 5. Updated-at triggers (reuse Phase 03 helper)
drop trigger if exists trg_field_check_ins_updated_at on public.field_check_ins;
create trigger trg_field_check_ins_updated_at
  before update on public.field_check_ins
  for each row execute function public.set_updated_at();

drop trigger if exists trg_site_field_reports_updated_at on public.site_field_reports;
create trigger trg_site_field_reports_updated_at
  before update on public.site_field_reports
  for each row execute function public.set_updated_at();

-- 6. Strict Workflow Enforcement Trigger (prevents self-approval or stage skipping)
create or replace function public.guard_site_field_report_workflow()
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

  if v_role is null then
    raise exception 'Active staff role required to write site field reports.' using errcode = '42501';
  end if;

  if tg_op = 'INSERT' then
    if v_role = 'SITE_SUPERVISOR'::public.app_role then
      if new.supervisor_id <> v_uid then
        raise exception 'Site Supervisors can only create their own reports.' using errcode = '42501';
      end if;
      if new.status not in ('draft'::public.field_report_status, 'submitted_to_admin'::public.field_report_status) then
        raise exception 'Site Supervisors can only save drafts or submit to Admin.' using errcode = '42501';
      end if;
    end if;

    if new.status = 'submitted_to_admin'::public.field_report_status then
      new.submitted_at := coalesce(new.submitted_at, now());
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.supervisor_id <> old.supervisor_id then
      raise exception 'Report owner cannot be changed.' using errcode = '42501';
    end if;

    if v_role = 'SITE_SUPERVISOR'::public.app_role then
      if old.supervisor_id <> v_uid then
        raise exception 'Site Supervisors can only edit their own reports.' using errcode = '42501';
      end if;
      if old.status not in ('draft'::public.field_report_status, 'admin_rejected'::public.field_report_status) then
        raise exception 'Submitted or approved reports cannot be edited by Site Supervisors.' using errcode = '42501';
      end if;
      if new.status not in ('draft'::public.field_report_status, 'submitted_to_admin'::public.field_report_status) then
        raise exception 'Site Supervisors can only save drafts or submit to Admin.' using errcode = '42501';
      end if;
    elsif v_role = 'ADMIN'::public.app_role then
      if old.status <> 'submitted_to_admin'::public.field_report_status
         or new.status not in ('admin_approved'::public.field_report_status, 'admin_rejected'::public.field_report_status) then
        raise exception 'Admin can only approve or return reports awaiting Admin review.' using errcode = '42501';
      end if;
    end if;

    if new.status = 'submitted_to_admin'::public.field_report_status
       and old.status is distinct from 'submitted_to_admin'::public.field_report_status then
      new.submitted_at := now();
    end if;

    return new;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_site_field_reports_workflow on public.site_field_reports;
create trigger trg_site_field_reports_workflow
  before insert or update on public.site_field_reports
  for each row execute function public.guard_site_field_report_workflow();

-- 7. Automatic Immutable Audit Logging on Submission / Review Transitions
create or replace function public.audit_site_field_report_transition()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_action text;
  v_prev_status text := case when tg_op = 'UPDATE' then old.status::text else null end;
begin
  if tg_op = 'INSERT' and new.status = 'submitted_to_admin'::public.field_report_status then
    v_action := 'field_report.submitted_to_admin';
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    if new.status = 'submitted_to_admin'::public.field_report_status then
      v_action := 'field_report.submitted_to_admin';
    elsif new.status = 'admin_approved'::public.field_report_status then
      v_action := 'field_report.admin_approved';
    elsif new.status = 'admin_rejected'::public.field_report_status then
      v_action := 'field_report.admin_rejected';
    elsif new.status = 'ceo_approved'::public.field_report_status then
      v_action := 'field_report.ceo_approved';
    elsif new.status = 'ceo_rejected'::public.field_report_status then
      v_action := 'field_report.ceo_rejected';
    end if;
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
      'site_field_reports',
      new.id,
      case when v_prev_status is null then null else jsonb_build_object('status', v_prev_status) end,
      jsonb_build_object('status', new.status::text, 'site_location', new.site_location, 'report_date', new.report_date),
      jsonb_build_object('workforce_count', new.workforce_count, 'safety_incident', new.safety_incident)
    );
  end if;

  return new;
end;
$$;

drop trigger if exists trg_site_field_reports_audit on public.site_field_reports;
create trigger trg_site_field_reports_audit
  after insert or update on public.site_field_reports
  for each row execute function public.audit_site_field_report_transition();

-- 8. Row Level Security (RLS)
alter table public.field_check_ins enable row level security;
alter table public.site_field_reports enable row level security;
alter table public.site_field_report_photos enable row level security;

-- field_check_ins policies
drop policy if exists field_check_ins_select on public.field_check_ins;
create policy field_check_ins_select on public.field_check_ins
  for select to authenticated
  using (supervisor_id = auth.uid() or public.is_ceo() or public.is_admin());

drop policy if exists field_check_ins_insert on public.field_check_ins;
create policy field_check_ins_insert on public.field_check_ins
  for insert to authenticated
  with check (
    supervisor_id = auth.uid()
    and public.current_user_role() = 'SITE_SUPERVISOR'::public.app_role
  );

drop policy if exists field_check_ins_update on public.field_check_ins;
create policy field_check_ins_update on public.field_check_ins
  for update to authenticated
  using (supervisor_id = auth.uid() and public.is_staff_active())
  with check (supervisor_id = auth.uid() and public.is_staff_active());

drop policy if exists field_check_ins_delete_ceo on public.field_check_ins;
create policy field_check_ins_delete_ceo on public.field_check_ins
  for delete to authenticated
  using (public.is_ceo());

-- site_field_reports policies
drop policy if exists site_field_reports_select on public.site_field_reports;
create policy site_field_reports_select on public.site_field_reports
  for select to authenticated
  using (supervisor_id = auth.uid() or public.is_ceo() or public.is_admin());

drop policy if exists site_field_reports_insert on public.site_field_reports;
create policy site_field_reports_insert on public.site_field_reports
  for insert to authenticated
  with check (
    supervisor_id = auth.uid()
    and public.current_user_role() = 'SITE_SUPERVISOR'::public.app_role
    and status in ('draft'::public.field_report_status, 'submitted_to_admin'::public.field_report_status)
  );

drop policy if exists site_field_reports_update on public.site_field_reports;
create policy site_field_reports_update on public.site_field_reports
  for update to authenticated
  using (
    (supervisor_id = auth.uid() and status in ('draft'::public.field_report_status, 'admin_rejected'::public.field_report_status))
    or public.is_admin()
    or public.is_ceo()
  )
  with check (
    (supervisor_id = auth.uid() and status in ('draft'::public.field_report_status, 'submitted_to_admin'::public.field_report_status))
    or public.is_admin()
    or public.is_ceo()
  );

drop policy if exists site_field_reports_delete on public.site_field_reports;
create policy site_field_reports_delete on public.site_field_reports
  for delete to authenticated
  using (
    (supervisor_id = auth.uid() and status = 'draft'::public.field_report_status)
    or public.is_ceo()
  );

-- site_field_report_photos policies
drop policy if exists site_field_report_photos_select on public.site_field_report_photos;
create policy site_field_report_photos_select on public.site_field_report_photos
  for select to authenticated
  using (supervisor_id = auth.uid() or public.is_ceo() or public.is_admin());

drop policy if exists site_field_report_photos_insert on public.site_field_report_photos;
create policy site_field_report_photos_insert on public.site_field_report_photos
  for insert to authenticated
  with check (
    supervisor_id = auth.uid()
    and public.is_staff_active()
    and exists (
      select 1 from public.site_field_reports r
      where r.id = report_id
        and r.supervisor_id = auth.uid()
        and r.status in ('draft'::public.field_report_status, 'admin_rejected'::public.field_report_status)
    )
  );

drop policy if exists site_field_report_photos_delete on public.site_field_report_photos;
create policy site_field_report_photos_delete on public.site_field_report_photos
  for delete to authenticated
  using (
    (
      supervisor_id = auth.uid()
      and exists (
        select 1 from public.site_field_reports r
        where r.id = report_id
          and r.supervisor_id = auth.uid()
          and r.status in ('draft'::public.field_report_status, 'admin_rejected'::public.field_report_status)
      )
    )
    or public.is_ceo()
  );

-- 9. Explicit Least-Privilege Grants (required for Supabase 2026 default grants policy; ZERO anon access)
grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on table
  public.field_check_ins,
  public.site_field_reports,
  public.site_field_report_photos
to authenticated;

grant select, insert, update, delete on table
  public.field_check_ins,
  public.site_field_reports,
  public.site_field_report_photos
to service_role;

grant usage, select on all sequences in schema public to authenticated, service_role;

-- 10. Private Storage Bucket 'site-photos' (5 MB max; JPEG/PNG/WebP only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'site-photos',
  'site-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

drop policy if exists site_photos_insert_own on storage.objects;
create policy site_photos_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'site-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_staff_active()
  );

drop policy if exists site_photos_select_authorized on storage.objects;
create policy site_photos_select_authorized on storage.objects
  for select to authenticated
  using (
    bucket_id = 'site-photos'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_ceo()
      or public.is_admin()
    )
  );

drop policy if exists site_photos_delete_own_or_ceo on storage.objects;
create policy site_photos_delete_own_or_ceo on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'site-photos'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_ceo()
    )
  );