-- Phase 09: Projects & Portfolio Workspace
-- Ties work_assignments (P07) and site_reports (P08) under projects.
-- All dates & project codes default to Nigeria Time (Africa/Lagos, WAT / UTC+1).

-- 1. Project status enum
do $$
begin
  if not exists (
    select 1
    from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where t.typname = 'project_status'
      and n.nspname = 'public'
  ) then
    create type public.project_status as enum (
      'planning',
      'active',
      'on_hold',
      'completed'
    );
  end if;
end $$;

-- 2. Main projects table
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  project_code text not null unique default (
    'PRJ-' || to_char(now() at time zone 'Africa/Lagos', 'YYYYMMDD') || '-' ||
    upper(substring(replace(gen_random_uuid()::text, '-', '') from 1 for 6))
  ),
  name text not null check (char_length(trim(name)) between 3 and 160),
  client_name text check (client_name is null or char_length(client_name) <= 160),
  site_location text not null check (char_length(trim(site_location)) between 2 and 160),
  description text,
  status public.project_status not null default 'planning',
  department_id uuid references public.departments (id) on delete set null,
  manager_id uuid references public.profiles (id) on delete set null,
  created_by uuid not null references public.profiles (id) on delete restrict,
  start_date date not null default ((now() at time zone 'Africa/Lagos')::date),
  target_end_date date,
  budget_ngn numeric(16, 2) not null default 0 check (budget_ngn >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_projects_status_date
  on public.projects (status, start_date desc, created_at desc);
create index if not exists idx_projects_manager_id
  on public.projects (manager_id)
  where manager_id is not null;

-- 3. Project team roster (members)
create table if not exists public.project_members (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  member_role text not null default 'Site Supervisor' check (char_length(trim(member_role)) between 2 and 80),
  added_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (project_id, profile_id)
);

create index if not exists idx_project_members_profile_id
  on public.project_members (profile_id);
create index if not exists idx_project_members_project_id
  on public.project_members (project_id);

-- 4. Optional project_id foreign keys on work_assignments & site_reports
alter table public.work_assignments
  add column if not exists project_id uuid references public.projects (id) on delete set null;

alter table public.site_reports
  add column if not exists project_id uuid references public.projects (id) on delete set null;

create index if not exists idx_work_assignments_project_id
  on public.work_assignments (project_id)
  where project_id is not null;

create index if not exists idx_site_reports_project_id
  on public.site_reports (project_id)
  where project_id is not null;

-- 5. Enable RLS
alter table public.projects enable row level security;
alter table public.project_members enable row level security;

grant select, insert, update, delete on public.projects to authenticated;
grant select, insert, delete on public.project_members to authenticated;

-- 6. Policies on projects
drop policy if exists projects_select on public.projects;
create policy projects_select
  on public.projects for select to authenticated
  using (
    public.current_user_role() in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
    or manager_id = auth.uid()
    or exists (
      select 1
      from public.project_members pm
      where pm.project_id = projects.id
        and pm.profile_id = auth.uid()
    )
  );

drop policy if exists projects_insert on public.projects;
create policy projects_insert
  on public.projects for insert to authenticated
  with check (
    public.current_user_role() in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
    and created_by = auth.uid()
  );

drop policy if exists projects_update on public.projects;
create policy projects_update
  on public.projects for update to authenticated
  using (
    public.current_user_role() in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
  )
  with check (
    public.current_user_role() in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
  );

drop policy if exists projects_delete on public.projects;
create policy projects_delete
  on public.projects for delete to authenticated
  using (
    public.current_user_role() = 'CEO'::public.app_role
  );

-- 7. Policies on project_members
drop policy if exists project_members_select on public.project_members;
create policy project_members_select
  on public.project_members for select to authenticated
  using (
    public.current_user_role() in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
    or profile_id = auth.uid()
    or exists (
      select 1
      from public.project_members pm
      where pm.project_id = project_members.project_id
        and pm.profile_id = auth.uid()
    )
  );

drop policy if exists project_members_insert on public.project_members;
create policy project_members_insert
  on public.project_members for insert to authenticated
  with check (
    public.current_user_role() in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
  );

drop policy if exists project_members_delete on public.project_members;
create policy project_members_delete
  on public.project_members for delete to authenticated
  using (
    public.current_user_role() in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
  );