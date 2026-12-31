begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'website-media',
  'website-media',
  true,
  52428800,
  array['image/jpeg','image/png','image/webp','image/avif','video/mp4','video/webm']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "website_media_bucket_public_read" on storage.objects;
create policy "website_media_bucket_public_read"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'website-media');

drop policy if exists "website_media_bucket_staff_insert" on storage.objects;
create policy "website_media_bucket_staff_insert"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'website-media' and (public.is_ceo() or public.is_admin()));

drop policy if exists "website_media_bucket_staff_update" on storage.objects;
create policy "website_media_bucket_staff_update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'website-media' and (public.is_ceo() or public.is_admin()))
  with check (bucket_id = 'website-media' and (public.is_ceo() or public.is_admin()));

drop policy if exists "website_media_bucket_staff_delete" on storage.objects;
create policy "website_media_bucket_staff_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'website-media' and (public.is_ceo() or public.is_admin()));

create table if not exists public.website_media (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  caption text,
  alt_text text,
  placement text not null default 'gallery'
    check (placement in ('hero', 'gallery', 'project', 'service', 'equipment', 'team')),
  media_type text not null
    check (media_type in ('image', 'video')),
  storage_path text not null unique,
  public_url text not null,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  sort_order integer not null default 0,
  is_published boolean not null default true,
  is_featured boolean not null default false,
  project_slug text,
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_website_media_public_lookup
  on public.website_media (is_published, placement, is_featured desc, sort_order asc, created_at desc);

create or replace function public.touch_website_media_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_website_media_updated_at on public.website_media;
create trigger trg_website_media_updated_at
  before update on public.website_media
  for each row
  execute function public.touch_website_media_updated_at();

alter table public.website_media enable row level security;

revoke all on table public.website_media from public, anon, authenticated;
grant select on table public.website_media to anon, authenticated;
grant insert, update, delete on table public.website_media to authenticated;

drop policy if exists "website_media_select" on public.website_media;
create policy "website_media_select"
  on public.website_media for select
  to anon, authenticated
  using (is_published = true or public.is_ceo() or public.is_admin());

drop policy if exists "website_media_insert" on public.website_media;
create policy "website_media_insert"
  on public.website_media for insert
  to authenticated
  with check (public.is_ceo() or public.is_admin());

drop policy if exists "website_media_update" on public.website_media;
create policy "website_media_update"
  on public.website_media for update
  to authenticated
  using (public.is_ceo() or public.is_admin())
  with check (public.is_ceo() or public.is_admin());

drop policy if exists "website_media_delete" on public.website_media;
create policy "website_media_delete"
  on public.website_media for delete
  to authenticated
  using (public.is_ceo() or public.is_admin());

commit;