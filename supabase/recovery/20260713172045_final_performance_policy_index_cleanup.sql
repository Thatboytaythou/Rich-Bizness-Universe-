begin;

-- Cover all newly introduced foreign keys.
create index if not exists avatar_motion_state_room_id_idx on public.avatar_motion_state(room_id);
create index if not exists meta_avatars_active_loadout_id_idx on public.meta_avatars(active_loadout_id);
create index if not exists meta_avatars_avatar_model_id_idx on public.meta_avatars(avatar_model_id);
create index if not exists meta_avatars_controller_profile_id_idx on public.meta_avatars(controller_profile_id);
create index if not exists profiles_preferred_avatar_loadout_id_idx on public.profiles(preferred_avatar_loadout_id);
create index if not exists user_avatar_loadouts_controller_profile_id_idx on public.user_avatar_loadouts(controller_profile_id);
create index if not exists user_avatar_loadouts_model_id_idx on public.user_avatar_loadouts(model_id);
create index if not exists xp_event_queue_event_key_idx on public.xp_event_queue(event_key);
create index if not exists xp_rule_bindings_event_key_idx on public.xp_rule_bindings(event_key);

-- Replace ALL policies with operation-specific owner policies.
drop policy if exists "avatar loadouts owner read" on public.user_avatar_loadouts;
drop policy if exists "avatar loadouts owner write" on public.user_avatar_loadouts;
create policy "avatar loadouts owner select"
on public.user_avatar_loadouts for select to authenticated
using ((select auth.uid()) = user_id);
create policy "avatar loadouts owner insert"
on public.user_avatar_loadouts for insert to authenticated
with check ((select auth.uid()) = user_id);
create policy "avatar loadouts owner update"
on public.user_avatar_loadouts for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
create policy "avatar loadouts owner delete"
on public.user_avatar_loadouts for delete to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "avatar motion owner read" on public.avatar_motion_state;
drop policy if exists "avatar motion owner write" on public.avatar_motion_state;
create policy "avatar motion owner select"
on public.avatar_motion_state for select to authenticated
using ((select auth.uid()) = user_id);
create policy "avatar motion owner insert"
on public.avatar_motion_state for insert to authenticated
with check ((select auth.uid()) = user_id);
create policy "avatar motion owner update"
on public.avatar_motion_state for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
create policy "avatar motion owner delete"
on public.avatar_motion_state for delete to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "game progress owner read" on public.game_player_progress;
drop policy if exists "game progress owner write" on public.game_player_progress;
create policy "game progress owner select"
on public.game_player_progress for select to authenticated
using ((select auth.uid()) = user_id);
create policy "game progress owner insert"
on public.game_player_progress for insert to authenticated
with check ((select auth.uid()) = user_id);
create policy "game progress owner update"
on public.game_player_progress for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
create policy "game progress owner delete"
on public.game_player_progress for delete to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "xp queue owner read" on public.xp_event_queue;
create policy "xp queue owner select"
on public.xp_event_queue for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "xp section owner read" on public.xp_section_progress;
create policy "xp section owner select"
on public.xp_section_progress for select to authenticated
using ((select auth.uid()) = user_id);

-- Remove proven duplicate indexes while keeping constraint-backed unique indexes.
drop index if exists public.audio_listening_history_user_last_idx;
drop index if exists public.dm_message_reactions_message_user_emoji_unique;
drop index if exists public.dm_message_reads_message_user_unique;
drop index if exists public.dm_thread_members_thread_user_unique;
drop index if exists public.dm_typing_status_thread_user_unique;
drop index if exists public.game_room_members_room_user_unique;
drop index if exists public.music_likes_track_user_unique;
drop index if exists public.playlist_tracks_playlist_track_unique;
drop index if exists public.podcast_likes_episode_user_unique;
drop index if exists public.products_public_status_created_idx;
drop index if exists public.radio_likes_station_user_unique;
drop index if exists public.sports_comments_post_created_at_idx;
drop index if exists public.store_cart_items_user_product_unique;
drop index if exists public.xp_queue_status_idx;

notify pgrst, 'reload schema';
commit;