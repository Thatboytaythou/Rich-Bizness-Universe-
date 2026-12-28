\set ON_ERROR_STOP on
DO $$begin
 if current_database()<>'rb_afr_fixture' then raise exception 'Expected disposable Living Universe fixture';end if;
 if not exists(select from pg_roles where rolname='authenticated') then create role authenticated;end if;
 if not exists(select from pg_roles where rolname='anon') then create role anon;end if;
 if not exists(select from pg_roles where rolname='service_role') then create role service_role;end if;
end$$;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to anon,authenticated;
create table profiles(id uuid primary key,username text,display_name text);
create table games(id uuid primary key default gen_random_uuid(),slug text unique,is_active boolean default true,is_playable boolean default true);
create table game_rooms(id uuid primary key default gen_random_uuid(),room_code text unique,game_id uuid references games,game_key text,host_user_id uuid,status text,max_players int default 8,room_type text,board_state jsonb,game_state jsonb,metadata jsonb,created_at timestamptz default now(),last_activity_at timestamptz,updated_at timestamptz,ended_at timestamptz);
create table game_room_members(room_id uuid references game_rooms,user_id uuid,username text,display_name text,role text,status text,metadata jsonb,updated_at timestamptz,primary key(room_id,user_id));
create table game_moves(id uuid primary key default gen_random_uuid(),room_id uuid references game_rooms,game_key text,user_id uuid,move_number integer,move_data jsonb,turn text,metadata jsonb);
insert into games(slug) values('money-road-runner'),('market-flip'),('rich-chess'),('portal-room-rush'),('vault-unlock'),('avatar-free-roam');
alter table game_rooms enable row level security;alter table game_room_members enable row level security;alter table game_moves enable row level security;
grant select on game_rooms,game_room_members,game_moves to anon,authenticated;grant insert,update,delete on game_rooms,game_room_members,game_moves to authenticated;
create policy room_read on game_rooms for select using(game_id is not null);
create policy room_write on game_rooms for insert to authenticated with check(host_user_id=auth.uid());
create policy room_update on game_rooms for update to authenticated using(host_user_id=auth.uid()) with check(host_user_id=auth.uid());
create policy member_read on game_room_members for select using(exists(select 1 from game_rooms r where r.id=game_room_members.room_id and r.game_id is not null));
create policy member_insert on game_room_members for insert to authenticated with check(user_id=auth.uid());
create policy member_update on game_room_members for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy all_moves_read on game_moves for select using(true);
create policy moves_insert on game_moves for insert to authenticated with check(user_id=auth.uid() and exists(select 1 from game_room_members m where m.room_id=game_moves.room_id and m.user_id=auth.uid() and coalesce(m.status,'active')='active'));
\ir ../supabase/migrations/20261202000100_v1_runner_room_scores.sql
\ir ../supabase/migrations/20261227231400_v1_market_flip_room_scores.sql
\ir ../supabase/migrations/20261227231500_v1_vault_eclipse_room_privacy.sql
\ir ../supabase/migrations/20261228004400_v1_portal_rift_room_privacy.sql
set role authenticated;
set request.jwt.claim.sub='33333333-3333-4333-8333-333333333333';
select rb_game_room_action('create','avatar-free-roam','{"room_code":"LEGACY1","metadata":{"mode":"coop"}}')#>>'{room,id}' as old_vault \gset
insert into game_moves(room_id,game_key,user_id,move_number) values(:'old_vault','avatar-free-roam',auth.uid(),1);
select rb_game_room_action('create','vault-unlock','{"room_code":"SAFEVAULT","metadata":{"contract":"vault-eclipse-practice-v1"}}')#>>'{room,id}' as safe_vault \gset
insert into game_moves(room_id,game_key,user_id,move_number) values(:'safe_vault','vault-unlock',auth.uid(),1);
select rb_game_room_action('create','portal-room-rush','{"room_code":"SAFERIFT","metadata":{"contract":"portal-rift-expedition-v1"}}')#>>'{room,id}' as safe_rift \gset
insert into game_moves(room_id,game_key,user_id,move_number) values(:'safe_rift','portal-room-rush',auth.uid(),1);
select rb_game_room_action('create','rich-chess','{"room_code":"CHESS1"}')#>>'{room,id}' as chess \gset
insert into game_moves(room_id,game_key,user_id,move_number) values(:'chess','rich-chess',auth.uid(),1);
set request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
select rb_game_room_action('create','avatar-free-roam','{"room_code":"ECLIPSE1","room_type":"private","max_players":2,"metadata":{"contract":"avatar-living-universe-practice-v1"}}')#>>'{room,id}' as vault \gset
insert into game_moves(room_id,game_key,user_id,move_number) values(:'vault','avatar-free-roam',auth.uid(),1);
reset role;
create temporary table original_rooms as select * from game_rooms;
\ir ../supabase/migrations/20261228015500_v1_avatar_living_room_privacy.sql
do $$begin if exists(select * from original_rooms except select * from game_rooms) then raise exception 'Migration mutated rows';end if;end$$;
select set_config('test.vault',:'vault',false),set_config('test.old_vault',:'old_vault',false),set_config('test.chess',:'chess',false),set_config('test.safe_vault',:'safe_vault',false),set_config('test.safe_rift',:'safe_rift',false);
set role anon;
set request.jwt.claim.sub='';
do $$declare v uuid:=current_setting('test.vault')::uuid;begin
 if exists(select 1 from game_rooms where id=v) or exists(select 1 from game_room_members where room_id=v) or exists(select 1 from game_moves where room_id=v) then raise exception 'Anonymous access to Living Universe room';end if;
 if exists(select 1 from game_moves where room_id=current_setting('test.safe_rift')::uuid) then raise exception 'Existing private Rift exposed';end if;
 if exists(select 1 from game_moves where room_id=current_setting('test.safe_vault')::uuid) then raise exception 'Existing private Vault exposed';end if;
 if not exists(select 1 from game_moves where room_id=current_setting('test.old_vault')::uuid) or not exists(select 1 from game_moves where room_id=current_setting('test.chess')::uuid) then raise exception 'Unrelated room coverage changed';end if;
