begin;

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  title text not null,
  body text not null,
  category text not null default 'system'
    check (
      category in (
        'inquiry',
        'quotation',
        'field_report',
        'assignment',
        'expense',
        'finance',
        'website_media',
        'document',
        'equipment',
        'permission',
        'system'
      )
    ),
  severity text not null default 'info'
    check (severity in ('info', 'success', 'warning', 'urgent')),
  link_href text,
  entity_type text,
  entity_id text,
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notifications_safe_link_chk
    check (link_href is null or (link_href like '/%' and link_href not like '//%'))
);

create index if not exists idx_notifications_recipient_created
  on public.notifications (recipient_id, created_at desc);

create index if not exists idx_notifications_recipient_unread
  on public.notifications (recipient_id, created_at desc)
  where is_read = false;

alter table public.notifications enable row level security;

revoke all on table public.notifications from public, anon, authenticated;
grant select on table public.notifications to authenticated;
grant update (is_read, read_at) on table public.notifications to authenticated;
grant delete on table public.notifications to authenticated;

drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own"
  on public.notifications for select
  to authenticated
  using (recipient_id = (select auth.uid()));

drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own"
  on public.notifications for update
  to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));

drop policy if exists "notifications_delete_own" on public.notifications;
create policy "notifications_delete_own"
  on public.notifications for delete
  to authenticated
  using (recipient_id = (select auth.uid()));

create or replace function public.notify_on_contact_inquiry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (
    recipient_id, title, body, category, severity, link_href, entity_type, entity_id
  )
  select
    p.id,
    'New Contact Inquiry',
    left(coalesce(new.full_name, 'Website visitor') || ': ' || coalesce(new.subject, 'General inquiry'), 240),
    'inquiry',
    'info',
    '/portal/inquiries',
    'contact_inquiry',
    new.id::text
  from public.profiles p
  where p.account_status = 'active'::public.account_status
    and p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role);

  return new;
end;
$$;

revoke all on function public.notify_on_contact_inquiry() from public, anon, authenticated;

drop trigger if exists trg_notify_contact_inquiry on public.contact_inquiries;
create trigger trg_notify_contact_inquiry
  after insert on public.contact_inquiries
  for each row
  execute function public.notify_on_contact_inquiry();

create or replace function public.notify_on_quotation_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (
    recipient_id, title, body, category, severity, link_href, entity_type, entity_id
  )
  select
    p.id,
    'New Quotation Request',
    left(
      coalesce(new.full_name, 'Client') || ' requested a quote for ' ||
      coalesce(new.service_category, 'construction') ||
      case
        when nullif(btrim(new.project_location), '') is not null
          then ' (' || btrim(new.project_location) || ')'
        else ''
      end,
      240
    ),
    'quotation',
    'warning',
    '/portal/inquiries',
    'quotation_request',
    new.id::text
  from public.profiles p
  where p.account_status = 'active'::public.account_status
    and p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role);

  return new;
end;
$$;

revoke all on function public.notify_on_quotation_request() from public, anon, authenticated;

drop trigger if exists trg_notify_quotation_request on public.quotation_requests;
create trigger trg_notify_quotation_request
  after insert on public.quotation_requests
  for each row
  execute function public.notify_on_quotation_request();

create or replace function public.notify_on_permission_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_label text;
  v_link text;
begin
  if new.target_user_id is null or new.target_user_id = new.changed_by then
    return new;
  end if;

  if new.previous_value is not distinct from new.new_value then
    return new;
  end if;

  select p.label into v_label
  from public.permissions p
  where p.key = new.permission_key;

  v_label := coalesce(v_label, new.permission_key);

  if new.permission_key = 'website.manage_media' and new.new_value = true then
    v_link := '/portal/website-media';
  else
    v_link := '/portal/dashboard';
  end if;

  insert into public.notifications (
    recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
  )
  values (
    new.target_user_id,
    new.changed_by,
    case when new.new_value then 'Access Granted: ' || v_label else 'Access Removed: ' || v_label end,
    case
      when new.new_value then 'The CEO enabled "' || v_label || '" on your account.'
      else 'The CEO turned off "' || v_label || '" on your account.'
    end,
    'permission',
    case when new.new_value then 'success' else 'warning' end,
    v_link,
    'permission_change',
    new.id::text
  );

  return new;
end;
$$;

revoke all on function public.notify_on_permission_change() from public, anon, authenticated;

drop trigger if exists trg_notify_permission_change on public.permission_change_logs;
create trigger trg_notify_permission_change
  after insert on public.permission_change_logs
  for each row
  execute function public.notify_on_permission_change();

create or replace function public.notify_on_website_media_assigned()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
begin
  if new.assigned_staff_id is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.assigned_staff_id is not distinct from coalesce(v_actor, new.uploaded_by) then
      return new;
    end if;
  elsif tg_op = 'UPDATE' then
    if new.assigned_staff_id is not distinct from old.assigned_staff_id then
      return new;
    end if;
    if new.assigned_staff_id is not distinct from v_actor then
      return new;
    end if;
  end if;

  insert into public.notifications (
    recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
  )
  values (
    new.assigned_staff_id,
    coalesce(v_actor, new.uploaded_by),
    'Website Media Assigned',
    left('You were assigned responsibility for "' || coalesce(new.title, 'Website media item') || '" (' || coalesce(new.placement, 'gallery') || ').', 240),
    'website_media',
    'info',
    '/portal/website-media',
    'website_media',
    new.id::text
  );

  return new;
end;
$$;

revoke all on function public.notify_on_website_media_assigned() from public, anon, authenticated;

drop trigger if exists trg_notify_website_media_assigned on public.website_media;
create trigger trg_notify_website_media_assigned
  after insert or update of assigned_staff_id on public.website_media
  for each row
  execute function public.notify_on_website_media_assigned();

commit;