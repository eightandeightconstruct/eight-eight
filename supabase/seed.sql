-- Eight&Eight Bootstrap Guide (NO hardcoded passwords or fake company staff)
--
-- STEP 1: Create your real CEO, test Admin, and test Site Supervisor auth users in
--         Supabase Dashboard -> Authentication -> Users -> Add User (check "Auto Confirm User").
--
-- STEP 2: Run the SQL statements below in Supabase SQL Editor, replacing emails/names
--         with your actual Auth user emails. (auth.uid() is NULL in SQL Editor, so initial
--         CEO creation passes the privilege-escalation trigger.)
--
-- Example — promote your real CEO account:
/*
insert into public.profiles (id, email, full_name, job_title, role_code, account_status)
select id, email, 'Your Real Name', 'Chief Executive Officer', 'CEO', 'active'
from auth.users
where email = 'ceo@yourcompany.com'
on conflict (id) do update
set role_code = 'CEO', account_status = 'active';
*/
--
-- Example — create a department:
/*
insert into public.departments (name, description)
values
  ('Executive', 'Executive leadership and oversight'),
  ('Administration', 'Daily operations, coordination, and documentation'),
  ('Field Operations', 'Site supervision, inspections, and construction monitoring')
on conflict (name) do nothing;
*/
--
-- Example — promote your Admin (Manager + Secretary) test/real account:
/*
insert into public.profiles (id, email, full_name, job_title, role_code, account_status)
select id, email, 'Admin Full Name', 'Operations Manager & Secretary', 'ADMIN', 'active'
from auth.users
where email = 'admin@yourcompany.com'
on conflict (id) do update
set role_code = 'ADMIN', account_status = 'active';
*/
--
-- Example — promote your Site Supervisor test/real account:
/*
insert into public.profiles (id, email, full_name, job_title, role_code, account_status)
select id, email, 'Supervisor Full Name', 'Site Supervisor', 'SITE_SUPERVISOR', 'active'
from auth.users
where email = 'supervisor@yourcompany.com'
on conflict (id) do update
set role_code = 'SITE_SUPERVISOR', account_status = 'active';
*/