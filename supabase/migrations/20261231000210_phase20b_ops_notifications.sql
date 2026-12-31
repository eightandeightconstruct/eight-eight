begin;

grant select, insert, update, delete on table public.notifications to service_role;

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
    if new.status = 'submitted_for_review'::public.assignment_status then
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
      where p.id = new.assigned_to
        and p.account_status = 'active'::public.account_status
        and p.id is distinct from v_actor;
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.notify_on_work_assignments() from public, anon, authenticated;
drop trigger if exists trg_notify_work_assignments on public.work_assignments;
create trigger trg_notify_work_assignments
  after insert or update on public.work_assignments
  for each row
  execute function public.notify_on_work_assignments();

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
    where p.id = new.submitted_by
      and p.account_status = 'active'::public.account_status
      and p.id is distinct from v_actor;
  elsif new.status = 'returned'::public.site_report_status then
    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select
      p.id, v_actor, 'Field Report Returned',
      left(v_code || ': "' || v_title || '" was returned for corrections.', 240),
      'field_report', 'warning', '/portal/field-reports/' || new.id::text, 'site_report', new.id::text
    from public.profiles p
    where p.id = new.submitted_by
      and p.account_status = 'active'::public.account_status
      and p.id is distinct from v_actor;
  end if;

  return new;
end;
$$;

revoke all on function public.notify_on_site_reports() from public, anon, authenticated;
drop trigger if exists trg_notify_site_reports on public.site_reports;
create trigger trg_notify_site_reports
  after insert or update of status on public.site_reports
  for each row
  execute function public.notify_on_site_reports();

create or replace function public.notify_on_expense_requests()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_title text := left(coalesce(nullif(btrim(new.title), ''), 'Expense request'), 120);
  v_amount text := '₦' || to_char(coalesce(new.approved_amount_ngn, new.amount_ngn, 0), 'FM999,999,999,999.00');
  v_alert_title text;
  v_alert_body text;
  v_severity text;
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return new;
  end if;
  if new.status = 'draft'::public.expense_request_status then
    return new;
  end if;

  if new.status = 'submitted'::public.expense_request_status then
    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select
      p.id, v_actor, 'New Expense Request',
      left('"' || v_title || '" (' || v_amount || ') is awaiting review.', 240),
      'expense', 'warning', '/portal/finance', 'expense_request', new.id::text
    from public.profiles p
    where p.account_status = 'active'::public.account_status
      and p.role_code = 'CEO'::public.app_role
      and p.id is distinct from v_actor;
    return new;
  end if;

  if new.status = 'approved'::public.expense_request_status then
    v_alert_title := 'Expense Request Approved';
    v_alert_body  := left('"' || v_title || '" (' || v_amount || ') was approved.', 240);
    v_severity    := 'success';
  elsif new.status = 'rejected'::public.expense_request_status then
    v_alert_title := 'Expense Request Rejected';
    v_alert_body  := left('"' || v_title || '" (' || v_amount || ') was rejected.', 240);
    v_severity    := 'warning';
  elsif new.status = 'returned'::public.expense_request_status then
    v_alert_title := 'Expense Request Returned';
    v_alert_body  := left('"' || v_title || '" (' || v_amount || ') was returned for updates.', 240);
    v_severity    := 'warning';
  elsif new.status = 'paid'::public.expense_request_status then
    v_alert_title := 'Expense Request Paid';
    v_alert_body  := left('"' || v_title || '" (' || v_amount || ') has been disbursed.', 240);
    v_severity    := 'success';
  else
    return new;
  end if;

  insert into public.notifications (
    recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
  )
  select
    p.id, v_actor, v_alert_title, v_alert_body, 'expense', v_severity,
    case
      when p.role_code = 'SITE_SUPERVISOR'::public.app_role then '/portal/expenses'
      else '/portal/finance'
    end,
    'expense_request', new.id::text
  from public.profiles p
  where p.id = new.requested_by
    and p.account_status = 'active'::public.account_status
    and p.id is distinct from v_actor;

  return new;
end;
$$;

revoke all on function public.notify_on_expense_requests() from public, anon, authenticated;
drop trigger if exists trg_notify_expense_requests on public.expense_requests;
create trigger trg_notify_expense_requests
  after insert or update of status on public.expense_requests
  for each row
  execute function public.notify_on_expense_requests();

create or replace function public.notify_on_financial_transactions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_title text := left(coalesce(nullif(btrim(new.title), ''), 'Transaction'), 120);
  v_amount text := '₦' || to_char(coalesce(new.amount_ngn, 0), 'FM999,999,999,999.00');
  v_alert_title text;
  v_alert_body text;
  v_severity text;
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return new;
  end if;

  if new.status = 'pending_approval'::public.transaction_status then
    insert into public.notifications (
      recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
    )
    select
      p.id, v_actor, 'Transaction Pending Approval',
      left('"' || v_title || '" (' || v_amount || ') is awaiting CEO approval.', 240),
      'finance', 'warning', '/portal/finance', 'financial_transaction', new.id::text
    from public.profiles p
    where p.account_status = 'active'::public.account_status
      and p.role_code = 'CEO'::public.app_role
      and p.id is distinct from v_actor;
    return new;
  end if;

  if tg_op = 'INSERT' then
    return new;
  end if;

  if new.status = 'approved'::public.transaction_status then
    v_alert_title := 'Transaction Approved';
    v_alert_body  := left('"' || v_title || '" (' || v_amount || ') was approved.', 240);
    v_severity    := 'success';
  elsif new.status = 'authorised'::public.transaction_status then
    v_alert_title := 'Transaction Authorised';
    v_alert_body  := left('"' || v_title || '" (' || v_amount || ') was authorised for payment.', 240);
    v_severity    := 'success';
  elsif new.status = 'paid'::public.transaction_status then
    v_alert_title := 'Transaction Marked Paid';
    v_alert_body  := left('"' || v_title || '" (' || v_amount || ') was marked paid.', 240);
    v_severity    := 'success';
  elsif new.status = 'voided'::public.transaction_status then
    v_alert_title := 'Transaction Voided';
    v_alert_body  := left('"' || v_title || '" (' || v_amount || ') was voided.', 240);
    v_severity    := 'warning';
  else
    return new;
  end if;

  insert into public.notifications (
    recipient_id, actor_id, title, body, category, severity, link_href, entity_type, entity_id
  )
  select
    p.id, v_actor, v_alert_title, v_alert_body, 'finance', v_severity,
    '/portal/finance', 'financial_transaction', new.id::text
  from public.profiles p
  where p.id = new.created_by
    and p.account_status = 'active'::public.account_status
    and p.role_code in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
    and p.id is distinct from v_actor;

  return new;
end;
$$;

revoke all on function public.notify_on_financial_transactions() from public, anon, authenticated;
drop trigger if exists trg_notify_financial_transactions on public.financial_transactions;
create trigger trg_notify_financial_transactions
  after insert or update of status on public.financial_transactions
  for each row
  execute function public.notify_on_financial_transactions();

commit;