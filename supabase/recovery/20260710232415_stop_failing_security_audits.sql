begin;

-- Replace permissive write policies with ownership/member checks.
drop policy if exists "Anyone can insert game moves" on public.game_moves;
create policy game_moves_member_insert on public.game_moves
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.game_room_members m
    where m.room_id = game_moves.room_id
      and m.user_id = (select auth.uid())
      and coalesce(m.status,'active') = 'active'
  )
);

drop policy if exists "Anyone can insert game room members" on public.game_room_members;
drop policy if exists "Authenticated users can update game room members" on public.game_room_members;
create policy game_room_members_owner_insert on public.game_room_members
for insert to authenticated
with check (user_id = (select auth.uid()));
create policy game_room_members_owner_update on public.game_room_members
for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

drop policy if exists "Authenticated users can create game rooms" on public.game_rooms;
drop policy if exists "Authenticated users can update game rooms" on public.game_rooms;
create policy game_rooms_host_insert on public.game_rooms
for insert to authenticated
with check (host_user_id = (select auth.uid()));
create policy game_rooms_host_update on public.game_rooms
for update to authenticated
using (host_user_id = (select auth.uid()))
with check (host_user_id = (select auth.uid()));

drop policy if exists games_auth_insert on public.games;
drop policy if exists games_auth_update on public.games;
create policy games_admin_insert on public.games
for insert to authenticated
with check (exists (
  select 1 from public.admin_roles a
  where a.user_id = (select auth.uid())
    and coalesce(a.is_active,true)
    and coalesce(a.permission_level,0) >= 80
));
create policy games_admin_update on public.games
for update to authenticated
using (exists (
  select 1 from public.admin_roles a
  where a.user_id = (select auth.uid())
    and coalesce(a.is_active,true)
    and coalesce(a.permission_level,0) >= 80
))
with check (exists (
  select 1 from public.admin_roles a
  where a.user_id = (select auth.uid())
    and coalesce(a.is_active,true)
    and coalesce(a.permission_level,0) >= 80
));

-- Keep anonymous analytics possible without using always-true checks.
drop policy if exists meta_visits_public_insert on public.meta_visits;
create policy meta_visits_safe_insert on public.meta_visits
for insert to public
with check (
  user_id = (select auth.uid())
  or ((select auth.uid()) is null and user_id is null and nullif(anonymous_id,'') is not null)
);

drop policy if exists music_play_events_public_insert on public.music_play_events;
create policy music_play_events_safe_insert on public.music_play_events
for insert to public
with check (
  user_id = (select auth.uid())
  or ((select auth.uid()) is null and user_id is null and nullif(session_id,'') is not null)
);

drop policy if exists platform_analytics_events_owner_insert on public.platform_analytics_events;
create policy platform_analytics_events_safe_insert on public.platform_analytics_events
for insert to public
with check (
  user_id = (select auth.uid())
  or ((select auth.uid()) is null and user_id is null and nullif(session_id,'') is not null)
);

drop policy if exists product_views_public_insert on public.product_views;
create policy product_views_safe_insert on public.product_views
for insert to public
with check (
  user_id = (select auth.uid())
  or ((select auth.uid()) is null and user_id is null and nullif(anonymous_id,'') is not null)
);

drop policy if exists radio_sessions_public_insert on public.radio_sessions;
create policy radio_sessions_safe_insert on public.radio_sessions
for insert to public
with check (
  user_id = (select auth.uid())
  or ((select auth.uid()) is null and user_id is null and nullif(anonymous_id,'') is not null)
);

-- Public buckets do not need broad object listing for public URLs to work.
drop policy if exists avatars_public_read on storage.objects;
drop policy if exists gallery_media_public_read on storage.objects;
drop policy if exists game_assets_public_read on storage.objects;
drop policy if exists game_clips_public_read on storage.objects;
drop policy if exists game_covers_public_read on storage.objects;
drop policy if exists general_uploads_public_read on storage.objects;
drop policy if exists live_recordings_public_read on storage.objects;
drop policy if exists live_thumbnails_public_read on storage.objects;
drop policy if exists meta_avatars_public_read on storage.objects;
drop policy if exists meta_worlds_public_read on storage.objects;
drop policy if exists music_audio_public_read on storage.objects;
drop policy if exists music_covers_public_read on storage.objects;
drop policy if exists podcast_audio_public_read on storage.objects;
drop policy if exists podcast_covers_public_read on storage.objects;
drop policy if exists profile_banners_public_read on storage.objects;
drop policy if exists radio_covers_public_read on storage.objects;
drop policy if exists sports_clips_public_read on storage.objects;
drop policy if exists sports_covers_public_read on storage.objects;
drop policy if exists sports_media_public_read on storage.objects;
drop policy if exists store_products_public_read on storage.objects;
drop policy if exists store_seller_media_public_read on storage.objects;

-- Trigger-only SECURITY DEFINER functions must not be callable over RPC.
revoke all on function public.handle_new_user() from anon, authenticated;
revoke all on function public.notify_profile_follow() from anon, authenticated;
revoke all on function public.rb_apply_personality_to_dm_thread() from anon, authenticated;
revoke all on function public.rb_apply_personality_to_live_stream() from anon, authenticated;
revoke all on function public.rb_apply_personality_to_profile() from anon, authenticated;
revoke all on function public.rb_notify_store_order() from anon, authenticated;
revoke all on function public.rb_sync_meta_avatar_to_profile() from anon, authenticated;

-- Authenticated-only RPCs: never expose them to anon.
revoke all on function public.rb_award_xp(text,text,text,uuid,integer) from anon;
revoke all on function public.rb_is_admin(integer) from anon;
revoke all on function public.rb_is_dm_thread_member(uuid) from anon;
revoke all on function public.rb_join_game_room(text) from anon;
revoke all on function public.rb_personality(text) from anon;
revoke all on function public.rb_record_game_move(uuid,text,text,text,text,jsonb,text,jsonb) from anon;
revoke all on function public.save_meta_avatar(text,text,text,text,text,text,text,integer,integer,jsonb) from anon;

commit;