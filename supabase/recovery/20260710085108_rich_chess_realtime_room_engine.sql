create index if not exists game_rooms_game_key_status_idx on public.game_rooms (game_key, status, updated_at desc);
create index if not exists game_moves_room_move_idx on public.game_moves (room_id, move_number, created_at);
create index if not exists game_scores_slug_score_idx on public.game_scores (game_slug, score desc, created_at desc);
create unique index if not exists game_room_members_room_user_uidx on public.game_room_members (room_id, user_id) where user_id is not null;

create or replace function public.rb_join_game_room(p_room_code text)
returns public.game_rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_room public.game_rooms;
  v_profile public.profiles;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select * into v_room from public.game_rooms
   where upper(room_code)=upper(trim(p_room_code)) and status='active'
   limit 1;
  if v_room.id is null then raise exception 'Room not found or closed'; end if;
  select * into v_profile from public.profiles where id=v_user;
  insert into public.game_room_members(room_id,user_id,username,display_name,role,status,metadata)
  values(v_room.id,v_user,v_profile.username,v_profile.display_name,'player','active',jsonb_build_object('source','rb_join_game_room'))
  on conflict (room_id,user_id) where user_id is not null
  do update set status='active', updated_at=now();
  return v_room;
end;
$$;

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
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_room public.game_rooms;
  v_profile public.profiles;
  v_move public.game_moves;
  v_number integer;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select * into v_room from public.game_rooms where id=p_room_id and status='active' for update;
  if v_room.id is null then raise exception 'Active room not found'; end if;
  if not exists (
    select 1 from public.game_room_members m
    where m.room_id=p_room_id and m.user_id=v_user and m.status='active'
  ) and v_room.host_user_id is distinct from v_user then
    raise exception 'Not a room member';
  end if;
  select coalesce(max(move_number),0)+1 into v_number from public.game_moves where room_id=p_room_id;
  select * into v_profile from public.profiles where id=v_user;
  insert into public.game_moves(room_id,game_key,user_id,username,display_name,move_number,move_data,from_square,to_square,piece,captured_piece,turn,metadata)
  values(p_room_id,v_room.game_key,v_user,v_profile.username,v_profile.display_name,v_number,coalesce(p_move_data,'{}'::jsonb),lower(p_from_square),lower(p_to_square),p_piece,nullif(p_captured_piece,'.'),p_next_turn,jsonb_build_object('source','rb_record_game_move'))
  returning * into v_move;
  update public.game_rooms
     set board_state=coalesce(p_board_state,'{}'::jsonb), current_turn=p_next_turn, updated_at=now()
   where id=p_room_id;
  return v_move;
end;
$$;

revoke all on function public.rb_join_game_room(text) from public;
revoke all on function public.rb_record_game_move(uuid,text,text,text,text,jsonb,text,jsonb) from public;
grant execute on function public.rb_join_game_room(text) to authenticated;
grant execute on function public.rb_record_game_move(uuid,text,text,text,text,jsonb,text,jsonb) to authenticated;

alter table public.game_rooms replica identity full;
alter table public.game_moves replica identity full;
alter table public.game_room_members replica identity full;