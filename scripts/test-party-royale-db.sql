\set ON_ERROR_STOP on
-- Earlier disposable databases create cluster-wide roles without BYPASSRLS.
-- Match Supabase's actual server role only in this isolated CI fixture.
do $$begin
 if current_database() <> 'rb_party_royale_fixture' then raise exception 'Party Royale test requires its disposable database';end if;
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon;end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated;end if;
 if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role bypassrls;else alter role service_role bypassrls;end if;
 if exists(select 1 from pg_roles where rolname in ('anon','authenticated') and (rolbypassrls or rolsuper)) then raise exception 'client fixture role has elevated privileges';end if;
end$$;
create schema if not exists auth;
create table if not exists auth.users(id uuid primary key);
insert into auth.users(id) values('a0000000-0000-4000-8000-000000000001');
\ir ../supabase/recovery/20261231002500_party_royale_rooms.sql
do $$declare actor text; privilege text;begin
 if not (select relrowsecurity from pg_class where oid='public.party_royale_rooms'::regclass) then raise exception 'RLS missing';end if;
 foreach actor in array array['anon','authenticated'] loop
  foreach privilege in array array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE'] loop
   if has_table_privilege(actor,'public.party_royale_rooms',privilege) then raise exception 'client role exposed % %',actor,privilege;end if;
  end loop;
 end loop;
 if not has_table_privilege('service_role','public.party_royale_rooms','SELECT,INSERT,UPDATE') or has_table_privilege('service_role','public.party_royale_rooms','DELETE,TRUNCATE') then raise exception 'service grant mismatch';end if;
end$$;
insert into public.party_royale_rooms(code,owner_id,state,expires_at) values ('AABBCCDDEEFF','a0000000-0000-4000-8000-000000000001','{}',now()+interval '4 hours');
do $$declare n int;begin
 update public.party_royale_rooms set version=1 where code='AABBCCDDEEFF' and version=0;get diagnostics n=row_count;if n<>1 then raise exception 'first update failed';end if;
 update public.party_royale_rooms set version=1 where code='AABBCCDDEEFF' and version=0;get diagnostics n=row_count;if n<>0 then raise exception 'stale writer accepted';end if;
 begin insert into public.party_royale_rooms(code,owner_id,state,expires_at) values ('FFEEDDCCBBAA','a0000000-0000-4000-8000-000000000001','{}',now()+interval '4 hours');raise exception 'duplicate host accepted';exception when unique_violation then null;end;
end$$;
select 'PARTY_ROYALE_SQL_PASS: RLS, client roles denied, scoped service grants, single host room, concurrent version guard';
-- Isolated XP queue contract: exercise the new procedure without touching real account balances.
create table public.xp_events(event_key text primary key,title text,section text,xp_amount int,coins_amount int,rich_points_amount int,cooldown_seconds int,daily_limit int,is_active boolean,metadata jsonb);
create table public.xp_event_queue(id uuid default gen_random_uuid(),user_id uuid not null,event_key text references public.xp_events(event_key),section text,source_table text,source_id uuid,idempotency_key text unique,payload jsonb,status text default 'queued',created_at timestamptz default now());
grant select,insert,update on public.xp_event_queue to service_role;
\ir ../supabase/recovery/20261231013000_party_royale_verified_rewards.sql
do $$declare r jsonb; i int; members jsonb:='[]'; seats jsonb:='[]'; participation jsonb:='[]';begin
 for i in 1..8 loop
  members:=members||jsonb_build_array(jsonb_build_object('id','a0000000-0000-4000-8000-00000000000'||i,'name','Player '||i));
  seats:=seats||jsonb_build_array(jsonb_build_object('crowns',case when i in (1,5) then 2 else 0 end,'coins',20,'bot',false));
  participation:=participation||'5'::jsonb;
 end loop;
 r:=jsonb_build_object('members',members,'participation',participation,'turns',5,'startedAt',1000000,'finishedAt',1100000,'matchId','b0000000-0000-4000-8000-000000000001','board',jsonb_build_object('phase','finished','round',5,'teams',true,'seats',seats));
 update public.party_royale_rooms set state=r where code='AABBCCDDEEFF';
 if has_function_privilege('authenticated','public.rb_party_royale_reward(text,uuid)','EXECUTE') or has_function_privilege('anon','public.rb_party_royale_reward(text,uuid)','EXECUTE') then raise exception 'reward RPC exposed';end if;
