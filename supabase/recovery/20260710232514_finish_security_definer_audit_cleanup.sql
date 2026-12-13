begin;

-- Remove inherited PUBLIC execute grants from trigger-only functions.
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.notify_profile_follow() from public, anon, authenticated;
revoke all on function public.rb_apply_personality_to_dm_thread() from public, anon, authenticated;
revoke all on function public.rb_apply_personality_to_live_stream() from public, anon, authenticated;
revoke all on function public.rb_apply_personality_to_profile() from public, anon, authenticated;
revoke all on function public.rb_notify_store_order() from public, anon, authenticated;
revoke all on function public.rb_sync_meta_avatar_to_profile() from public, anon, authenticated;

-- RPC functions are authenticated-only; remove PUBLIC/anon inheritance explicitly.
revoke all on function public.rb_award_xp(text,text,text,uuid,integer) from public, anon;
grant execute on function public.rb_award_xp(text,text,text,uuid,integer) to authenticated;
revoke all on function public.rb_is_admin(integer) from public, anon;
grant execute on function public.rb_is_admin(integer) to authenticated;
revoke all on function public.rb_is_dm_thread_member(uuid) from public, anon;
grant execute on function public.rb_is_dm_thread_member(uuid) to authenticated;
revoke all on function public.rb_join_game_room(text) from public, anon;
grant execute on function public.rb_join_game_room(text) to authenticated;
revoke all on function public.rb_personality(text) from public, anon;
grant execute on function public.rb_personality(text) to authenticated;
revoke all on function public.rb_record_game_move(uuid,text,text,text,text,jsonb,text,jsonb) from public, anon;
grant execute on function public.rb_record_game_move(uuid,text,text,text,text,jsonb,text,jsonb) to authenticated;
revoke all on function public.save_meta_avatar(text,text,text,text,text,text,text,integer,integer,jsonb) from public, anon;
grant execute on function public.save_meta_avatar(text,text,text,text,text,text,text,integer,integer,jsonb) to authenticated;

commit;