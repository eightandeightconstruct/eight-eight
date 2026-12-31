-- Phase 21: CEO-only Testimonials & Public Portfolio Projects
-- Keeps internal operational public.projects (budgets, private clients, diaries) fully private.

begin;

-- =============================================================================
-- 1. public.testimonials (CEO-only management; public reads published rows)
-- =============================================================================
create table if not exists public.testimonials (
  id uuid primary key default gen_random_uuid(),
  client_name text not null check (char_length(trim(client_name)) between 2 and 120),
  client_role text check (client_role is null or char_length(client_role) <= 100),
  company_name text check (company_name is null or char_length(company_name) <= 120),
  location text check (location is null or char_length(location) <= 100),
  quote text not null check (char_length(trim(quote)) between 10 and 1200),
  rating integer not null default 5 check (rating between 1 and 5),
  project_slug text check (project_slug is null or char_length(project_slug) <= 120),
  sort_order integer not null default 0 check (sort_order between -1000 and 10000),
  is_published boolean not null default true,
  is_featured boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_testimonials_public_order
  on public.testimonials (is_published, is_featured desc, sort_order asc, created_at desc);

drop trigger if exists trg_testimonials_updated_at on public.testimonials;
create trigger trg_testimonials_updated_at
  before update on public.testimonials
  for each row execute function public.set_updated_at();

alter table public.testimonials enable row level security;

revoke all on table public.testimonials from public, anon, authenticated;
grant select on table public.testimonials to anon, authenticated;
grant insert, update, delete on table public.testimonials to authenticated;

drop policy if exists testimonials_select_public on public.testimonials;
create policy testimonials_select_public
  on public.testimonials for select
  to anon
  using (is_published = true);

drop policy if exists testimonials_select_auth on public.testimonials;
create policy testimonials_select_auth
  on public.testimonials for select
  to authenticated
  using (is_published = true or public.is_ceo());

drop policy if exists testimonials_insert_ceo on public.testimonials;
create policy testimonials_insert_ceo
  on public.testimonials for insert
  to authenticated
  with check (public.is_ceo());

drop policy if exists testimonials_update_ceo on public.testimonials;
create policy testimonials_update_ceo
  on public.testimonials for update
  to authenticated
  using (public.is_ceo())
  with check (public.is_ceo());

drop policy if exists testimonials_delete_ceo on public.testimonials;
create policy testimonials_delete_ceo
  on public.testimonials for delete
  to authenticated
  using (public.is_ceo());

-- =============================================================================
-- 2. public.public_projects (CEO & Admin manage; CEO deletes; public reads live)
-- =============================================================================
create table if not exists public.public_projects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (
    char_length(slug) between 2 and 120
    and slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
  ),
  title text not null check (char_length(trim(title)) between 3 and 160),
  location text not null check (char_length(trim(location)) between 2 and 160),
  category text not null check (char_length(trim(category)) between 2 and 80),
  client_label text check (client_label is null or char_length(client_label) <= 120),
  description text not null check (char_length(trim(description)) between 10 and 4000),
  cover_image_url text check (
    cover_image_url is null
    or (
      char_length(cover_image_url) <= 1000
      and (
        cover_image_url like 'https://%'
        or (cover_image_url like '/%' and cover_image_url not like '//%')
      )
    )
  ),
  status text not null default 'Ongoing' check (
    status in ('Planning', 'Ongoing', 'Completed', 'Suspended')
  ),
  start_date date,
  completion_date date,
  featured boolean not null default false,
  is_published boolean not null default true,
  sort_order integer not null default 0 check (sort_order between -1000 and 10000),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint public_projects_dates_chk check (
    completion_date is null or start_date is null or completion_date >= start_date
  )
);

create index if not exists idx_public_projects_live_order
  on public.public_projects (is_published, status, featured desc, sort_order asc, created_at desc);

drop trigger if exists trg_public_projects_updated_at on public.public_projects;
create trigger trg_public_projects_updated_at
  before update on public.public_projects
  for each row execute function public.set_updated_at();

alter table public.public_projects enable row level security;

revoke all on table public.public_projects from public, anon, authenticated;
grant select on table public.public_projects to anon, authenticated;
grant insert, update, delete on table public.public_projects to authenticated;

drop policy if exists public_projects_select_public on public.public_projects;
create policy public_projects_select_public
  on public.public_projects for select
  to anon
  using (is_published = true);

drop policy if exists public_projects_select_auth on public.public_projects;
create policy public_projects_select_auth
  on public.public_projects for select
  to authenticated
  using (is_published = true or public.is_ceo() or public.is_admin());

drop policy if exists public_projects_insert_staff on public.public_projects;
create policy public_projects_insert_staff
  on public.public_projects for insert
  to authenticated
  with check (public.is_ceo() or public.is_admin());

drop policy if exists public_projects_update_staff on public.public_projects;
create policy public_projects_update_staff
  on public.public_projects for update
  to authenticated
  using (public.is_ceo() or public.is_admin())
  with check (public.is_ceo() or public.is_admin());

drop policy if exists public_projects_delete_ceo on public.public_projects;
create policy public_projects_delete_ceo
  on public.public_projects for delete
  to authenticated
  using (public.is_ceo());

commit;