alter policy user_levels_public_read on public.user_levels to authenticated using (user_id = (select auth.uid()));
alter policy live_tips_public_read on public.live_tips to authenticated using (from_user_id = (select auth.uid()) or to_user_id = (select auth.uid()));
alter policy live_stream_bans_host_read on public.live_stream_bans to authenticated using (
  banned_user_id = (select auth.uid())
  or banned_by = (select auth.uid())
  or exists (
    select 1 from public.live_streams s
    where s.id = live_stream_bans.stream_id
      and s.creator_id = (select auth.uid())
  )
  or public.rb_is_admin(3)
);