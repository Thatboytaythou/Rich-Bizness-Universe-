begin;

-- New functions must never become anonymously executable by PostgreSQL's PUBLIC default.
alter default privileges in schema public revoke execute on functions from public;

-- Remove PUBLIC execution from app-only SECURITY DEFINER snapshots/actions.
revoke execute on function public.rb_feed_action(text,jsonb) from public, anon;
revoke execute on function public.rb_feed_snapshot(text,integer,uuid) from public, anon;
revoke execute on function public.rb_gallery_snapshot(uuid,integer) from public, anon;
revoke execute on function public.rb_gaming_snapshot() from public, anon;
revoke execute on function public.rb_global_search(text,integer) from public, anon;
revoke execute on function public.rb_live_snapshot(uuid) from public, anon;
revoke execute on function public.rb_music_snapshot(uuid,integer) from public, anon;
revoke execute on function public.rb_podcast_snapshot(uuid,integer) from public, anon;
revoke execute on function public.rb_radio_snapshot(uuid,integer) from public, anon;
revoke execute on function public.rb_search_snapshot(text,text,integer) from public, anon;
revoke execute on function public.rb_sports_snapshot(integer) from public, anon;
revoke execute on function public.rb_watch_snapshot(text,uuid) from public, anon;

-- Preserve intended signed-in access explicitly.
grant execute on function public.rb_feed_action(text,jsonb) to authenticated;
grant execute on function public.rb_feed_snapshot(text,integer,uuid) to authenticated;
grant execute on function public.rb_gallery_snapshot(uuid,integer) to authenticated;
grant execute on function public.rb_gaming_snapshot() to authenticated;
grant execute on function public.rb_global_search(text,integer) to authenticated;
grant execute on function public.rb_live_snapshot(uuid) to authenticated;
grant execute on function public.rb_music_snapshot(uuid,integer) to authenticated;
grant execute on function public.rb_podcast_snapshot(uuid,integer) to authenticated;
grant execute on function public.rb_radio_snapshot(uuid,integer) to authenticated;
grant execute on function public.rb_search_snapshot(text,text,integer) to authenticated;
grant execute on function public.rb_sports_snapshot(integer) to authenticated;
grant execute on function public.rb_watch_snapshot(text,uuid) to authenticated;

-- Public profile viewing is intentionally supported.
revoke execute on function public.rb_profile_universe_snapshot(uuid) from public;
grant execute on function public.rb_profile_universe_snapshot(uuid) to anon, authenticated;

commit;