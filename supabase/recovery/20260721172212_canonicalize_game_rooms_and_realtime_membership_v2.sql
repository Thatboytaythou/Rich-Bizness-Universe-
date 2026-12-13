alter table public.game_rooms add column if not exists game_id uuid references public.games(id) on delete cascade;
alter table public.game_rooms add column if not exists max_players integer not null default 8;
alter table public.game_rooms add column if not exists room_type text not null default 'realtime';
alter table public.game_rooms add column if not exists last_activity_at timestamptz not null default now();

update public.game_rooms r set game_key='rich-chess' where r.game_key='rich-chess-boss' and exists (select 1 from public.games g where g.slug='rich-chess');
update public.game_rooms r set game_id=g.id from public.games g where g.slug=r.game_key and r.game_id is null;
update public.game_rooms set status='closed',ended_at=coalesce(ended_at,now()),last_activity_at=coalesce(updated_at,created_at,now()),metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('closed_by','canonical_room_repair','previous_status',status) where status in ('open','waiting','active') and (host_user_id is null or updated_at < now()-interval '6 hours' or game_id is null);
update public.game_room_members m set status='left',updated_at=now(),metadata=coalesce(m.metadata,'{}'::jsonb)||jsonb_build_object('closed_by','canonical_room_repair') from public.game_rooms r where r.id=m.room_id and r.status='closed' and m.status in ('active','joined','ready');

create unique index if not exists game_rooms_one_open_host_game_uidx on public.game_rooms(host_user_id,game_id) where host_user_id is not null and status in ('open','waiting','active');
create index if not exists game_rooms_game_id_status_activity_idx on public.game_rooms(game_id,status,last_activity_at desc);

create or replace function public.rb_normalize_game_room_write() returns trigger language plpgsql security definer set search_path='public','auth' as $$
declare g public.games%rowtype;
begin
  if new.host_user_id is null then new.host_user_id:=auth.uid(); end if;
  if auth.uid() is not null and new.host_user_id<>auth.uid() then raise exception 'Room owner mismatch'; end if;
  select * into g from public.games where (id=new.game_id or slug=new.game_key) and is_active=true and is_playable=true order by case when id=new.game_id then 0 else 1 end limit 1;
  if not found then raise exception 'Unknown or unavailable game'; end if;
  new.game_id:=g.id; new.game_key:=g.slug;
  new.room_code:=upper(regexp_replace(coalesce(new.room_code,''),'[^A-Z0-9]','','g'));
  if length(new.room_code)<6 then raise exception 'Invalid room code'; end if;
  new.status:=case lower(coalesce(new.status,'waiting')) when 'open' then 'open' when 'waiting' then 'waiting' when 'active' then 'active' when 'completed' then 'completed' when 'closed' then 'closed' when 'cancelled' then 'cancelled' else 'waiting' end;
  new.max_players:=greatest(2,least(coalesce(new.max_players,8),64));
  new.room_type:=left(coalesce(nullif(new.room_type,''),'realtime'),40);
  new.game_state:=coalesce(new.game_state,'{}'::jsonb); new.metadata:=coalesce(new.metadata,'{}'::jsonb)||jsonb_build_object('contract','rb-game-room-v2','game_slug',g.slug);
  new.updated_at:=now(); new.last_activity_at:=now();
  if new.status in ('completed','closed','cancelled') then new.ended_at:=coalesce(new.ended_at,now()); end if;
  return new;
end $$;
drop trigger if exists trg_rb_normalize_game_room_write on public.game_rooms;
create trigger trg_rb_normalize_game_room_write before insert or update on public.game_rooms for each row execute function public.rb_normalize_game_room_write();

create or replace function public.rb_normalize_game_room_member_write() returns trigger language plpgsql security definer set search_path='public','auth' as $$
declare p public.profiles%rowtype; r public.game_rooms%rowtype;
begin
  if new.user_id is null then new.user_id:=auth.uid(); end if;
  if auth.uid() is not null and new.user_id<>auth.uid() then raise exception 'Room member owner mismatch'; end if;
  select * into r from public.game_rooms where id=new.room_id;
  if not found or r.status not in ('open','waiting','active') then raise exception 'Room unavailable'; end if;
  select * into p from public.profiles where id=new.user_id;
  new.username:=coalesce(nullif(new.username,''),p.username); new.display_name:=coalesce(nullif(new.display_name,''),p.display_name,p.username);
  new.role:=left(coalesce(nullif(new.role,''),'player'),40);
  new.status:=case lower(coalesce(new.status,'active')) when 'active' then 'active' when 'joined' then 'active' when 'ready' then 'ready' when 'left' then 'left' when 'removed' then 'removed' else 'active' end;
  new.metadata:=coalesce(new.metadata,'{}'::jsonb)||jsonb_build_object('contract','rb-game-room-v2'); new.updated_at:=now();
  update public.game_rooms set last_activity_at=now(),updated_at=now() where id=new.room_id;
  return new;
