-- Run only in the disposable PostgreSQL service. The peer uses its local socket.
\set ON_ERROR_STOP on
do $$begin
 if current_database()<>'rb_runner_fixture' then raise exception 'Expected rb_runner_fixture'; end if;
 if not exists(select from pg_roles where rolname='authenticated') then create role authenticated; end if;
 if not exists(select from pg_roles where rolname='anon') then create role anon; end if;
 if not exists(select from pg_roles where rolname='service_role') then create role service_role; end if;
end$$;
create extension dblink;
create schema auth;
create function auth.uid() returns uuid language sql stable as
 $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table profiles(id uuid primary key,username text,display_name text);
create table games(id uuid primary key default gen_random_uuid(),slug text unique,is_active boolean default true,is_playable boolean default true);
create table game_rooms(
 id uuid primary key default gen_random_uuid(),room_code text unique,game_id uuid references games,game_key text,host_user_id uuid,
 status text,max_players int default 8,room_type text,board_state jsonb,game_state jsonb,metadata jsonb,
 created_at timestamptz default now(),last_activity_at timestamptz,updated_at timestamptz,ended_at timestamptz
);
create table game_room_members(room_id uuid references game_rooms,user_id uuid,username text,display_name text,role text,status text,metadata jsonb,updated_at timestamptz,primary key(room_id,user_id));
insert into games(slug) values ('money-road-runner'),('rich-chess');
\ir ../supabase/migrations/20261128031745_v1_evolution_room_membership_guard.sql
\ir ../supabase/migrations/20261202000100_v1_runner_room_scores.sql

\set host_id '11111111-1111-4111-8111-111111111111'
\set peer_id '22222222-2222-4222-8222-222222222222'
set role authenticated;
set request.jwt.claim.sub=:'host_id';
select rb_game_room_action('create','money-road-runner','{"room_code":"RACE01","max_players":2}') #>> '{room,id}' as race \gset
do $$begin
 if (rb_game_room_action('create','money-road-runner')->>'reused')::boolean is not true then raise exception 'Room was not reused'; end if;
end$$;
reset role;
update game_rooms set game_state=game_state||'{"track":"original","scores":{"historical":81}}'::jsonb where id=:'race';
set role authenticated;
set request.jwt.claim.sub=:'peer_id';
select rb_game_room_action('join','money-road-runner','{"room_code":"race01"}');
reset role;
select dblink_connect('racer','dbname=rb_runner_fixture');
select dblink_exec('racer','set role authenticated');
select dblink_exec('racer',format('set request.jwt.claim.sub=%L',:'peer_id'));
select pid as peer_pid from dblink('racer','select pg_backend_pid()') as s(pid integer) \gset
begin;
set local role authenticated;
set local request.jwt.claim.sub=:'host_id';
select rb_game_room_action('score','money-road-runner',jsonb_build_object('room_id',:'race','score',410));
reset role;
select dblink_send_query('racer',format('select rb_game_room_action(''score'',''money-road-runner'',%L::jsonb)',jsonb_build_object('room_id',:'race','score',620)));
select set_config('test.peer_pid',:'peer_pid',true);
do $$begin
 for i in 1..250 loop
   exit when pg_backend_pid()=any(pg_blocking_pids(current_setting('test.peer_pid')::int));
   perform pg_sleep(.02);
 end loop;
 if not pg_backend_pid()=any(pg_blocking_pids(current_setting('test.peer_pid')::int)) then raise exception 'Peer did not contend for the room'; end if;
end$$;
commit;
select result from dblink_get_result('racer') as s(result jsonb);
select dblink_disconnect('racer');
do $$declare r game_rooms; begin
 select * into strict r from game_rooms where room_code='RACE01';
 if r.game_state is distinct from '{"track":"original","scores":{"historical":81,"11111111-1111-4111-8111-111111111111":410,"22222222-2222-4222-8222-222222222222":620}}'::jsonb
   then raise exception 'Concurrent score or historical state lost: %',r.game_state; end if;
end$$;
-- A new run resets only its own live score.
set role authenticated;
set request.jwt.claim.sub=:'peer_id';
select rb_game_room_action('score','money-road-runner',jsonb_build_object('room_id',:'race','score',0));
select set_config('test.room_id',:'race',false);
do $$declare payload jsonb:=jsonb_build_object('room_id',current_setting('test.room_id')); row_state jsonb; bad jsonb; begin
 row_state:=rb_game_room_action('snapshot','money-road-runner',payload)#>'{room,game_state,scores}';
 if row_state is distinct from '{"historical":81,"11111111-1111-4111-8111-111111111111":410,"22222222-2222-4222-8222-222222222222":0}'::jsonb then raise exception 'New run changed another score'; end if;
 for bad in select value from jsonb_array_elements('[{},{"score":-1},{"score":1.5},{"score":2147483648},{"score":"42"},{"score":15,"user_id":"other"}]') loop
   begin perform rb_game_room_action('score','money-road-runner',payload||bad); raise exception 'Accepted invalid payload';
   exception when others then if sqlerrm<>'Invalid race score' then raise; end if; end;
 end loop;
 perform rb_game_room_action('leave','money-road-runner',payload);
 begin perform rb_game_room_action('score','money-road-runner',payload||'{"score":1}'); raise exception 'Left member scored';
 exception when others then if sqlerrm<>'Active room membership required' then raise; end if; end;
end$$;
set request.jwt.claim.sub='33333333-3333-4333-8333-333333333333';
do $$declare payload jsonb:=jsonb_build_object('room_id',current_setting('test.room_id'),'score',99); begin
 begin perform rb_game_room_action('score','money-road-runner',payload); raise exception 'Nonmember scored';
 exception when others then if sqlerrm<>'Active room membership required' then raise; end if; end;
 perform rb_game_room_action('join','money-road-runner','{"room_code":"RACE01","role":"spectator"}');
 begin perform rb_game_room_action('score','money-road-runner',payload); raise exception 'Spectator scored';
 exception when others then if sqlerrm<>'Active room membership required' then raise; end if; end;
end$$;
reset role;
-- The original controller inserted rooms with just game_key and host_user_id.
insert into game_rooms(room_code,game_key,host_user_id,status,game_state)
 values('LEGACY','money-road-runner',:'peer_id','active','{"history":[7],"scores":{"old":105}}');
set role authenticated;
set request.jwt.claim.sub=:'peer_id';
do $$declare reused jsonb; joined jsonb; begin
 reused:=rb_game_room_action('create','money-road-runner');
 if reused#>>'{room,room_code}' is distinct from 'LEGACY' then raise exception 'Legacy room replaced'; end if;
 joined:=rb_game_room_action('join','money-road-runner','{"room_code":"LEGACY"}');
 if joined#>'{room,game_state}' is distinct from '{"history":[7],"scores":{"old":105}}'::jsonb then raise exception 'Legacy room damaged'; end if;
end$$;
\echo Runner room RPC PASS — create, reuse, join, overlapping transactions, final scores, replay, member isolation and legacy preservation.

\ir test-market-rooms-db.sql