end$$;
set role authenticated;
set request.jwt.claim.sub='22222222-2222-4222-8222-222222222222';
do $$declare v uuid:=current_setting('test.vault')::uuid;begin
 if exists(select 1 from game_rooms where id=v) or exists(select 1 from game_moves where room_id=v) then raise exception 'Outsider can read';end if;
 begin insert into game_room_members(room_id,user_id,role,status) values(v,auth.uid(),'player','active');raise exception 'Direct membership accepted';exception when insufficient_privilege then null;end;
 begin insert into game_moves(room_id,game_key,user_id,move_number) values(v,'avatar-free-roam',auth.uid(),1);raise exception 'Outsider move accepted';exception when insufficient_privilege then null;end;
 perform rb_game_room_action('join','avatar-free-roam','{"room_code":"ECLIPSE1"}');
 if (select count(*) from game_room_members where room_id=v)<>2 or (select count(*) from game_moves where room_id=v)<>1 then raise exception 'Admitted member access failed';end if;
 insert into game_moves(room_id,game_key,user_id,move_number) values(v,'avatar-free-roam',auth.uid(),1);
 update game_room_members set role='host' where room_id=v and user_id=auth.uid();
 if found then raise exception 'Guest promoted directly';end if;
 perform rb_game_room_action('leave','avatar-free-roam',jsonb_build_object('room_id',v));
 if exists(select 1 from game_moves where room_id=v) then raise exception 'Departed reader still admitted';end if;
 begin insert into game_moves(room_id,game_key,user_id,move_number) values(v,'avatar-free-roam',auth.uid(),2);raise exception 'Departed member move accepted';exception when insufficient_privilege then null;end;
end$$;
set request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
do $$declare v uuid:=current_setting('test.vault')::uuid;begin
 if (select count(*) from game_moves where room_id=v)<>2 then raise exception 'Host cannot read admitted guest moves';end if;
 update game_rooms set metadata='{}' where id=v;
 if found then raise exception 'Host stripped privacy metadata directly';end if;
end$$;
set request.jwt.claim.sub='33333333-3333-4333-8333-333333333333';
do $$begin
 if exists(select 1 from game_moves where room_id=current_setting('test.vault')::uuid) then raise exception 'Other account sees Living Universe';end if;
 insert into game_moves(room_id,game_key,user_id,move_number) values(current_setting('test.old_vault')::uuid,'avatar-free-roam',auth.uid(),2);
 if (select count(*) from game_moves where room_id=current_setting('test.safe_rift')::uuid)<>1 then raise exception 'Rift host lost access';end if;
 if (select count(*) from game_moves where room_id=current_setting('test.safe_vault')::uuid)<>1 then raise exception 'Vault host lost access';end if;
 if (select count(*) from game_moves where room_id=current_setting('test.old_vault')::uuid)<>2 then raise exception 'Legacy Avatar Free Roam no longer works';end if;
end$$;
reset role;
\echo AFR_PRIVACY_DB_PASS — new Living Universe rooms only, code admission, authenticated membership and bounded scope, unrelated rooms unchanged.