end $$;
drop trigger if exists trg_rb_normalize_game_room_member_write on public.game_room_members;
create trigger trg_rb_normalize_game_room_member_write before insert or update on public.game_room_members for each row execute function public.rb_normalize_game_room_member_write();

create or replace function public.rb_game_room_action(p_action text,p_game_slug text,p_payload jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path='public','auth' as $$
declare u uuid:=auth.uid(); g public.games%rowtype; p public.profiles%rowtype; r public.game_rooms%rowtype; code text; count_members int;
begin
 if u is null then raise exception 'Authentication required'; end if;
 select * into g from public.games where slug=p_game_slug and is_active=true and is_playable=true; if not found then raise exception 'Game unavailable'; end if;
 select * into p from public.profiles where id=u;
 if p_action='create' then
   select * into r from public.game_rooms where host_user_id=u and game_id=g.id and status in ('open','waiting','active') order by created_at desc limit 1;
   if found then return jsonb_build_object('ok',true,'room',to_jsonb(r),'reused',true); end if;
   code:=upper(coalesce(nullif(p_payload->>'room_code',''),'RB'||substr(replace(gen_random_uuid()::text,'-',''),1,6)));
   insert into public.game_rooms(room_code,game_id,game_key,host_user_id,status,max_players,room_type,board_state,game_state,metadata)
   values(code,g.id,g.slug,u,'waiting',greatest(2,least(coalesce((p_payload->>'max_players')::int,8),64)),coalesce(p_payload->>'room_type','realtime'),p_payload->'board_state',coalesce(p_payload->'game_state','{}'::jsonb),coalesce(p_payload->'metadata','{}'::jsonb)) returning * into r;
   insert into public.game_room_members(room_id,user_id,username,display_name,role,status,metadata) values(r.id,u,p.username,p.display_name,'host','active',jsonb_build_object('contract','rb-game-room-v2')) on conflict(room_id,user_id) do update set status='active',role='host',updated_at=now();
   return jsonb_build_object('ok',true,'room',to_jsonb(r),'reused',false);
 elsif p_action='join' then
   select * into r from public.game_rooms where room_code=upper(p_payload->>'room_code') and game_id=g.id and status in ('open','waiting','active') for update; if not found then raise exception 'Room unavailable'; end if;
   select count(*) into count_members from public.game_room_members where room_id=r.id and status in ('active','ready'); if count_members>=r.max_players then raise exception 'Room full'; end if;
   insert into public.game_room_members(room_id,user_id,username,display_name,role,status,metadata) values(r.id,u,p.username,p.display_name,coalesce(p_payload->>'role','player'),'active',coalesce(p_payload->'metadata','{}'::jsonb)) on conflict(room_id,user_id) do update set status='active',updated_at=now();
   update public.game_rooms set status=case when status='waiting' then 'active' else status end,last_activity_at=now(),updated_at=now() where id=r.id returning * into r;
   return jsonb_build_object('ok',true,'room',to_jsonb(r));
 elsif p_action='leave' then
   update public.game_room_members set status='left',updated_at=now() where room_id=(p_payload->>'room_id')::uuid and user_id=u;
   update public.game_rooms set status=case when host_user_id=u then 'closed' else status end,ended_at=case when host_user_id=u then now() else ended_at end,last_activity_at=now(),updated_at=now() where id=(p_payload->>'room_id')::uuid returning * into r;
   return jsonb_build_object('ok',true,'room',to_jsonb(r));
 else raise exception 'Unsupported room action'; end if;
end $$;

drop policy if exists "Anyone can read game rooms" on public.game_rooms;
create policy game_rooms_valid_public_read on public.game_rooms for select to public using (game_id is not null and status in ('open','waiting','active','completed','closed'));
drop policy if exists "Anyone can read game room members" on public.game_room_members;
create policy game_room_members_valid_public_read on public.game_room_members for select to public using (exists(select 1 from public.game_rooms r where r.id=room_id and r.game_id is not null));