end$$;
set role service_role;
do $$declare response jsonb;begin
 response:=public.rb_party_royale_reward('AABBCCDDEEFF','a0000000-0000-4000-8000-000000000001');
 if response->>'status'<>'queued' then raise exception 'wrong status %',response;end if;
 if (select count(*) from public.xp_event_queue)<>2 then raise exception 'two winners not queued';end if;
 perform public.rb_party_royale_reward('AABBCCDDEEFF','a0000000-0000-4000-8000-000000000001');
 response:=public.rb_party_royale_reward('AABBCCDDEEFF','a0000000-0000-4000-8000-000000000002');
 if response->>'status'<>'not_winner' or (select count(*) from public.xp_event_queue)<>2 then raise exception 'duplicate or loser reward';end if;
 response:=public.rb_party_royale_reward('AABBCCDDEEFF','a0000000-0000-4000-8000-000000000009');
 if response->>'status'<>'ineligible' then raise exception 'outsider reward';end if;
 update public.party_royale_rooms set state=jsonb_set(jsonb_set(state,'{matchId}','"b0000000-0000-4000-8000-000000000002"'),'{board,seats,7,bot}','true') where code='AABBCCDDEEFF';
 response:=public.rb_party_royale_reward('AABBCCDDEEFF','a0000000-0000-4000-8000-000000000001');
 if response->>'status'<>'ineligible' or (select count(*) from public.xp_event_queue)<>2 then raise exception 'inconsistent human/bot ownership accepted';end if;
 update public.party_royale_rooms set state=jsonb_set(jsonb_set(state,'{board,seats,7,bot}','false'),'{participation,7}','0') where code='AABBCCDDEEFF';
 response:=public.rb_party_royale_reward('AABBCCDDEEFF','a0000000-0000-4000-8000-000000000001');
 if response->>'status'<>'ineligible' then raise exception 'inactive room reward';end if;
end$$;
reset role;
do $$begin
 if (select xp_amount from public.xp_events where event_key='party_royale_champion')<>100 or (select xp_amount from public.xp_events where event_key='party_royale_solo_champion')<>150 then raise exception 'reward amount mismatch';end if;
 if exists(select 1 from public.xp_event_queue where user_id not in('a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000005')) then raise exception 'nonwinner rewarded';end if;
end$$;
select 'PARTY_ROYALE_REWARD_SQL_PASS: 100 XP event, winning pair, idempotency, no outsider/loser/inconsistent bot/inactive award, service-only entry';
-- A single signed-in human can win solo (150) or with an AI teammate (100).
-- Bots have no account IDs, and both reward events share one rate limit.
set role service_role;
do $$declare response jsonb; r jsonb; i int; seats jsonb:='[]'; human uuid:='a0000000-0000-4000-8000-000000000009';begin
 for i in 0..7 loop
  seats:=seats||jsonb_build_array(jsonb_build_object('crowns',case when i=0 then 4 else 0 end,'coins',20,'bot',i<>0));
 end loop;
 r:=jsonb_build_object('members',jsonb_build_array(jsonb_build_object('id',human::text,'name','Solo human')),'participation','[5,0,0,0,0,0,0,0]'::jsonb,'turns',5,'startedAt',1000000,'finishedAt',1100000,'matchId','b0000000-0000-4000-8000-000000000003','board',jsonb_build_object('phase','finished','round',5,'teams',false,'seats',seats));
 update public.party_royale_rooms set state=r where code='AABBCCDDEEFF';
 response:=public.rb_party_royale_reward('AABBCCDDEEFF',human);
 if response->>'status'<>'queued' or not exists(select 1 from public.xp_event_queue where user_id=human and event_key='party_royale_solo_champion') then raise exception 'solo winner not queued %',response;end if;
 perform public.rb_party_royale_reward('AABBCCDDEEFF',human);
 if (select count(*) from public.xp_event_queue where user_id=human)<>1 then raise exception 'duplicate solo award';end if;
 -- A new AI tag match for the same account must obey the combined cooldown.
 r:=jsonb_set(jsonb_set(r,'{board,teams}','true'),'{matchId}','"b0000000-0000-4000-8000-000000000004"');
 update public.party_royale_rooms set state=r where code='AABBCCDDEEFF';
 response:=public.rb_party_royale_reward('AABBCCDDEEFF',human);
 if response->>'status'<>'rejected' then raise exception 'cross-mode cooldown bypass %',response;end if;
 update public.xp_event_queue set created_at=now()-interval '6 minutes' where user_id=human;
 response:=public.rb_party_royale_reward('AABBCCDDEEFF',human);
 if response->>'status'<>'queued' or (select count(*) from public.xp_event_queue where user_id=human)<>2 or not exists(select 1 from public.xp_event_queue where user_id=human and event_key='party_royale_champion') then raise exception 'AI teammate reward mismatch %',response;end if;
 -- Bots can't earn rewards and inactive or impossibly fast matches cannot pay.
 r:=jsonb_set(jsonb_set(r,'{matchId}','"b0000000-0000-4000-8000-000000000005"'),'{participation,0}','3');
 update public.party_royale_rooms set state=r where code='AABBCCDDEEFF';
 response:=public.rb_party_royale_reward('AABBCCDDEEFF',human);if response->>'status'<>'ineligible' then raise exception 'inactive AI match accepted';end if;
 r:=jsonb_set(jsonb_set(r,'{participation,0}','5'),'{finishedAt}','1001000');
 update public.party_royale_rooms set state=r where code='AABBCCDDEEFF';
 response:=public.rb_party_royale_reward('AABBCCDDEEFF',human);if response->>'status'<>'ineligible' then raise exception 'impossibly fast match accepted';end if;
 if (select count(*) from public.xp_event_queue)<>4 then raise exception 'unexpected bot or duplicate reward';end if;
 -- Fill the shared five-win daily limit, then demonstrate that switching mode cannot bypass it.
 update public.xp_event_queue set created_at=date_trunc('day',now()) where user_id=human;
 for i in 1..3 loop
  insert into public.xp_event_queue(user_id,event_key,section,source_table,source_id,idempotency_key,payload,created_at)
  values(human,case when i%2=0 then 'party_royale_solo_champion' else 'party_royale_champion' end,'gaming','party_royale_rooms',gen_random_uuid(),'fixture-limit-'||i,'{}',date_trunc('day',now()));
 end loop;
 r:=jsonb_set(jsonb_set(r,'{finishedAt}','1100000'),'{board,teams}','false');update public.party_royale_rooms set state=r where code='AABBCCDDEEFF';
 response:=public.rb_party_royale_reward('AABBCCDDEEFF',human);if response->>'status'<>'rejected' then raise exception 'shared daily limit bypass %',response;end if;
