-- Fix recursive RLS policies without disabling RLS.
-- Adds SECURITY DEFINER helper checks and rewires admin + DM policies to use them.

create or replace function public.rb_is_admin(p_min_permission integer default 3)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1
    from public.admin_roles ar
    where ar.user_id = auth.uid()
      and coalesce(ar.is_active, false) = true
      and coalesce(ar.permission_level, 0) >= p_min_permission
  );
$$;

create or replace function public.rb_is_dm_thread_member(p_thread_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1
    from public.dm_thread_members m
    where m.thread_id = p_thread_id
      and m.user_id = auth.uid()
      and coalesce(m.status, 'active') = 'active'
  );
$$;

grant execute on function public.rb_is_admin(integer) to authenticated;
grant execute on function public.rb_is_dm_thread_member(uuid) to authenticated;

-- Admin policies: avoid admin_roles querying admin_roles directly inside its own RLS.
drop policy if exists admin_roles_admin_read on public.admin_roles;
drop policy if exists admin_audit_logs_admin_read on public.admin_audit_logs;

create policy admin_roles_admin_read
on public.admin_roles
for select
to authenticated
using (public.rb_is_admin(3));

create policy admin_audit_logs_admin_read
on public.admin_audit_logs
for select
to authenticated
using (public.rb_is_admin(3));

-- DM policies: avoid dm_thread_members querying itself through RLS.
drop policy if exists dm_thread_members_member_read on public.dm_thread_members;
drop policy if exists dm_threads_member_read on public.dm_threads;

create policy dm_thread_members_member_read
on public.dm_thread_members
for select
to authenticated
using (public.rb_is_dm_thread_member(thread_id));

create policy dm_threads_member_read
on public.dm_threads
for select
to authenticated
using (
  created_by = auth.uid()
  or public.rb_is_dm_thread_member(id)
);
