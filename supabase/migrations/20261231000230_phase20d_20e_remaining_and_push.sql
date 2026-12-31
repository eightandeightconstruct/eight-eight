begin;

-- 1. Contact Inquiries (status updates)
create or replace function public.notify_on_contact_inquiry_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_subject text := left(coalesce(nullif(btrim(new.subject), ''), 'Website inquiry'), 100);
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  insert into public.notifications (
    recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
  )
  select distinct
    p.id, v_actor,
    'Inquiry Marked ' || initcap(new.status),
    left('"' || v_subject || '" from ' || coalesce(new.full_name, 'visitor') || ' is now ' || new.status || '.', 240),
    'inquiry', 'info', '/portal/inquiries', 'contact_inquiry', new.id::text
  from public.profiles p
  where p.account_status = 'active'::public.account_status
    and p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
    and p.id is distinct from v_actor;

  return new;
end;
$$;
revoke all on function public.notify_on_contact_inquiry_status() from public, anon, authenticated;
drop trigger if exists trg_notify_contact_inquiry_status on public.contact_inquiries;
create trigger trg_notify_contact_inquiry_status
  after update of status on public.contact_inquiries
  for each row execute function public.notify_on_contact_inquiry_status();

-- 2. Quotation Requests (status updates)
create or replace function public.notify_on_quotation_request_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_service text := left(coalesce(nullif(btrim(new.service_category), ''), 'Quotation request'), 100);
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  insert into public.notifications (
    recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
  )
  select distinct
    p.id, v_actor,
    'Quote Request Marked ' || initcap(new.status),
    left(v_service || ' (' || coalesce(new.project_location, 'site') || ') is now ' || new.status || '.', 240),
    'quotation',
    case when new.status = 'quoted' then 'success' else 'info' end,
    '/portal/inquiries', 'quotation_request', new.id::text
  from public.profiles p
  where p.account_status = 'active'::public.account_status
    and p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
    and p.id is distinct from v_actor;

  return new;
end;
$$;
revoke all on function public.notify_on_quotation_request_status() from public, anon, authenticated;
drop trigger if exists trg_notify_quotation_request_status on public.quotation_requests;
create trigger trg_notify_quotation_request_status
  after update of status on public.quotation_requests
  for each row execute function public.notify_on_quotation_request_status();

-- 3. Company Settings
create or replace function public.notify_on_company_settings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
begin
  insert into public.notifications (
    recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
  )
  select distinct
    p.id, v_actor,
    'Company Settings Updated',
    left('Global portal settings for "' || coalesce(nullif(btrim(new.company_name), ''), 'Eight&Eight') || '" were updated.', 240),
    'system', 'warning', '/portal/settings', 'company_settings', 'singleton'
  from public.profiles p
  where p.account_status = 'active'::public.account_status
    and p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
    and p.id is distinct from v_actor;

  return new;
end;
$$;
revoke all on function public.notify_on_company_settings() from public, anon, authenticated;
drop trigger if exists trg_notify_company_settings on public.company_settings;
create trigger trg_notify_company_settings
  after update on public.company_settings
  for each row execute function public.notify_on_company_settings();

-- 4. Field Check-Ins & Check-Outs
create or replace function public.notify_on_field_check_ins()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_name text;
  v_site text := left(coalesce(nullif(btrim(new.site_location), ''), 'site'), 120);
begin
  select full_name into v_name from public.profiles where id = new.supervisor_id;
  v_name := coalesce(nullif(btrim(v_name), ''), 'Site Supervisor');

  if tg_op = 'INSERT' then
    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select distinct
      p.id, v_actor,
      'Site Check-In',
      left(v_name || ' checked in at ' || v_site || '.', 240),
      'field_report', 'info', '/portal/dashboard', 'field_check_in', new.id::text
    from public.profiles p
    where p.account_status = 'active'::public.account_status
      and p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
      and p.id is distinct from v_actor;
  elsif tg_op = 'UPDATE' then
    if old.checked_out_at is null and new.checked_out_at is not null then
      insert into public.notifications (
        recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
      )
      select distinct
        p.id, v_actor,
        'Site Check-Out',
        left(v_name || ' checked out from ' || v_site || '.', 240),
        'field_report', 'info', '/portal/dashboard', 'field_check_in', new.id::text
      from public.profiles p
      where p.account_status = 'active'::public.account_status
        and p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
        and p.id is distinct from v_actor;
    end if;
  end if;

  return new;
end;
$$;
revoke all on function public.notify_on_field_check_ins() from public, anon, authenticated;
drop trigger if exists trg_notify_field_check_ins on public.field_check_ins;
create trigger trg_notify_field_check_ins
  after insert or update of checked_out_at on public.field_check_ins
  for each row execute function public.notify_on_field_check_ins();

