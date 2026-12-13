begin;

-- Internal helper: callable only from trusted database functions.
revoke all on function public.rb_dm_assert_member(uuid,uuid) from public, anon, authenticated;

-- Authenticated-only DM/private operations.
revoke all on function public.rb_dm_finalize_attachment(uuid,text,text,text,bigint,text) from public, anon;
revoke all on function public.rb_dm_mark_thread_read(uuid) from public, anon;
revoke all on function public.rb_dm_send_message(uuid,text,uuid) from public, anon;
revoke all on function public.rb_dm_set_typing(uuid,boolean) from public, anon;
revoke all on function public.rb_dm_start_call(uuid,text) from public, anon;
revoke all on function public.rb_dm_thread_snapshot(uuid,integer) from public, anon;
revoke all on function public.rb_dm_threads_snapshot(integer) from public, anon;
revoke all on function public.rb_dm_toggle_reaction(uuid,text) from public, anon;
grant execute on function public.rb_dm_finalize_attachment(uuid,text,text,text,bigint,text) to authenticated;
grant execute on function public.rb_dm_mark_thread_read(uuid) to authenticated;
grant execute on function public.rb_dm_send_message(uuid,text,uuid) to authenticated;
grant execute on function public.rb_dm_set_typing(uuid,boolean) to authenticated;
grant execute on function public.rb_dm_start_call(uuid,text) to authenticated;
grant execute on function public.rb_dm_thread_snapshot(uuid,integer) to authenticated;
grant execute on function public.rb_dm_threads_snapshot(integer) to authenticated;
grant execute on function public.rb_dm_toggle_reaction(uuid,text) to authenticated;

-- Section mutation RPCs require a signed-in identity. Read-only snapshots remain separately available.
revoke all on function public.rb_feed_action(text,jsonb) from public, anon;
revoke all on function public.rb_gallery_action(text,jsonb) from public, anon;
revoke all on function public.rb_live_action(text,uuid,jsonb) from public, anon;
revoke all on function public.rb_music_action(text,jsonb) from public, anon;
revoke all on function public.rb_podcast_action(text,jsonb) from public, anon;
revoke all on function public.rb_radio_action(text,jsonb) from public, anon;
revoke all on function public.rb_search_action(text,jsonb) from public, anon;
revoke all on function public.rb_watch_action(text,text,uuid,jsonb) from public, anon;
revoke all on function public.rb_send_meta_message(uuid,text) from public, anon;
grant execute on function public.rb_feed_action(text,jsonb) to authenticated;
grant execute on function public.rb_gallery_action(text,jsonb) to authenticated;
grant execute on function public.rb_live_action(text,uuid,jsonb) to authenticated;
grant execute on function public.rb_music_action(text,jsonb) to authenticated;
grant execute on function public.rb_podcast_action(text,jsonb) to authenticated;
grant execute on function public.rb_radio_action(text,jsonb) to authenticated;
grant execute on function public.rb_search_action(text,jsonb) to authenticated;
grant execute on function public.rb_watch_action(text,text,uuid,jsonb) to authenticated;
grant execute on function public.rb_send_meta_message(uuid,text) to authenticated;

-- User-private notification and upload snapshots.
revoke all on function public.rb_notifications_mark_read(uuid,boolean) from public, anon;
revoke all on function public.rb_notifications_mark_seen(uuid[]) from public, anon;
revoke all on function public.rb_notifications_snapshot(integer) from public, anon;
revoke all on function public.rb_upload_snapshot(integer) from public, anon;
grant execute on function public.rb_notifications_mark_read(uuid,boolean) to authenticated;
grant execute on function public.rb_notifications_mark_seen(uuid[]) to authenticated;
grant execute on function public.rb_notifications_snapshot(integer) to authenticated;
grant execute on function public.rb_upload_snapshot(integer) to authenticated;

commit;