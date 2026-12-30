-- Phase 09 RLS recursion fix: avoid self-referencing project_members in SELECT policy

create or replace function public.is_project_member(
  p_project_id uuid,
  p_user_id uuid default auth.uid()
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.project_members
    where project_id = p_project_id
      and profile_id = p_user_id
  );
$$;

revoke all on function public.is_project_member(uuid, uuid) from public;
grant execute on function public.is_project_member(uuid, uuid) to authenticated;

drop policy if exists projects_select on public.projects;
create policy projects_select
  on public.projects for select to authenticated
  using (
    public.current_user_role() in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
    or manager_id = auth.uid()
    or public.is_project_member(id, auth.uid())
  );

drop policy if exists project_members_select on public.project_members;
create policy project_members_select
  on public.project_members for select to authenticated
  using (
    public.current_user_role() in ('CEO'::public.app_role, 'ADMIN'::public.app_role)
    or profile_id = auth.uid()
    or public.is_project_member(project_id, auth.uid())
  );