-- 5. Legacy Site Field Reports (Phase 05) + Photos
create or replace function public.notify_on_site_field_reports()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_site text := left(coalesce(nullif(btrim(new.site_location), ''), 'site'), 120);
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return new;
  end if;
  if new.status = 'draft'::public.field_report_status then
    return new;
  end if;

  if new.status = 'submitted_to_admin'::public.field_report_status then
    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select distinct
      p.id, v_actor,
      case when new.safety_incident then 'URGENT: Field Report (Safety Incident)' else 'Daily Field Report Submitted' end,
      left('Report for ' || v_site || ' was submitted for Admin review.', 240),
      'field_report',
      case when new.safety_incident then 'urgent' else 'info' end,
      '/portal/field-reports', 'site_field_report', new.id::text
    from public.profiles p
    where p.account_status = 'active'::public.account_status
      and p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
      and p.id is distinct from v_actor;

  elsif new.status = 'admin_approved'::public.field_report_status then
    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select distinct
      p.id, v_actor, 'Field Report Approved by Admin',
      left('Report for ' || v_site || ' was approved by Admin and sent to CEO.', 240),
      'field_report', 'info', '/portal/field-reports', 'site_field_report', new.id::text
    from public.profiles p
    where p.account_status = 'active'::public.account_status
      and p.id is distinct from v_actor
      and (p.role_code = 'CEO'::public.app_role or p.id = new.supervisor_id);

  elsif new.status = 'ceo_approved'::public.field_report_status then
    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select distinct
      p.id, v_actor, 'Field Report Final Approval',
      left('Report for ' || v_site || ' received final CEO approval.', 240),
      'field_report', 'success', '/portal/field-reports', 'site_field_report', new.id::text
    from public.profiles p
    where p.account_status = 'active'::public.account_status
      and p.id is distinct from v_actor
      and (p.role_code = 'ADMIN'::public.app_role or p.id = new.supervisor_id);

  elsif new.status in ('admin_rejected'::public.field_report_status, 'ceo_rejected'::public.field_report_status) then
    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select distinct
      p.id, v_actor, 'Field Report Returned',
      left('Report for ' || v_site || ' was rejected/returned for review.', 240),
      'field_report', 'warning', '/portal/field-reports', 'site_field_report', new.id::text
    from public.profiles p
    where p.account_status = 'active'::public.account_status
      and p.id is distinct from v_actor
      and (
        p.id = new.supervisor_id
        or (new.status = 'ceo_rejected'::public.field_report_status and p.role_code = 'ADMIN'::public.app_role)
      );
  end if;

  return new;
end;
$$;
revoke all on function public.notify_on_site_field_reports() from public, anon, authenticated;
drop trigger if exists trg_notify_site_field_reports on public.site_field_reports;
create trigger trg_notify_site_field_reports
  after insert or update of status on public.site_field_reports
  for each row execute function public.notify_on_site_field_reports();

create or replace function public.notify_on_site_field_report_photos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_report_id uuid := case when tg_op = 'DELETE' then old.report_id else new.report_id end;
  v_parent_status public.field_report_status;
  v_site text;
begin
  select status, site_location into v_parent_status, v_site
  from public.site_field_reports where id = v_report_id;

  if v_parent_status is null or v_parent_status = 'draft'::public.field_report_status then
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  insert into public.notifications (
    recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
  )
  select distinct
    p.id, v_actor,
    case when tg_op = 'DELETE' then 'Field Report Photo Removed' else 'Field Report Photo Added' end,
    left('Photo ' || case when tg_op = 'DELETE' then 'removed from' else 'added to' end || ' report for ' || coalesce(v_site, 'site') || '.', 240),
    'field_report', 'info', '/portal/field-reports', 'site_field_report', v_report_id::text
  from public.profiles p
  where p.account_status = 'active'::public.account_status
    and p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
    and p.id is distinct from v_actor;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke all on function public.notify_on_site_field_report_photos() from public, anon, authenticated;
drop trigger if exists trg_notify_site_field_report_photos on public.site_field_report_photos;
create trigger trg_notify_site_field_report_photos
  after insert or delete on public.site_field_report_photos
  for each row execute function public.notify_on_site_field_report_photos();

