drop policy if exists profiles_public_read on public.profiles;
create policy profiles_visible_read
on public.profiles
for select
to public
using (
  id = (select auth.uid())
  or coalesce((select us.profile_visibility from public.user_settings us where us.user_id = profiles.id), 'public') = 'public'
  or (
    coalesce((select us.profile_visibility from public.user_settings us where us.user_id = profiles.id), 'public') = 'followers'
    and exists (
      select 1
      from public.followers f
      where f.follower_id = (select auth.uid())
        and f.following_id = profiles.id
    )
  )
  or rb_is_admin(3)
);

grant select on public.profiles to anon, authenticated;
revoke all on function public.rb_profile_universe_snapshot(uuid) from public;
grant execute on function public.rb_profile_universe_snapshot(uuid) to anon, authenticated;