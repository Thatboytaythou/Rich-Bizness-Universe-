-- Verified Runner room RPC recovery, source d36f83c95b8ae1ac502e3546759aacab196313cb. No room or reward data writes.
DO $guard$ BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid='public.rb_game_room_action(text,text,jsonb)'::regprocedure) IS DISTINCT FROM 'dddbfc5dfecc87ca4e63bb15878659a0' THEN RAISE EXCEPTION 'Unexpected live room function'; END IF;
 IF EXISTS(SELECT 1 FROM supabase_migrations.schema_migrations WHERE version>'20261202000100' AND array_to_string(statements,E'\n') ~* 'rb_game_room_action') THEN RAISE EXCEPTION 'Newer migration references room RPC'; END IF;
END $guard$;
-- Extend the existing room RPC. Installing this definition does not rewrite any room.
CREATE OR REPLACE FUNCTION public.rb_game_room_action(p_action text, p_game_slug text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'auth', 'storage', 'pg_temp'
AS $function$
declare u uuid:=auth.uid(); g public.games%rowtype; p public.profiles%rowtype; r public.game_rooms%rowtype; code text; count_members int; room_state jsonb; scores jsonb; points integer;
begin
 if u is null then raise exception 'Authentication required'; end if;
 select * into g from public.games where slug=p_game_slug and is_active=true and is_playable=true; if not found then raise exception 'Game unavailable'; end if;
 select * into p from public.profiles where id=u;
 if p_action='create' then
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('rb-room-create:'||u::text||':'||g.id::text,0));
   select * into r from public.game_rooms where host_user_id=u and (game_id=g.id or (g.slug='money-road-runner' and game_id is null and game_key=g.slug)) and status in ('open','waiting','active') order by created_at desc limit 1 for update;
   if found then
     insert into public.game_room_members(room_id,user_id,username,display_name,role,status,metadata) values(r.id,u,p.username,p.display_name,'host','active',jsonb_build_object('contract','rb-game-room-v2')) on conflict(room_id,user_id) do update set status='active',role='host',updated_at=now();
     return jsonb_build_object('ok',true,'room',to_jsonb(r),'reused',true); end if;
   code:=upper(coalesce(nullif(p_payload->>'room_code',''),'RB'||substr(replace(gen_random_uuid()::text,'-',''),1,6)));
   insert into public.game_rooms(room_code,game_id,game_key,host_user_id,status,max_players,room_type,board_state,game_state,metadata)
   values(code,g.id,g.slug,u,'waiting',greatest(2,least(coalesce((p_payload->>'max_players')::int,8),64)),coalesce(p_payload->>'room_type','realtime'),p_payload->'board_state',case when g.slug='money-road-runner' then jsonb_build_object('scores',jsonb_build_object(u::text,0)) else coalesce(p_payload->'game_state','{}'::jsonb) end,coalesce(p_payload->'metadata','{}'::jsonb)) returning * into r;
   insert into public.game_room_members(room_id,user_id,username,display_name,role,status,metadata) values(r.id,u,p.username,p.display_name,'host','active',jsonb_build_object('contract','rb-game-room-v2')) on conflict(room_id,user_id) do update set status='active',role='host',updated_at=now();
   return jsonb_build_object('ok',true,'room',to_jsonb(r),'reused',false);
 elsif p_action='join' then
   select * into r from public.game_rooms where room_code=upper(p_payload->>'room_code') and (game_id=g.id or (g.slug='money-road-runner' and game_id is null and game_key=g.slug)) and status in ('open','waiting','active') for update; if not found then raise exception 'Room unavailable'; end if;
   select count(*) into count_members from public.game_room_members where room_id=r.id and user_id<>u and status in ('active','ready'); if g.slug='money-road-runner' and r.host_user_id is not null and r.host_user_id<>u
      and not exists(select 1 from public.game_room_members where room_id=r.id and user_id=r.host_user_id and status in ('active','ready')) then
     count_members:=count_members+1;
   end if;
   if count_members>=r.max_players then raise exception 'Room full'; end if;
   insert into public.game_room_members(room_id,user_id,username,display_name,role,status,metadata) values(r.id,u,p.username,p.display_name,case when r.host_user_id=u then 'host' when p_payload->>'role'='spectator' then 'spectator' else 'player' end,'active',coalesce(p_payload->'metadata','{}'::jsonb)) on conflict(room_id,user_id) do update set status='active',updated_at=now();
   update public.game_rooms set status=case when status='waiting' then 'active' else status end,last_activity_at=now(),updated_at=now() where id=r.id returning * into r;
   return jsonb_build_object('ok',true,'room',to_jsonb(r));
 elsif g.slug='money-road-runner' and p_action in ('snapshot','score') then
   -- Serialize writers on the existing room row. A waiting writer sees the committed score map.
   select * into r from public.game_rooms
    where id=(p_payload->>'room_id')::uuid and game_key=g.slug and (game_id=g.id or game_id is null)
      and status in ('open','waiting','active') for update;
   if not found then raise exception 'Room unavailable'; end if;
   perform 1 from public.game_room_members
    where room_id=r.id and user_id=u and status in ('active','ready')
      and (p_action='snapshot' or role in ('host','player')) for share;
   if not found then raise exception 'Active room membership required'; end if;
   if p_action='snapshot' then return jsonb_build_object('ok',true,'room',to_jsonb(r)); end if;

   if (p_payload - array['room_id','score']) <> '{}'::jsonb
      or jsonb_typeof(p_payload->'score') is distinct from 'number'
      or (p_payload->>'score') !~ '^[0-9]{1,10}$' then raise exception 'Invalid race score'; end if;
   if (p_payload->>'score')::bigint>2147483647 then raise exception 'Invalid race score'; end if;
   points:=(p_payload->>'score')::integer;
   room_state:=coalesce(nullif(r.game_state,'null'::jsonb),'{}'::jsonb);
   scores:=coalesce(nullif(room_state->'scores','null'::jsonb),'{}'::jsonb);
   if jsonb_typeof(room_state)<>'object' or jsonb_typeof(scores)<>'object' then
     raise exception 'Invalid existing race state';
   end if;
   if scores->u::text is distinct from to_jsonb(points) then
     update public.game_rooms
       set game_state=jsonb_set(room_state,'{scores}',scores || jsonb_build_object(u::text,points)),
           last_activity_at=now(),updated_at=now()
       where id=r.id returning * into r;
   end if;
   return jsonb_build_object('ok',true,'room',to_jsonb(r));
 elsif p_action='leave' then
   select * into r from public.game_rooms where id=(p_payload->>'room_id')::uuid and (game_id=g.id or (g.slug='money-road-runner' and game_id is null and game_key=g.slug)) for update;
   if not found then raise exception 'Room unavailable'; end if;
   if r.host_user_id is distinct from u and not exists(select 1 from public.game_room_members m where m.room_id=r.id and m.user_id=u) then raise exception 'Room membership required'; end if;
   update public.game_room_members set status='left',updated_at=now() where room_id=(p_payload->>'room_id')::uuid and user_id=u;
   update public.game_rooms set status=case when host_user_id=u then 'closed' else status end,ended_at=case when host_user_id=u then now() else ended_at end,last_activity_at=now(),updated_at=now() where id=(p_payload->>'room_id')::uuid returning * into r;
   return jsonb_build_object('ok',true,'room',to_jsonb(r));
 else raise exception 'Unsupported room action'; end if;
end $function$;
revoke execute on function public.rb_game_room_action(text,text,jsonb) from public,anon;
grant execute on function public.rb_game_room_action(text,text,jsonb) to authenticated,service_role;

DO $verify$ BEGIN
 IF has_function_privilege('anon','public.rb_game_room_action(text,text,jsonb)','EXECUTE') OR NOT has_function_privilege('authenticated','public.rb_game_room_action(text,text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Room RPC grant mismatch'; END IF;
END $verify$;