-- 6. Staff Profiles
create or replace function public.notify_on_profiles_staff()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_name text := left(coalesce(nullif(btrim(new.full_name), ''), 'Staff member'), 100);
begin
  if tg_op = 'INSERT' then
    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select distinct
      p.id, v_actor,
      'New Staff Account Created',
      left(v_name || ' was added as ' || new.role_code::text || '.', 240),
      'permission', 'info', '/portal/staff/' || new.id::text, 'profile', new.id::text
    from public.profiles p
    where p.account_status = 'active'::public.account_status
      and p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
      and p.id is distinct from v_actor;
    return new;
  end if;

  if new.account_status is distinct from old.account_status then
    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select distinct
      p.id, v_actor,
      'Staff Account ' || initcap(new.account_status::text),
      left(v_name || '''s account status changed to ' || new.account_status::text || '.', 240),
      'permission',
      case when new.account_status = 'active'::public.account_status then 'success' else 'warning' end,
      '/portal/staff/' || new.id::text, 'profile', new.id::text
    from public.profiles p
    where p.account_status = 'active'::public.account_status
      and p.id is distinct from v_actor
      and (
        p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
        or (new.account_status = 'active'::public.account_status and p.id = new.id)
      );
  end if;

  if new.role_code is distinct from old.role_code then
    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select distinct
      p.id, v_actor,
      'Staff Role Updated',
      left(v_name || '''s role changed to ' || new.role_code::text || '.', 240),
      'permission', 'warning', '/portal/staff/' || new.id::text, 'profile', new.id::text
    from public.profiles p
    where p.account_status = 'active'::public.account_status
      and p.id is distinct from v_actor
      and (p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role) or p.id = new.id);
  elsif new.department_id is distinct from old.department_id then
    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select distinct
      p.id, v_actor,
      'Staff Department Changed',
      left(v_name || '''s department assignment was updated.', 240),
      'permission', 'info', '/portal/staff/' || new.id::text, 'profile', new.id::text
    from public.profiles p
    where p.account_status = 'active'::public.account_status
      and p.id is distinct from v_actor
      and (p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role) or p.id = new.id);
  end if;

  return new;
end;
$$;
revoke all on function public.notify_on_profiles_staff() from public, anon, authenticated;
drop trigger if exists trg_notify_profiles_staff on public.profiles;
create trigger trg_notify_profiles_staff
  after insert or update of account_status, role_code, department_id on public.profiles
  for each row execute function public.notify_on_profiles_staff();

-- 7. Assignment Targets & Evidence
create or replace function public.notify_on_assignment_targets()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_actor_role public.app_role;
  v_parent_title text;
  v_assigned_to uuid;
  v_parent_status public.assignment_status;
begin
  select role_code into v_actor_role from public.profiles where id = v_actor;
  select title, assigned_to, status into v_parent_title, v_assigned_to, v_parent_status
  from public.work_assignments where id = new.assignment_id;

  if v_parent_status is null or v_parent_status = 'cancelled'::public.assignment_status then
    return new;
  end if;

  if tg_op = 'UPDATE' and new.is_completed is not distinct from old.is_completed then
    return new;
  end if;

  insert into public.notifications (
    recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
  )
  select distinct
    p.id, v_actor,
    case
      when tg_op = 'INSERT' then 'Assignment Target Added'
      when new.is_completed then 'Assignment Target Completed'
      else 'Assignment Target Reopened'
    end,
    left('Target "' || coalesce(new.title, 'item') || '" on "' || coalesce(v_parent_title, 'assignment') || '".', 240),
    'assignment',
    case when tg_op = 'UPDATE' and new.is_completed then 'success' else 'info' end,
    '/portal/assignments/' || new.assignment_id::text, 'assignment_target', new.id::text
  from public.profiles p
  where p.account_status = 'active'::public.account_status
    and p.id is distinct from v_actor
    and (
      (v_actor_role = 'SITE_SUPERVISOR'::public.app_role and p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role))
      or (v_actor_role is distinct from 'SITE_SUPERVISOR'::public.app_role and p.id = v_assigned_to)
    );

  return new;
end;
$$;
revoke all on function public.notify_on_assignment_targets() from public, anon, authenticated;
drop trigger if exists trg_notify_assignment_targets on public.assignment_targets;
create trigger trg_notify_assignment_targets
  after insert or update of is_completed on public.assignment_targets
  for each row execute function public.notify_on_assignment_targets();

create or replace function public.notify_on_assignment_evidence()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_assignment_id uuid := case when tg_op = 'DELETE' then old.assignment_id else new.assignment_id end;
  v_parent_title text;
  v_assigned_to uuid;
begin
  select title, assigned_to into v_parent_title, v_assigned_to
  from public.work_assignments where id = v_assignment_id;

  if v_parent_title is null then
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  insert into public.notifications (
    recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
  )
  select distinct
    p.id, v_actor,
    case when tg_op = 'DELETE' then 'Assignment Proof Removed' else 'Assignment Proof Uploaded' end,
    left('Proof file ' || case when tg_op = 'DELETE' then 'removed from' else 'uploaded to' end || ' "' || v_parent_title || '".', 240),
    'assignment', 'info', '/portal/assignments/' || v_assignment_id::text, 'work_assignment', v_assignment_id::text
  from public.profiles p
  where p.account_status = 'active'::public.account_status
    and p.id is distinct from v_actor
    and (p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role) or p.id = v_assigned_to);

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke all on function public.notify_on_assignment_evidence() from public, anon, authenticated;
drop trigger if exists trg_notify_assignment_evidence on public.assignment_evidence;
create trigger trg_notify_assignment_evidence
  after insert or delete on public.assignment_evidence
  for each row execute function public.notify_on_assignment_evidence();

-- 8. Site Report Evidence + require_evidence + delete
create or replace function public.notify_on_site_report_evidence()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_report_id uuid := case when tg_op = 'DELETE' then old.report_id else new.report_id end;
  v_code text;
  v_status public.site_report_status;
  v_submitted_by uuid;
begin
  select report_code, status, submitted_by into v_code, v_status, v_submitted_by
  from public.site_reports where id = v_report_id;

  if v_status is null or v_status = 'draft'::public.site_report_status then
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  insert into public.notifications (
    recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
  )
  select distinct
    p.id, v_actor,
    case when tg_op = 'DELETE' then 'Field Report Proof Removed' else 'Field Report Proof Uploaded' end,
    left(coalesce(v_code, 'Site report') || ' proof ' || case when tg_op = 'DELETE' then 'removed.' else 'attached.' end, 240),
    'field_report', 'info', '/portal/field-reports/' || v_report_id::text, 'site_report', v_report_id::text
  from public.profiles p
  where p.account_status = 'active'::public.account_status
    and p.id is distinct from v_actor
    and (p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role) or p.id = v_submitted_by);

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke all on function public.notify_on_site_report_evidence() from public, anon, authenticated;
drop trigger if exists trg_notify_site_report_evidence on public.site_report_evidence;
create trigger trg_notify_site_report_evidence
  after insert or delete on public.site_report_evidence
  for each row execute function public.notify_on_site_report_evidence();

create or replace function public.notify_on_site_report_meta_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
begin
  if tg_op = 'UPDATE' then
    if new.require_evidence is not distinct from old.require_evidence then
      return new;
    end if;
    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select distinct
      p.id, v_actor,
      'Report Proof Requirement Changed',
      left(coalesce(new.report_code, 'Site report') || ' proof is now ' || case when new.require_evidence then 'required.' else 'optional.' end, 240),
      'field_report', 'warning', '/portal/field-reports/' || new.id::text, 'site_report', new.id::text
    from public.profiles p
    where p.account_status = 'active'::public.account_status
      and p.id is distinct from v_actor
      and (p.id = new.submitted_by or p.role_code = 'ADMIN'::public.app_role);
    return new;
  end if;

  if old.status <> 'draft'::public.site_report_status then
    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select distinct
      p.id, v_actor,
      'Field Report Deleted',
      left(coalesce(old.report_code, 'Site report') || ' was deleted by management.', 240),
      'field_report', 'warning', '/portal/field-reports', 'site_report', old.id::text
    from public.profiles p
    where p.account_status = 'active'::public.account_status
      and p.id is distinct from v_actor
      and (p.id = old.submitted_by or p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role));
  end if;

  return old;
end;
$$;
revoke all on function public.notify_on_site_report_meta_delete() from public, anon, authenticated;
drop trigger if exists trg_notify_site_report_meta on public.site_reports;
create trigger trg_notify_site_report_meta
  after update of require_evidence on public.site_reports
  for each row execute function public.notify_on_site_report_meta_delete();
drop trigger if exists trg_notify_site_report_delete on public.site_reports;
create trigger trg_notify_site_report_delete
  after delete on public.site_reports
  for each row execute function public.notify_on_site_report_meta_delete();

-- 9. Projects & Project Members
create or replace function public.notify_on_projects()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_name text := left(coalesce(nullif(btrim(new.name), ''), 'Project'), 120);
begin
  if tg_op = 'INSERT' then
    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select distinct
      p.id, v_actor,
      'New Project Created',
      left(coalesce(new.project_code, '') || ' "' || v_name || '" has been created.', 240),
      'system', 'info', '/portal/projects/' || new.id::text, 'project', new.id::text
    from public.profiles p
    where p.account_status = 'active'::public.account_status
      and p.id is distinct from v_actor
      and (p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role) or p.id = new.manager_id);
    return new;
  end if;

  if new.status is distinct from old.status then
    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select distinct
      p.id, v_actor,
      'Project Status Updated',
      left('"' || v_name || '" moved to ' || replace(new.status::text, '_', ' ') || '.', 240),
      'system',
      case
        when new.status = 'completed'::public.project_status then 'success'
        when new.status = 'on_hold'::public.project_status then 'warning'
        else 'info'
      end,
      '/portal/projects/' || new.id::text, 'project', new.id::text
    from public.profiles p
    where p.account_status = 'active'::public.account_status
      and p.id is distinct from v_actor
      and (
        p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
        or p.id = new.manager_id
        or exists (
          select 1 from public.project_members pm
          where pm.project_id = new.id and pm.profile_id = p.id
        )
      );
  end if;

  if new.manager_id is distinct from old.manager_id and new.manager_id is not null then
    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select distinct
      p.id, v_actor,
      'Assigned as Project Manager',
      left('You are now assigned as manager for "' || v_name || '".', 240),
      'system', 'info', '/portal/projects/' || new.id::text, 'project', new.id::text
    from public.profiles p
    where p.id = new.manager_id
      and p.account_status = 'active'::public.account_status
      and p.id is distinct from v_actor;
  end if;

  return new;
end;
$$;
revoke all on function public.notify_on_projects() from public, anon, authenticated;
drop trigger if exists trg_notify_projects on public.projects;
create trigger trg_notify_projects
  after insert or update of status, manager_id on public.projects
  for each row execute function public.notify_on_projects();

create or replace function public.notify_on_project_members()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_project_id uuid := case when tg_op = 'DELETE' then old.project_id else new.project_id end;
  v_profile_id uuid := case when tg_op = 'DELETE' then old.profile_id else new.profile_id end;
  v_project_name text;
begin
  select name into v_project_name from public.projects where id = v_project_id;
  v_project_name := left(coalesce(nullif(btrim(v_project_name), ''), 'project'), 100);

  if tg_op = 'UPDATE' and new.member_role is not distinct from old.member_role then
    return new;
  end if;

  insert into public.notifications (
    recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
  )
  select distinct
    p.id, v_actor,
    case
      when tg_op = 'INSERT' then 'Added to Project Team'
      when tg_op = 'DELETE' then 'Removed from Project Team'
      else 'Project Role Updated'
    end,
    left(
      case
        when tg_op = 'INSERT' then 'Team member added to "' || v_project_name || '".'
        when tg_op = 'DELETE' then 'Team member removed from "' || v_project_name || '".'
        else 'Project role updated on "' || v_project_name || '".'
      end,
      240
    ),
    'system',
    case when tg_op = 'DELETE' then 'warning' else 'info' end,
    case when tg_op = 'DELETE' then '/portal/projects' else '/portal/projects/' || v_project_id::text end,
    'project_member', v_project_id::text
  from public.profiles p
  where p.account_status = 'active'::public.account_status
    and p.id is distinct from v_actor
    and (p.id = v_profile_id or p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role));

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke all on function public.notify_on_project_members() from public, anon, authenticated;
drop trigger if exists trg_notify_project_members on public.project_members;
create trigger trg_notify_project_members
  after insert or update of member_role or delete on public.project_members
  for each row execute function public.notify_on_project_members();

-- 10. Website Media events
create or replace function public.notify_on_website_media_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_title text;
  v_alert_title text;
  v_alert_body text;
  v_severity text := 'info';
begin
  if tg_op = 'INSERT' then
    v_title := left(coalesce(nullif(btrim(new.title), ''), 'Media item'), 100);
    v_alert_title := 'Website Media Uploaded';
    v_alert_body := left('"' || v_title || '" was uploaded (' || new.placement || ').', 240);
  elsif tg_op = 'UPDATE' then
    if new.is_published is not distinct from old.is_published
       and new.is_featured is not distinct from old.is_featured then
      return new;
    end if;
    v_title := left(coalesce(nullif(btrim(new.title), ''), 'Media item'), 100);
    if new.is_published is distinct from old.is_published then
      v_alert_title := case when new.is_published then 'Website Media Published' else 'Website Media Unpublished' end;
      v_alert_body := left('"' || v_title || '" is now ' || case when new.is_published then 'live.' else 'hidden.' end, 240);
      v_severity := case when new.is_published then 'success' else 'warning' end;
    else
      v_alert_title := 'Website Media Featured Status Changed';
      v_alert_body := left('"' || v_title || '" featured flag was updated.', 240);
    end if;
  else
    v_title := left(coalesce(nullif(btrim(old.title), ''), 'Media item'), 100);
    v_alert_title := 'Website Media Deleted';
    v_alert_body := left('"' || v_title || '" was deleted from website media.', 240);
    v_severity := 'warning';
  end if;

  insert into public.notifications (
    recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
  )
  select distinct
    p.id, v_actor, v_alert_title, v_alert_body,
    'website_media', v_severity, '/portal/website-media', 'website_media',
    case when tg_op = 'DELETE' then old.id::text else new.id::text end
  from public.profiles p
  where p.account_status = 'active'::public.account_status
    and p.id is distinct from v_actor
    and (
      p.role_code = 'CEO'::public.app_role
      or exists (
        select 1 from public.user_permissions up
        where up.user_id = p.id
          and up.permission_key = 'website.manage_media'
          and up.granted = true
      )
    );

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke all on function public.notify_on_website_media_events() from public, anon, authenticated;
drop trigger if exists trg_notify_website_media_events on public.website_media;
create trigger trg_notify_website_media_events
  after insert or update of is_published, is_featured or delete on public.website_media
  for each row execute function public.notify_on_website_media_events();

-- 11. Expense Request Cancellation & Financial Transaction Delete (CEO only)
create or replace function public.notify_on_expense_request_cancelled()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
begin
  if new.status = 'cancelled'::public.expense_request_status
     and old.status in (
       'submitted'::public.expense_request_status,
       'approved'::public.expense_request_status,
       'returned'::public.expense_request_status
     ) then
    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select distinct
      p.id, v_actor,
      'Expense Request Cancelled',
      left('"' || coalesce(new.title, 'Expense request') || '" was cancelled.', 240),
      'expense', 'warning', '/portal/finance', 'expense_request', new.id::text
    from public.profiles p
    where p.account_status = 'active'::public.account_status
      and p.role_code = 'CEO'::public.app_role
      and p.id is distinct from v_actor;
  end if;
  return new;
end;
$$;
revoke all on function public.notify_on_expense_request_cancelled() from public, anon, authenticated;
drop trigger if exists trg_notify_expense_request_cancelled on public.expense_requests;
create trigger trg_notify_expense_request_cancelled
  after update of status on public.expense_requests
  for each row execute function public.notify_on_expense_request_cancelled();

create or replace function public.notify_on_financial_tx_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
begin
  if old.status <> 'draft'::public.transaction_status then
    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select distinct
      p.id, v_actor,
      'Financial Transaction Deleted',
      left('"' || coalesce(old.title, 'Transaction') || '" was removed.', 240),
      'finance', 'warning', '/portal/finance', 'financial_transaction', old.id::text
    from public.profiles p
    where p.account_status = 'active'::public.account_status
      and p.role_code = 'CEO'::public.app_role
      and p.id is distinct from v_actor;
  end if;
  return old;
end;
$$;
revoke all on function public.notify_on_financial_tx_delete() from public, anon, authenticated;
drop trigger if exists trg_notify_financial_tx_delete on public.financial_transactions;
create trigger trg_notify_financial_tx_delete
  after delete on public.financial_transactions
  for each row execute function public.notify_on_financial_tx_delete();

-- 12. Billing Settings, Quotations, Invoices, Payments, Receipts (fail-closed: CEO only)
create or replace function public.notify_on_company_billing_settings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
begin
  insert into public.notifications (
    recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
  )
  select distinct
    p.id, v_actor, 'Billing Settings Updated',
    'Company billing details or bank info were updated.',
    'finance', 'warning', '/portal/settings/billing', 'company_billing_settings', 'singleton'
  from public.profiles p
  where p.account_status = 'active'::public.account_status
    and p.role_code = 'CEO'::public.app_role
    and p.id is distinct from v_actor;
  return new;
end;
$$;
revoke all on function public.notify_on_company_billing_settings() from public, anon, authenticated;
drop trigger if exists trg_notify_company_billing_settings on public.company_billing_settings;
create trigger trg_notify_company_billing_settings
  after update on public.company_billing_settings
  for each row execute function public.notify_on_company_billing_settings();

create or replace function public.notify_on_quotations()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_amt text := '₦' || to_char(coalesce(new.total_ngn, 0), 'FM999,999,999,999.00');
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return new;
  end if;
  if new.status = 'draft'::public.quotation_status then
    return new;
  end if;

  insert into public.notifications (
    recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
  )
  select distinct
    p.id, v_actor,
    'Quotation ' || initcap(new.status::text),
    left(coalesce(new.quote_code, 'Quote') || ' for ' || coalesce(new.client_name, 'client') || ' (' || v_amt || ') is now ' || new.status::text || '.', 240),
    'quotation',
    case
      when new.status in ('accepted'::public.quotation_status, 'converted'::public.quotation_status) then 'success'
      when new.status in ('declined'::public.quotation_status, 'expired'::public.quotation_status, 'cancelled'::public.quotation_status) then 'warning'
      else 'info'
    end,
    '/portal/invoices', 'quotation', new.id::text
  from public.profiles p
  where p.account_status = 'active'::public.account_status
    and p.role_code = 'CEO'::public.app_role
    and p.id is distinct from v_actor;
  return new;
end;
$$;
revoke all on function public.notify_on_quotations() from public, anon, authenticated;
drop trigger if exists trg_notify_quotations on public.quotations;
create trigger trg_notify_quotations
  after insert or update of status on public.quotations
  for each row execute function public.notify_on_quotations();

create or replace function public.notify_on_invoices()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_amt text := '₦' || to_char(coalesce(new.total_ngn, 0), 'FM999,999,999,999.00');
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return new;
  end if;
  if new.status = 'draft'::public.invoice_status then
    return new;
  end if;

  insert into public.notifications (
    recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
  )
  select distinct
    p.id, v_actor,
    'Invoice ' || initcap(replace(new.status::text, '_', ' ')),
    left(coalesce(new.invoice_code, 'Invoice') || ' for ' || coalesce(new.client_name, 'client') || ' (' || v_amt || ').', 240),
    'finance',
    case
      when new.status = 'paid'::public.invoice_status then 'success'
      when new.status = 'voided'::public.invoice_status then 'warning'
      else 'info'
    end,
    '/portal/invoices', 'invoice', new.id::text
  from public.profiles p
  where p.account_status = 'active'::public.account_status
    and p.role_code = 'CEO'::public.app_role
    and p.id is distinct from v_actor;
  return new;
end;
$$;
revoke all on function public.notify_on_invoices() from public, anon, authenticated;
drop trigger if exists trg_notify_invoices on public.invoices;
create trigger trg_notify_invoices
  after insert or update of status on public.invoices
  for each row execute function public.notify_on_invoices();

create or replace function public.notify_on_invoice_payments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_code text;
  v_amt text := '₦' || to_char(coalesce(new.amount_ngn, 0), 'FM999,999,999,999.00');
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return new;
  end if;
  select invoice_code into v_code from public.invoices where id = new.invoice_id;

  insert into public.notifications (
    recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
  )
  select distinct
    p.id, v_actor,
    case when new.status = 'voided' then 'Invoice Payment Voided' else 'Invoice Payment Recorded' end,
    left(v_amt || ' linked to ' || coalesce(v_code, 'invoice') || '.', 240),
    'finance',
    case when new.status = 'voided' then 'warning' else 'success' end,
    '/portal/invoices', 'invoice_payment', new.id::text
  from public.profiles p
  where p.account_status = 'active'::public.account_status
    and p.role_code = 'CEO'::public.app_role
    and p.id is distinct from v_actor;
  return new;
end;
$$;
revoke all on function public.notify_on_invoice_payments() from public, anon, authenticated;
drop trigger if exists trg_notify_invoice_payments on public.invoice_payments;
create trigger trg_notify_invoice_payments
  after insert or update of status on public.invoice_payments
  for each row execute function public.notify_on_invoice_payments();

create or replace function public.notify_on_payment_receipts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_amt text := '₦' || to_char(coalesce(new.amount_ngn, 0), 'FM999,999,999,999.00');
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return new;
  end if;

  insert into public.notifications (
    recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
  )
  select distinct
    p.id, v_actor,
    case when new.status = 'voided'::public.receipt_status then 'Payment Receipt Voided' else 'Payment Receipt Issued' end,
    left(coalesce(new.receipt_code, 'Receipt') || ' — ' || coalesce(new.payer_name, 'client') || ' (' || v_amt || ').', 240),
    'finance',
    case when new.status = 'voided'::public.receipt_status then 'warning' else 'success' end,
    '/portal/invoices', 'payment_receipt', new.id::text
  from public.profiles p
  where p.account_status = 'active'::public.account_status
    and p.role_code = 'CEO'::public.app_role
    and p.id is distinct from v_actor;
  return new;
end;
$$;
revoke all on function public.notify_on_payment_receipts() from public, anon, authenticated;
drop trigger if exists trg_notify_payment_receipts on public.payment_receipts;
create trigger trg_notify_payment_receipts
  after insert or update of status on public.payment_receipts
  for each row execute function public.notify_on_payment_receipts();

-- 13. Procurement (CEO only) & Inventory Ops
create or replace function public.notify_on_vendors()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return new;
  end if;

  insert into public.notifications (
    recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
  )
  select distinct
    p.id, v_actor,
    case when tg_op = 'INSERT' then 'New Vendor Added' else 'Vendor Status Updated' end,
    left(coalesce(new.name, 'Vendor') || ' (' || new.status::text || ').', 240),
    'finance',
    case when new.status = 'blacklisted'::public.vendor_status then 'warning' else 'info' end,
    '/portal/procurement', 'vendor', new.id::text
  from public.profiles p
  where p.account_status = 'active'::public.account_status
    and p.role_code = 'CEO'::public.app_role
    and p.id is distinct from v_actor;
  return new;
end;
$$;
revoke all on function public.notify_on_vendors() from public, anon, authenticated;
drop trigger if exists trg_notify_vendors on public.vendors;
create trigger trg_notify_vendors
  after insert or update of status on public.vendors
  for each row execute function public.notify_on_vendors();

create or replace function public.notify_on_purchase_orders()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_amt text := '₦' || to_char(coalesce(new.total_ngn, 0), 'FM999,999,999,999.00');
begin
  if tg_op = 'UPDATE'
     and new.status is not distinct from old.status
     and new.payment_status is not distinct from old.payment_status then
    return new;
  end if;
  if new.status = 'draft'::public.purchase_order_status then
    return new;
  end if;

  insert into public.notifications (
    recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
  )
  select distinct
    p.id, v_actor,
    'Purchase Order ' || initcap(replace(new.status::text, '_', ' ')),
    left(coalesce(new.po_code, 'PO') || ': "' || coalesce(new.title, 'Order') || '" (' || v_amt || ', ' || replace(new.payment_status::text, '_', ' ') || ').', 240),
    'finance',
    case
      when new.status in ('approved'::public.purchase_order_status, 'received'::public.purchase_order_status) then 'success'
      when new.status in ('pending_approval'::public.purchase_order_status, 'cancelled'::public.purchase_order_status) then 'warning'
      else 'info'
    end,
    '/portal/procurement', 'purchase_order', new.id::text
  from public.profiles p
  where p.account_status = 'active'::public.account_status
    and p.role_code = 'CEO'::public.app_role
    and p.id is distinct from v_actor;
  return new;
end;
$$;
revoke all on function public.notify_on_purchase_orders() from public, anon, authenticated;
drop trigger if exists trg_notify_purchase_orders on public.purchase_orders;
create trigger trg_notify_purchase_orders
  after insert or update of status, payment_status on public.purchase_orders
  for each row execute function public.notify_on_purchase_orders();

create or replace function public.notify_on_purchase_order_payments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_code text;
  v_amt text := '₦' || to_char(coalesce(new.amount_ngn, 0), 'FM999,999,999,999.00');
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return new;
  end if;
  select po_code into v_code from public.purchase_orders where id = new.purchase_order_id;

  insert into public.notifications (
    recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
  )
  select distinct
    p.id, v_actor,
    case when new.status = 'voided' then 'PO Payment Voided' else 'PO Payment Recorded' end,
    left(v_amt || ' linked to ' || coalesce(v_code, 'purchase order') || '.', 240),
    'finance',
    case when new.status = 'voided' then 'warning' else 'success' end,
    '/portal/procurement', 'purchase_order_payment', new.id::text
  from public.profiles p
  where p.account_status = 'active'::public.account_status
    and p.role_code = 'CEO'::public.app_role
    and p.id is distinct from v_actor;
  return new;
end;
$$;
revoke all on function public.notify_on_purchase_order_payments() from public, anon, authenticated;
drop trigger if exists trg_notify_purchase_order_payments on public.purchase_order_payments;
create trigger trg_notify_purchase_order_payments
  after insert or update of status on public.purchase_order_payments
  for each row execute function public.notify_on_purchase_order_payments();

create or replace function public.notify_on_inventory_low_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_crossed boolean := false;
begin
  if not new.is_active or new.reorder_level <= 0 or new.quantity_on_hand > new.reorder_level then
    return new;
  end if;

  if tg_op = 'INSERT' then
    v_crossed := true;
  elsif tg_op = 'UPDATE' then
    v_crossed := (old.quantity_on_hand > old.reorder_level) or (old.reorder_level < new.quantity_on_hand);
  end if;

  if not v_crossed then
    return new;
  end if;

  insert into public.notifications (
    recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
  )
  select distinct
    p.id, v_actor,
    'Low Stock Alert',
    left(coalesce(new.name, 'Inventory item') || ' is at ' || new.quantity_on_hand::text || ' ' || new.unit || ' (reorder at ' || new.reorder_level::text || ').', 240),
    'equipment', 'urgent', '/portal/inventory', 'inventory_item', new.id::text
  from public.profiles p
  where p.account_status = 'active'::public.account_status
    and p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role);
  return new;
end;
$$;
revoke all on function public.notify_on_inventory_low_stock() from public, anon, authenticated;
drop trigger if exists trg_notify_inventory_low_stock on public.inventory_items;
create trigger trg_notify_inventory_low_stock
  after insert or update of quantity_on_hand, reorder_level on public.inventory_items
  for each row execute function public.notify_on_inventory_low_stock();

create or replace function public.notify_on_stock_movements()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_item_name text;
  v_unit text;
begin
  select name, unit into v_item_name, v_unit
  from public.inventory_items where id = new.inventory_item_id;

  insert into public.notifications (
    recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
  )
  select distinct
    p.id, v_actor,
    'Stock ' || initcap(replace(new.movement_type::text, '_', ' ')),
    left(coalesce(v_item_name, 'Item') || ': ' || new.quantity_delta::text || ' ' || coalesce(v_unit, '') || ' (balance: ' || new.quantity_after::text || ').', 240),
    'equipment', 'info', '/portal/inventory', 'stock_movement', new.id::text
  from public.profiles p
  where p.account_status = 'active'::public.account_status
    and p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
    and p.id is distinct from v_actor;
  return new;
end;
$$;
revoke all on function public.notify_on_stock_movements() from public, anon, authenticated;
drop trigger if exists trg_notify_stock_movements on public.stock_movements;
create trigger trg_notify_stock_movements
  after insert on public.stock_movements
  for each row execute function public.notify_on_stock_movements();

-- 14. Equipment Assets, Assignments & Maintenance
create or replace function public.notify_on_equipment_assets()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
begin
  if tg_op = 'INSERT' then
    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select distinct
      p.id, v_actor,
      'New Equipment Registered',
      left(coalesce(new.asset_code, 'EQP') || ': "' || coalesce(new.name, 'Asset') || '" added.', 240),
      'equipment', 'info', '/portal/equipment', 'equipment_asset', new.id::text
    from public.profiles p
    where p.account_status = 'active'::public.account_status
      and p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
      and p.id is distinct from v_actor;
    return new;
  end if;

  if new.status is distinct from old.status then
    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select distinct
      p.id, v_actor,
      'Equipment Status Changed',
      left(coalesce(new.asset_code, 'EQP') || ' "' || coalesce(new.name, 'Asset') || '" is now ' || replace(new.status::text, '_', ' ') || '.', 240),
      'equipment',
      case
        when new.status in ('out_of_service'::public.equipment_status, 'retired'::public.equipment_status, 'disposed'::public.equipment_status) then 'warning'
        else 'info'
      end,
      '/portal/equipment', 'equipment_asset', new.id::text
    from public.profiles p
    where p.account_status = 'active'::public.account_status
      and p.id is distinct from v_actor
      and (p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role) or p.id = new.assigned_to_profile_id);
  end if;
  return new;
end;
$$;
revoke all on function public.notify_on_equipment_assets() from public, anon, authenticated;
drop trigger if exists trg_notify_equipment_assets on public.equipment_assets;
create trigger trg_notify_equipment_assets
  after insert or update of status on public.equipment_assets
  for each row execute function public.notify_on_equipment_assets();

create or replace function public.notify_on_equipment_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_asset_name text;
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return new;
  end if;
  select name into v_asset_name from public.equipment_assets where id = new.equipment_id;

  insert into public.notifications (
    recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
  )
  select distinct
    p.id, v_actor,
    case
      when tg_op = 'INSERT' then 'Equipment Checked Out'
      when new.status = 'returned'::public.equipment_assignment_status then 'Equipment Checked In'
      else 'Equipment Assignment Cancelled'
    end,
    left(coalesce(v_asset_name, 'Equipment') || ' (' || coalesce(new.site_location, new.custodian_name, 'site') || ').', 240),
    'equipment',
    case when tg_op = 'UPDATE' and new.status = 'cancelled'::public.equipment_assignment_status then 'warning' else 'info' end,
    '/portal/equipment', 'equipment_assignment', new.id::text
  from public.profiles p
  where p.account_status = 'active'::public.account_status
    and p.id is distinct from v_actor
    and (p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role) or p.id = new.custodian_profile_id);
  return new;
end;
$$;
revoke all on function public.notify_on_equipment_assignments() from public, anon, authenticated;
drop trigger if exists trg_notify_equipment_assignments on public.equipment_assignments;
create trigger trg_notify_equipment_assignments
  after insert or update of status on public.equipment_assignments
  for each row execute function public.notify_on_equipment_assignments();

create or replace function public.notify_on_equipment_maintenance_logs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_asset_name text;
  v_custodian uuid;
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return new;
  end if;
  select name, assigned_to_profile_id into v_asset_name, v_custodian
  from public.equipment_assets where id = new.equipment_id;

  insert into public.notifications (
    recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
  )
  select distinct
    p.id, v_actor,
    'Equipment Maintenance ' || initcap(replace(new.status::text, '_', ' ')),
    left(coalesce(v_asset_name, 'Equipment') || ' — "' || coalesce(new.title, 'Service') || '".', 240),
    'equipment',
    case
      when new.status = 'completed'::public.maintenance_status then 'success'
      when new.status = 'cancelled'::public.maintenance_status then 'warning'
      else 'info'
    end,
    '/portal/equipment', 'equipment_maintenance', new.id::text
  from public.profiles p
  where p.account_status = 'active'::public.account_status
    and p.id is distinct from v_actor
    and (p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role) or p.id = v_custodian);
  return new;
end;
$$;
revoke all on function public.notify_on_equipment_maintenance_logs() from public, anon, authenticated;
drop trigger if exists trg_notify_equipment_maintenance_logs on public.equipment_maintenance_logs;
create trigger trg_notify_equipment_maintenance_logs
  after insert or update of status on public.equipment_maintenance_logs
  for each row execute function public.notify_on_equipment_maintenance_logs();

-- 15. Web Push Subscriptions
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%'),
  p256dh text not null check (char_length(trim(p256dh)) >= 16),
  auth text not null check (char_length(trim(auth)) >= 8),
  device_label text check (device_label is null or char_length(device_label) <= 120),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index if not exists idx_push_subscriptions_user
  on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

revoke all on table public.push_subscriptions from public, anon, authenticated;
grant select, insert, update, delete on table public.push_subscriptions to authenticated;
grant select, insert, update, delete on table public.push_subscriptions to service_role;

drop policy if exists "Users read own push subscriptions" on public.push_subscriptions;
create policy "Users read own push subscriptions"
  on public.push_subscriptions for select
  using (user_id = (select auth.uid()));

drop policy if exists "Users insert own push subscriptions" on public.push_subscriptions;
create policy "Users insert own push subscriptions"
  on public.push_subscriptions for insert
  with check (user_id = (select auth.uid()));

drop policy if exists "Users update own push subscriptions" on public.push_subscriptions;
create policy "Users update own push subscriptions"
  on public.push_subscriptions for update
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Users delete own push subscriptions" on public.push_subscriptions;
create policy "Users delete own push subscriptions"
  on public.push_subscriptions for delete
  using (user_id = (select auth.uid()));

commit;