begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated, service_role;

-- Internal policy helpers live outside the exposed API schema.
create or replace function private.rb_is_admin(p_min_permission integer default 3)
returns boolean
language sql
stable
security definer
set search_path = public, auth, pg_temp
as $$
  select exists (
    select 1
    from public.admin_roles ar
    where ar.user_id = auth.uid()
      and coalesce(ar.is_active, false) = true
      and coalesce(ar.permission_level, 0) >= p_min_permission
  );
$$;

create or replace function private.rb_is_dm_thread_member(p_thread_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, auth, pg_temp
as $$
  select exists (
    select 1
    from public.dm_thread_members m
    where m.thread_id = p_thread_id
      and m.user_id = auth.uid()
      and coalesce(m.status, 'active') = 'active'
  );
$$;

revoke all on function private.rb_is_admin(integer) from public, anon, authenticated;
revoke all on function private.rb_is_dm_thread_member(uuid) from public, anon, authenticated;
grant execute on function private.rb_is_admin(integer) to service_role;
grant execute on function private.rb_is_dm_thread_member(uuid) to service_role;

-- Public wrappers remain usable inside policies but no longer run as SECURITY DEFINER.
create or replace function public.rb_is_admin(p_min_permission integer default 3)
returns boolean
language sql
stable
security invoker
set search_path = public, private, auth, pg_temp
as $$ select private.rb_is_admin(p_min_permission); $$;

create or replace function public.rb_is_dm_thread_member(p_thread_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = public, private, auth, pg_temp
as $$ select private.rb_is_dm_thread_member(p_thread_id); $$;

grant execute on function private.rb_is_admin(integer) to authenticated;
grant execute on function private.rb_is_dm_thread_member(uuid) to authenticated;
revoke execute on function public.rb_is_admin(integer) from anon, public;
revoke execute on function public.rb_is_dm_thread_member(uuid) from anon, public;
grant execute on function public.rb_is_admin(integer) to authenticated, service_role;
grant execute on function public.rb_is_dm_thread_member(uuid) to authenticated, service_role;

-- Per-user RPCs do not need privilege escalation; RLS remains authoritative.
alter function public.rb_join_game_room(text) security invoker;
alter function public.save_meta_avatar(text,text,text,text,text,text,text,integer,integer,jsonb) security invoker;
revoke execute on function public.rb_join_game_room(text) from anon, public;
revoke execute on function public.save_meta_avatar(text,text,text,text,text,text,text,integer,integer,jsonb) from anon, public;
grant execute on function public.rb_join_game_room(text) to authenticated, service_role;
grant execute on function public.save_meta_avatar(text,text,text,text,text,text,text,integer,integer,jsonb) to authenticated, service_role;

-- Game-move privilege is isolated in a non-exposed core function.
create or replace function private.rb_record_game_move_core(
  p_room_id uuid,
  p_from_square text,
  p_to_square text,
  p_piece text,
  p_captured_piece text,
  p_board_state jsonb,
  p_next_turn text,
  p_move_data jsonb default '{}'::jsonb
)
returns public.game_moves
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_room public.game_rooms;
  v_profile public.profiles;
  v_move public.game_moves;
  v_number integer;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_from_square is null or p_to_square is null or p_piece is null or p_next_turn is null then
    raise exception 'Invalid move payload';
  end if;

  select * into v_room
  from public.game_rooms
  where id = p_room_id and status = 'active'
  for update;

  if v_room.id is null then raise exception 'Active room not found'; end if;

  if not exists (
    select 1 from public.game_room_members m
    where m.room_id = p_room_id
      and m.user_id = v_user
      and m.status = 'active'
  ) and v_room.host_user_id is distinct from v_user then
    raise exception 'Not a room member';
  end if;

  select coalesce(max(move_number), 0) + 1
    into v_number
  from public.game_moves
  where room_id = p_room_id;

  select * into v_profile from public.profiles where id = v_user;

  insert into public.game_moves(
    room_id, game_key, user_id, username, display_name,
    move_number, move_data, from_square, to_square, piece,
    captured_piece, turn, metadata
  ) values (
    p_room_id, v_room.game_key, v_user, v_profile.username, v_profile.display_name,
    v_number, coalesce(p_move_data, '{}'::jsonb), lower(trim(p_from_square)),
    lower(trim(p_to_square)), p_piece, nullif(p_captured_piece, '.'),
    p_next_turn, jsonb_build_object('source','rb_record_game_move')
  ) returning * into v_move;

  update public.game_rooms
     set board_state = coalesce(p_board_state, '{}'::jsonb),
         current_turn = p_next_turn,
         updated_at = now()
   where id = p_room_id;

  return v_move;
end;
$$;

revoke all on function private.rb_record_game_move_core(uuid,text,text,text,text,jsonb,text,jsonb) from public, anon, authenticated;
grant execute on function private.rb_record_game_move_core(uuid,text,text,text,text,jsonb,text,jsonb) to authenticated, service_role;

create or replace function public.rb_record_game_move(
  p_room_id uuid,
  p_from_square text,
  p_to_square text,
  p_piece text,
  p_captured_piece text,
  p_board_state jsonb,
  p_next_turn text,
  p_move_data jsonb default '{}'::jsonb
)
returns public.game_moves
language sql
security invoker
set search_path = public, private, auth, pg_temp
as $$
  select private.rb_record_game_move_core(
    p_room_id, p_from_square, p_to_square, p_piece,
    p_captured_piece, p_board_state, p_next_turn, p_move_data
  );
$$;

revoke execute on function public.rb_record_game_move(uuid,text,text,text,text,jsonb,text,jsonb) from anon, public;
grant execute on function public.rb_record_game_move(uuid,text,text,text,text,jsonb,text,jsonb) to authenticated, service_role;

-- Direct XP awards remain server-only.
revoke execute on function public.rb_award_xp(text,text,text,uuid,integer) from public, anon, authenticated;
grant execute on function public.rb_award_xp(text,text,text,uuid,integer) to service_role;

-- Trigger functions are never direct client APIs.
revoke execute on function public.handle_updated_at() from public, anon, authenticated;
revoke execute on function public.touch_creator_hub_updated_at() from public, anon, authenticated;
revoke execute on function public.rb_queue_bound_xp_event() from public, anon, authenticated;
revoke execute on function public.rb_apply_personality_to_dm_thread() from public, anon, authenticated;
revoke execute on function public.rb_apply_personality_to_live_stream() from public, anon, authenticated;
revoke execute on function public.rb_apply_personality_to_profile() from public, anon, authenticated;
revoke execute on function public.rb_notify_store_order() from public, anon, authenticated;
revoke execute on function public.rb_sync_meta_avatar_to_profile() from public, anon, authenticated;
revoke execute on function public.notify_profile_follow() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- New public-schema objects are opt-in instead of auto-exposed.
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated;
alter default privileges for role postgres in schema public
  revoke select, insert, update, delete on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke usage, select on sequences from anon, authenticated;

notify pgrst, 'reload schema';
commit;