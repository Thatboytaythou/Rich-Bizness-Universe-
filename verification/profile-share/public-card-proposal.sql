-- Reviewed proposal. Not placed on the automatic migration path.
begin;
create schema rb_shared_profile_private;
revoke all on schema rb_shared_profile_private from public, anon, authenticated, service_role;
grant usage on schema rb_shared_profile_private to anon, authenticated;

-- The owner of this private function can read the visibility row even when
-- settings RLS would hide it from a visitor. Only explicitly public, active
-- identities may leave this boundary, in the three card fields below.
create function rb_shared_profile_private.card(p_profile_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'display_name', p.display_name,
    'username', p.username,
    'avatar_url', p.avatar_url
  )
  from public.profiles as p
  where p.id = p_profile_id
    and p.account_status = 'active'
    and nullif(trim(p.username), '') is not null
    and exists (
      select 1 from public.user_settings as s
      where s.user_id = p.id and s.profile_visibility = 'public'
    )
    and not exists (
      select 1 from public.user_settings as s
      where s.user_id = p.id and s.profile_visibility is distinct from 'public'
    )
$$;
revoke all on function rb_shared_profile_private.card(uuid) from public, anon, authenticated, service_role;
grant execute on function rb_shared_profile_private.card(uuid) to anon, authenticated;

create function public.rb_shared_profile_card(p_profile_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select rb_shared_profile_private.card(p_profile_id)
$$;
revoke all on function public.rb_shared_profile_card(uuid) from public, anon, authenticated, service_role;
grant execute on function public.rb_shared_profile_card(uuid) to anon, authenticated;
commit;
