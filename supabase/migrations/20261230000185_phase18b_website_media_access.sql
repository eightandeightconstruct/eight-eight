begin;

alter table public.website_media
  add column if not exists assigned_staff_id uuid references public.profiles (id) on delete set null;

create index if not exists idx_website_media_assigned_staff_id
  on public.website_media (assigned_staff_id);

update public.website_media
set assigned_staff_id = uploaded_by
where assigned_staff_id is null
  and uploaded_by is not null;

insert into public.permissions (
  key, label, description, category, is_financial, admin_configurable, sort_order
)
values (
  'website.manage_media',
  'Manage Website Media',
  'Upload, edit, publish, hide, delete, and assign public website photos and videos.',
  'Operations & Supply',
  false,
  true,
  200
)
on conflict (key) do update
set
  label = excluded.label,
  description = excluded.description,
  category = excluded.category,
  is_financial = excluded.is_financial,
  admin_configurable = excluded.admin_configurable,
  sort_order = excluded.sort_order;

insert into public.role_permissions (role_code, permission_key, granted)
values
  ('CEO'::public.app_role, 'website.manage_media', true),
  ('ADMIN'::public.app_role, 'website.manage_media', false),
  ('SITE_SUPERVISOR'::public.app_role, 'website.manage_media', false)
on conflict (role_code, permission_key) do update
set granted = case
  when excluded.role_code = 'CEO'::public.app_role then true
  else public.role_permissions.granted
end;

drop policy if exists "user_permissions_select_own_website_media" on public.user_permissions;
create policy "user_permissions_select_own_website_media"
  on public.user_permissions for select
  to authenticated
  using (
    user_id = (select auth.uid())
    and permission_key = 'website.manage_media'
  );

create or replace function public.can_manage_website_media()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.account_status = 'active'::public.account_status
      and (
        p.role_code = 'CEO'::public.app_role
        or (
          p.role_code in ('ADMIN'::public.app_role, 'SITE_SUPERVISOR'::public.app_role)
          and exists (
            select 1
            from public.user_permissions up
            where up.user_id = p.id
              and up.permission_key = 'website.manage_media'
              and up.granted = true
          )
        )
      )
  );
$$;

revoke all on function public.can_manage_website_media() from public;
grant execute on function public.can_manage_website_media() to anon, authenticated;

create or replace function public.set_website_media_access(
  p_target_user_id uuid,
  p_granted boolean,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := (select auth.uid());
  v_target_role public.app_role;
  v_target_status public.account_status;
  v_target_name text;
  v_prev boolean := false;
begin
  if v_actor_id is null or not public.is_ceo() then
    raise exception 'Only the CEO can change Website Media access.'
      using errcode = '42501';
  end if;

  select p.role_code, p.account_status, p.full_name
    into v_target_role, v_target_status, v_target_name
  from public.profiles p
  where p.id = p_target_user_id;

  if not found then
    raise exception 'Staff profile not found.'
      using errcode = 'P0002';
  end if;

  if v_target_role = 'CEO'::public.app_role then
    raise exception 'CEO always has Website Media access.';
  end if;

  if v_target_status <> 'active'::public.account_status then
    raise exception 'Cannot grant Website Media access to an inactive or suspended account.';
  end if;

  select coalesce(up.granted, false)
    into v_prev
  from public.user_permissions up
  where up.user_id = p_target_user_id
    and up.permission_key = 'website.manage_media';

  insert into public.user_permissions (user_id, permission_key, granted, updated_by, updated_at)
  values (p_target_user_id, 'website.manage_media', p_granted, v_actor_id, now())
  on conflict (user_id, permission_key) do update
    set granted = excluded.granted,
        updated_by = excluded.updated_by,
        updated_at = now();

  insert into public.permission_change_logs (
    target_user_id, permission_key, previous_value, new_value, changed_by, reason
  )
  values (
    p_target_user_id,
    'website.manage_media',
    coalesce(v_prev, false),
    p_granted,
    v_actor_id,
    coalesce(nullif(btrim(p_reason), ''), 'CEO toggled Website Media access')
  );

  insert into public.audit_logs (
    actor_id, actor_role, action, entity_type, entity_id, before_data, after_data, metadata
  )
  values (
    v_actor_id,
    'CEO'::public.app_role,
    case when p_granted then 'website_media.access_granted' else 'website_media.access_revoked' end,
    'profile',
    p_target_user_id::text,
    jsonb_build_object('website_manage_media', coalesce(v_prev, false)),
    jsonb_build_object('website_manage_media', p_granted),
    jsonb_build_object('target_name', v_target_name, 'target_role', v_target_role::text)
  );

  return jsonb_build_object(
    'target_user_id', p_target_user_id,
    'previous_value', coalesce(v_prev, false),
    'new_value', p_granted
  );
end;
$$;

revoke all on function public.set_website_media_access(uuid, boolean, text) from public, anon;
grant execute on function public.set_website_media_access(uuid, boolean, text) to authenticated;

alter table public.website_media enable row level security;

revoke all on table public.website_media from public, anon, authenticated;
grant select on table public.website_media to anon, authenticated;
grant insert, update, delete on table public.website_media to authenticated;

drop policy if exists "website_media_select" on public.website_media;
create policy "website_media_select"
  on public.website_media for select
  to anon, authenticated
  using (is_published = true or public.can_manage_website_media());

drop policy if exists "website_media_insert" on public.website_media;
create policy "website_media_insert"
  on public.website_media for insert
  to authenticated
  with check (public.can_manage_website_media());

drop policy if exists "website_media_update" on public.website_media;
create policy "website_media_update"
  on public.website_media for update
  to authenticated
  using (public.can_manage_website_media())
  with check (public.can_manage_website_media());

drop policy if exists "website_media_delete" on public.website_media;
create policy "website_media_delete"
  on public.website_media for delete
  to authenticated
  using (public.can_manage_website_media());

drop policy if exists "website_media_bucket_staff_insert" on storage.objects;
create policy "website_media_bucket_staff_insert"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'website-media' and public.can_manage_website_media());

drop policy if exists "website_media_bucket_staff_update" on storage.objects;
create policy "website_media_bucket_staff_update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'website-media' and public.can_manage_website_media())
  with check (bucket_id = 'website-media' and public.can_manage_website_media());

drop policy if exists "website_media_bucket_staff_delete" on storage.objects;
create policy "website_media_bucket_staff_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'website-media' and public.can_manage_website_media());

commit;