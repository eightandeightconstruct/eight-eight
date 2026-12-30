-- Phase 09 fix: grant UPDATE on project_members so CEO/Admin upsert() works.
-- Strictly CEO and ADMIN can insert, update, or delete members; SITE_SUPERVISOR is read-only.

grant select, insert, update, delete on public.project_members to authenticated;

drop policy if exists project_members_insert on public.project_members;
create policy project_members_insert
  on public.project_members for insert to authenticated
  with check (
    public.current_user_role() in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
  );

drop policy if exists project_members_update on public.project_members;
create policy project_members_update
  on public.project_members for update to authenticated
  using (
    public.current_user_role() in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
  )
  with check (
    public.current_user_role() in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
  );

drop policy if exists project_members_delete on public.project_members;
create policy project_members_delete
  on public.project_members for delete to authenticated
  using (
    public.current_user_role() in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
  );

-- Backfill existing project leads into project_members so team counts match
insert into public.project_members (project_id, profile_id, member_role, added_by)
select p.id, p.manager_id, 'Project Lead', p.created_by
from public.projects p
where p.manager_id is not null
on conflict (project_id, profile_id) do nothing;