end$$;
reset role;
select 'PARTY_ROYALE_SOLO_REWARD_SQL_PASS: 150 solo, 100 tag with AI partner, human-only receipts, duplicate, elapsed/activity, shared cooldown and five-win cap';
\ir ../supabase/recovery/20261231020000_party_royale_tournaments.sql
do $$declare actor text;begin
 if not (select relrowsecurity from pg_class where oid='public.party_royale_tournaments'::regclass) then raise exception 'tournament RLS missing';end if;
 foreach actor in array array['anon','authenticated'] loop
  if has_table_privilege(actor,'public.party_royale_tournaments','SELECT') or has_table_privilege(actor,'public.party_royale_tournaments','INSERT') or has_table_privilege(actor,'public.party_royale_tournaments','UPDATE') then raise exception 'tournament data exposed';end if;
 end loop;
end$$;
set role service_role;
insert into public.party_royale_tournaments(event_key,starts_at,format,state) values('2027-01-02-solo','2027-01-02T00:00:00Z','solo','{}');
do $$declare n int;begin
 update public.party_royale_tournaments set version=1 where event_key='2027-01-02-solo' and version=0;get diagnostics n=row_count;if n<>1 then raise exception 'tournament CAS failed';end if;
 update public.party_royale_tournaments set version=2 where event_key='2027-01-02-solo' and version=0;get diagnostics n=row_count;if n<>0 then raise exception 'stale tournament CAS accepted';end if;
 -- The same human may retain a normal party and lead a scheduled match.
 insert into public.party_royale_rooms(code,owner_id,state,expires_at,tournament_key,tournament_stage) values('AABBCCDDEEAA','a0000000-0000-4000-8000-000000000001','{}',now()+interval '1 hour','2027-01-02-solo','heat-a');
 begin insert into public.party_royale_rooms(code,owner_id,state,expires_at,tournament_key,tournament_stage) values('AABBCCDDEEBB','a0000000-0000-4000-8000-000000000001','{}',now()+interval '1 hour','2027-01-02-solo','heat-a');raise exception 'duplicate stage accepted';exception when unique_violation then null;end;
 begin insert into public.party_royale_rooms(code,owner_id,state,expires_at) values('AABBCCDDEECC','a0000000-0000-4000-8000-000000000001','{}',now()+interval '1 hour');raise exception 'duplicate normal party accepted';exception when unique_violation then null;end;
 begin insert into public.party_royale_rooms(code,owner_id,state,expires_at,tournament_key) values('AABBCCDDEE11','a0000000-0000-4000-8000-000000000001','{}',now()+interval '1 hour','2027-01-02-solo');raise exception 'missing stage accepted';exception when check_violation then null;end;
 insert into public.party_royale_rooms(code,owner_id,state,expires_at,tournament_key,tournament_stage) values('AABBCCDDEEDD','a0000000-0000-4000-8000-000000000001','{}',now()+interval '1 hour','2027-01-02-solo','final');
