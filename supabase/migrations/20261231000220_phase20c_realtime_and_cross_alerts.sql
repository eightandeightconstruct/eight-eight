begin;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;

create or replace function public.notify_on_work_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_title text := left(coalesce(nullif(btrim(new.title), ''), 'Work assignment'), 120);
begin
  if tg_op = 'INSERT' then
    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select
      p.id, v_actor, 'New Work Assignment',
      left('You have been assigned: "' || v_title || '".', 240),
      'assignment', 'info', '/portal/assignments/' || new.id::text, 'work_assignment', new.id::text
    from public.profiles p
    where p.id = new.assigned_to
      and p.account_status = 'active'::public.account_status
      and p.id is distinct from v_actor;
    return new;
  end if;

  if new.assigned_to is distinct from old.assigned_to then
    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select
      p.id, v_actor, 'Work Assignment Assigned',
      left('You have been assigned: "' || v_title || '".', 240),
      'assignment', 'info', '/portal/assignments/' || new.id::text, 'work_assignment', new.id::text
    from public.profiles p
    where p.id = new.assigned_to
      and p.account_status = 'active'::public.account_status
      and p.id is distinct from v_actor;
  end if;

  if new.status is distinct from old.status then
    if new.status = 'in_progress'::public.assignment_status then
      insert into public.notifications (
        recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
      )
      select
        p.id, v_actor, 'Assignment Started',
        left('"' || v_title || '" is now in progress.', 240),
        'assignment', 'info', '/portal/assignments/' || new.id::text, 'work_assignment', new.id::text
      from public.profiles p
      where p.account_status = 'active'::public.account_status
        and p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
        and p.id is distinct from v_actor;

    elsif new.status = 'submitted_for_review'::public.assignment_status then
      insert into public.notifications (
        recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
      )
      select
        p.id, v_actor, 'Assignment Submitted for Review',
        left('"' || v_title || '" is ready for management review.', 240),
        'assignment', 'warning', '/portal/assignments/' || new.id::text, 'work_assignment', new.id::text
      from public.profiles p
      where p.account_status = 'active'::public.account_status
        and p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
        and p.id is distinct from v_actor;

    elsif new.status = 'returned'::public.assignment_status then
      insert into public.notifications (
        recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
      )
      select
        p.id, v_actor, 'Assignment Returned',
        left('"' || v_title || '" was returned for updates.', 240),
        'assignment', 'warning', '/portal/assignments/' || new.id::text, 'work_assignment', new.id::text
      from public.profiles p
      where p.id = new.assigned_to
        and p.account_status = 'active'::public.account_status
        and p.id is distinct from v_actor;

    elsif new.status = 'completed'::public.assignment_status then
      insert into public.notifications (
        recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
      )
      select
        p.id, v_actor, 'Assignment Completed',
        left('"' || v_title || '" was approved and marked completed.', 240),
        'assignment', 'success', '/portal/assignments/' || new.id::text, 'work_assignment', new.id::text
      from public.profiles p
      where p.account_status = 'active'::public.account_status
        and p.id is distinct from v_actor
        and (
          p.id = new.assigned_to
          or p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
        );

    elsif new.status = 'cancelled'::public.assignment_status then
      insert into public.notifications (
        recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
      )
      select
        p.id, v_actor, 'Assignment Cancelled',
        left('"' || v_title || '" was cancelled.', 240),
        'assignment', 'warning', '/portal/assignments/' || new.id::text, 'work_assignment', new.id::text
      from public.profiles p
      where p.id = new.assigned_to
        and p.account_status = 'active'::public.account_status
        and p.id is distinct from v_actor;
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.notify_on_site_reports()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_code text := coalesce(nullif(btrim(new.report_code), ''), 'Site report');
  v_title text := left(coalesce(nullif(btrim(new.title), ''), 'Daily report'), 120);
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return new;
  end if;
  if new.status = 'draft'::public.site_report_status then
    return new;
  end if;

  if new.status = 'submitted_for_review'::public.site_report_status then
    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select
      p.id, v_actor, 'New Field Report Submitted',
      left(v_code || ': "' || v_title || '" is awaiting Admin verification.', 240),
      'field_report', 'info', '/portal/field-reports/' || new.id::text, 'site_report', new.id::text
    from public.profiles p
    where p.account_status = 'active'::public.account_status
      and p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
      and p.id is distinct from v_actor;

  elsif new.status = 'admin_verified'::public.site_report_status then
    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select
      p.id, v_actor, 'Field Report Verified — CEO Review',
      left(v_code || ': "' || v_title || '" passed Admin verification and needs final approval.', 240),
      'field_report', 'warning', '/portal/field-reports/' || new.id::text, 'site_report', new.id::text
    from public.profiles p
    where p.account_status = 'active'::public.account_status
      and p.role_code = 'CEO'::public.app_role
      and p.id is distinct from v_actor;

    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select
      p.id, v_actor, 'Field Report Verified',
      left(v_code || ': "' || v_title || '" was verified by Admin and sent to the CEO.', 240),
      'field_report', 'info', '/portal/field-reports/' || new.id::text, 'site_report', new.id::text
    from public.profiles p
    where p.id = new.submitted_by
      and p.account_status = 'active'::public.account_status
      and p.id is distinct from v_actor;

  elsif new.status = 'approved'::public.site_report_status then
    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select
      p.id, v_actor, 'Field Report Approved',
      left(v_code || ': "' || v_title || '" received final CEO approval.', 240),
      'field_report', 'success', '/portal/field-reports/' || new.id::text, 'site_report', new.id::text
    from public.profiles p
    where p.account_status = 'active'::public.account_status
      and p.id is distinct from v_actor
      and (p.id = new.submitted_by or p.role_code = 'ADMIN'::public.app_role);

  elsif new.status = 'returned'::public.site_report_status then
    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select
      p.id, v_actor, 'Field Report Returned',
      left(v_code || ': "' || v_title || '" was returned for corrections.', 240),
      'field_report', 'warning', '/portal/field-reports/' || new.id::text, 'site_report', new.id::text
    from public.profiles p
    where p.account_status = 'active'::public.account_status
      and p.id is distinct from v_actor
      and (
        p.id = new.submitted_by
        or (old.status = 'admin_verified'::public.site_report_status and p.role_code = 'ADMIN'::public.app_role)
      );
  end if;

  return new;
end;
$$;

commit;