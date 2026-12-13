begin;

-- Trigger helpers must never be callable through PostgREST.
revoke all on function public.rb_normalize_game_progress_write() from public, anon, authenticated;
revoke all on function public.rb_normalize_game_room_member_write() from public, anon, authenticated;
revoke all on function public.rb_normalize_game_room_write() from public, anon, authenticated;
revoke all on function public.rb_normalize_game_score_write() from public, anon, authenticated;
revoke all on function public.rb_normalize_game_session_write() from public, anon, authenticated;

-- Gaming mutation APIs require a signed-in user.
revoke all on function public.rb_game_action(text,text,jsonb) from public, anon;
revoke all on function public.rb_game_room_action(text,text,jsonb) from public, anon;
revoke all on function public.rb_game_save_action(text,text,jsonb) from public, anon;
grant execute on function public.rb_game_action(text,text,jsonb) to authenticated;
grant execute on function public.rb_game_room_action(text,text,jsonb) to authenticated;
grant execute on function public.rb_game_save_action(text,text,jsonb) to authenticated;

-- Catalog snapshot remains readable for signed-out visitors and signed-in players.
revoke all on function public.rb_gaming_snapshot() from public;
grant execute on function public.rb_gaming_snapshot() to anon, authenticated;

commit;