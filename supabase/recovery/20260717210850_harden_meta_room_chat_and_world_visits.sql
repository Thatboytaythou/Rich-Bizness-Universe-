create or replace function public.rb_send_meta_message(p_room_id uuid, p_body text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_user uuid := auth.uid();
  v_room public.meta_rooms%rowtype;
  v_profile public.profiles%rowtype;
  v_body text := left(nullif(trim(p_body), ''), 1000);
  v_message uuid;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if v_body is null then raise exception 'Message required'; end if;
  select * into v_room from public.meta_rooms where id=p_room_id and status='open';
  if v_room.id is null then raise exception 'Room unavailable'; end if;
  if not exists(select 1 from public.meta_room_members where room_id=p_room_id and user_id=v_user and status='active') then
    raise exception 'Join the room before sending messages';
  end if;
  select * into v_profile from public.profiles where id=v_user;
  insert into public.meta_chat_messages(room_id,world_id,user_id,username,display_name,body,message_type)
  values(p_room_id,v_room.world_id,v_user,v_profile.username,v_profile.display_name,v_body,'chat')
  returning id into v_message;
  return jsonb_build_object('sent',true,'message_id',v_message,'room_id',p_room_id);
end;
$function$;

create or replace function public.rb_enter_meta_world(p_world_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_user uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_visit uuid;
  v_recent uuid;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if not exists(select 1 from public.meta_worlds where id=p_world_id and status='active') then raise exception 'World unavailable'; end if;
  select * into v_profile from public.profiles where id=v_user;
  select id into v_recent from public.meta_visits
  where world_id=p_world_id and user_id=v_user and entered_at > now()-interval '30 minutes'
  order by entered_at desc limit 1;
  if v_recent is null then
    insert into public.meta_visits(world_id,user_id,username,display_name,entered_at,metadata)
    values(p_world_id,v_user,v_profile.username,v_profile.display_name,now(),jsonb_build_object('source','meta-hub-v2'))
    returning id into v_visit;
    update public.meta_worlds set visit_count=coalesce(visit_count,0)+1,updated_at=now() where id=p_world_id;
  else
    v_visit := v_recent;
  end if;
  update public.meta_avatars set current_world_id=p_world_id,is_active=true,updated_at=now() where user_id=v_user;
  return jsonb_build_object('visit_id',v_visit,'world_id',p_world_id,'entered',true,'counted',v_recent is null);
end;
$function$;

drop policy if exists meta_chat_messages_auth_insert on public.meta_chat_messages;
create policy meta_chat_messages_active_member_insert on public.meta_chat_messages
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.meta_room_members m
    where m.room_id=meta_chat_messages.room_id
      and m.user_id=(select auth.uid())
      and m.status='active'
  )
);

create index if not exists meta_visits_world_user_entered_idx on public.meta_visits(world_id,user_id,entered_at desc);
create index if not exists meta_room_members_user_status_idx on public.meta_room_members(user_id,status,room_id);
create index if not exists meta_chat_messages_room_created_idx on public.meta_chat_messages(room_id,created_at desc);