create index if not exists feed_post_likes_user_id_idx on public.feed_post_likes(user_id);
create index if not exists feed_post_views_user_id_idx on public.feed_post_views(user_id);
create index if not exists music_tracks_artist_user_id_idx on public.music_tracks(artist_user_id);
create index if not exists podcast_episodes_creator_id_idx on public.podcast_episodes(creator_id);
create index if not exists platform_announcements_created_by_idx on public.platform_announcements(created_by);
create index if not exists playlist_tracks_track_id_idx on public.playlist_tracks(track_id);

-- Proven equivalent duplicate policies: preserve the stricter complete owner policies.
drop policy if exists live_streams_auth_insert on public.live_streams;
drop policy if exists live_streams_owner_update on public.live_streams;
drop policy if exists live_stream_members_select_authenticated on public.live_stream_members;

-- Combine self/admin reads into one policy and use init-plan-safe auth evaluation.
drop policy if exists admin_roles_admin_read on public.admin_roles;
drop policy if exists admin_roles_self_read on public.admin_roles;
create policy admin_roles_authenticated_read on public.admin_roles
for select to authenticated
using ((select auth.uid()) = user_id or public.rb_is_admin(3));

comment on policy admin_roles_authenticated_read on public.admin_roles is 'Single admin role read policy for self access or permission level 3+ administrators.';