end$$;
reset role;
select 'PARTY_ROYALE_TOURNAMENT_SQL_PASS: private RLS, service-only registration, CAS, separate normal and tournament rooms, one room per stage';
\ir ../supabase/recovery/20261231024500_party_royale_tournament_xp.sql
set role service_role;
do $$declare members jsonb:='[]'; seats jsonb:='[]'; participation jsonb:='[]'; st jsonb; r jsonb; response jsonb; i int; solo_id uuid:='a0000000-0000-4000-8000-000000000001';
begin
 for i in 1..4 loop
  members:=members||jsonb_build_array(jsonb_build_object('id','a0000000-0000-4000-8000-00000000000'||i,'name','Player '||i));
  seats:=seats||jsonb_build_array(jsonb_build_object('crowns',case when i=1 then 4 else 0 end,'coins',20,'bot',false));
  participation:=participation||'10'::jsonb;
 end loop;
 st:=jsonb_build_object('status','running','stages',jsonb_build_array(jsonb_build_object('key','final','status','ready','entrants',members)));
 update public.party_royale_tournaments set state=st where event_key='2027-01-02-solo';
 r:=jsonb_build_object('members',members,'participation',participation,'turns',10,'startedAt',1000000,'finishedAt',1200000,'matchId','b0000000-0000-4000-8000-000000000011','tournamentKey','2027-01-02-solo','tournamentStage','final','board',jsonb_build_object('phase','finished','round',10,'teams',false,'seats',seats));
 update public.party_royale_rooms set state=r where code='AABBCCDDEEDD';
 response:=public.rb_party_royale_reward('AABBCCDDEEAA',solo_id);if response->>'status'<>'qualifier' then raise exception 'qualifier XP not blocked';end if;
 response:=public.rb_party_royale_reward('AABBCCDDEEDD',solo_id);if response->>'status'<>'queued' then raise exception 'solo cup not queued %',response;end if;
 perform public.rb_party_royale_reward('AABBCCDDEEDD',solo_id);
 if (select count(*) from public.xp_event_queue where event_key='party_royale_solo_cup_champion')<>1 then raise exception 'duplicate or missing solo champion';end if;
 response:=public.rb_party_royale_reward('AABBCCDDEEDD','a0000000-0000-4000-8000-000000000002');if response->>'status'<>'not_winner' then raise exception 'loser awarded';end if;
 update public.xp_event_queue set status='awarded' where event_key='party_royale_solo_cup_champion';
 response:=public.rb_party_royale_reward('AABBCCDDEEDD',solo_id);if (response->>'xp')::int<>750 then raise exception 'solo XP incorrect %',response;end if;
 insert into public.party_royale_tournaments(event_key,starts_at,format,state) values('2027-01-03-tag','2027-01-03T00:00:00Z','tag',st);
 r:=jsonb_set(jsonb_set(jsonb_set(r,'{tournamentKey}','"2027-01-03-tag"'),'{board,teams}','true'),'{matchId}','"b0000000-0000-4000-8000-000000000012"');
 insert into public.party_royale_rooms(code,owner_id,state,expires_at,tournament_key,tournament_stage) values('AABBCCDDEE99',solo_id,r,now()+interval '1 hour','2027-01-03-tag','final');
 response:=public.rb_party_royale_reward('AABBCCDDEE99',solo_id);if response->>'status'<>'queued' then raise exception 'tag cup not queued %',response;end if;
 if (select count(*) from public.xp_event_queue where event_key='party_royale_tag_cup_champion')<>2 then raise exception 'two active human teammates not queued';end if;
 update public.xp_event_queue set status='awarded' where event_key='party_royale_tag_cup_champion';
 response:=public.rb_party_royale_reward('AABBCCDDEE99',solo_id);if (response->>'xp')::int<>500 then raise exception 'tag XP incorrect %',response;end if;
 response:=public.rb_party_royale_reward('AABBCCDDEE99','a0000000-0000-4000-8000-000000000003');if (response->>'xp')::int<>500 then raise exception 'partner XP incorrect %',response;end if;
 if exists(select 1 from public.xp_event_queue where event_key in ('party_royale_tag_cup_champion','party_royale_solo_cup_champion') and idempotency_key not like 'party-royale-cup:%') then raise exception 'invalid cup idempotency';end if;
end$$;
reset role;
select 'PARTY_ROYALE_CUP_XP_PASS: 750 solo, 500 per tag winner, final only, idempotent, no loser or bot XP';
