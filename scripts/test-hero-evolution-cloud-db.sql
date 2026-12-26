\set ON_ERROR_STOP on
do $$ begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon;end if;if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated;end if;end $$;
create schema auth;
create table auth.users(id uuid primary key);
insert into auth.users values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
grant usage on schema auth to authenticated,anon;
grant execute on function auth.uid() to authenticated,anon;
grant execute on function auth.jwt() to authenticated,anon;
\ir ../supabase/migrations/20261226034900_v1_evolution_cloud_saves.sql
\ir ../supabase/migrations/20261226151000_v1_evolution_single_starter.sql
\ir ../supabase/migrations/20261226035000_v1_evolution_online_duels_trades.sql
\ir ../supabase/migrations/20261226192000_v1_evolution_guardian_paths.sql
\ir ../supabase/migrations/20261226202926_v1_evolution_level_curve.sql
\ir ../supabase/migrations/20261226233346_v1_evolution_expedition_layouts.sql
-- A disposable fixture, never applied to live accounts.
create function public.rb_evolution_fixture() returns jsonb language sql immutable as $$ select '{"progress":{"version":1,"xp":{"gold-sentinel":0,"storm-heir":0,"pyre-drake":0},"party":["gold-sentinel","storm-heir","pyre-drake"],"wins":0,"zone":0,"cards":["arc","aegis","mend","rupture"],"deck":["arc","aegis","mend","rupture"],"questAwards":[]},"expedition":{"version":1,"records":{}}}'::jsonb $$;
do $$ begin
 if has_function_privilege('anon','public.rb_evolution_cloud_sync(uuid,bigint,jsonb)','EXECUTE') then raise exception 'Anonymous RPC';end if;
 if has_table_privilege('authenticated','rb_evolution_cloud.progress','INSERT,UPDATE,DELETE,SELECT,TRUNCATE') then raise exception 'Direct progress access';end if;
 if has_table_privilege('authenticated','rb_evolution_cloud.trade_tombstone','INSERT,UPDATE,DELETE,SELECT,TRUNCATE') then raise exception 'Direct tombstone access';end if;
 if not (select relrowsecurity from pg_class where oid='rb_evolution_cloud.progress'::regclass) then raise exception 'Missing RLS';end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$ declare start_state jsonb:=public.rb_evolution_fixture();next_state jsonb;r jsonb; malformed jsonb;begin
 r:=public.rb_evolution_cloud_sync(auth.uid());if r->>'revision'<>'0' or r->'state'<>'null'::jsonb then raise exception 'Fresh account';end if;
 r:=public.rb_evolution_cloud_sync(auth.uid(),0,start_state);if r->>'revision'<>'1' or not (r->>'accepted')::boolean then raise exception 'Initial import';end if;
 r:=public.rb_evolution_cloud_sync(auth.uid(),1,start_state);if r->>'revision'<>'1' or not (r->>'accepted')::boolean then raise exception 'No-op increment';end if;
 next_state:=jsonb_set(start_state,'{progress,wins}','1');next_state:=jsonb_set(next_state,'{progress,zone}','1');next_state:=jsonb_set(next_state,'{progress,xp,gold-sentinel}','2');next_state:=jsonb_set(next_state,'{progress,xp,iron-vesper}','0');
 next_state:=jsonb_set(next_state,'{expedition,records,0}','{"x":1,"y":5,"accepted":true,"relic":false,"wild":false,"dungeon":false,"boss":false,"claimed":false}');
 r:=public.rb_evolution_cloud_sync(auth.uid(),1,next_state);if r->>'revision'<>'2' or r->'state'<>next_state or not (r->>'accepted')::boolean then raise exception 'Progress checkpoint';end if;
 r:=public.rb_evolution_cloud_sync(auth.uid(),1,start_state);if (r->>'accepted')::boolean or r->>'revision'<>'2' or r->'state'<>next_state then raise exception 'Stale revision overwritten';end if;
 r:=public.rb_evolution_cloud_sync(auth.uid(),2,start_state);if (r->>'accepted')::boolean or r->'state'<>next_state then raise exception 'Progress downgrade';end if;
 r:=public.rb_evolution_cloud_sync(auth.uid(),2,jsonb_set(next_state,'{expedition,records,0,accepted}','false'));if (r->>'accepted')::boolean then raise exception 'Quest rollback';end if;
 r:=public.rb_evolution_cloud_sync(auth.uid(),2,next_state #- '{progress,xp,iron-vesper}');if (r->>'accepted')::boolean then raise exception 'Creature removal';end if;
 foreach malformed in array array[jsonb_set(next_state,'{progress,xp,fake}','100'),jsonb_set(next_state,'{progress,xp,gold-sentinel}','-1'),jsonb_set(next_state,'{progress,party}','["unknown","storm-heir","pyre-drake"]'),jsonb_set(next_state,'{progress,deck}','["arc","arc","mend","rupture"]'),jsonb_set(next_state,'{expedition,records,0,x}','0'),jsonb_set(next_state,'{expedition,records,0,boss}','true'),next_state||'{"cash":100}'::jsonb] loop
  begin perform public.rb_evolution_cloud_sync(auth.uid(),2,malformed);raise exception 'Malformed checkpoint allowed';exception when invalid_parameter_value then null;end;
 end loop;
end $$;
-- Simulate the separate authoritative trade transaction acquiring the same row lock.
reset role;
update rb_evolution_cloud.progress set revision=revision+1,state=state #- '{progress,xp,iron-vesper}' where user_id='00000000-0000-4000-8000-000000000001';
insert into rb_evolution_cloud.trade_tombstone values ('00000000-0000-4000-8000-000000000001','iron-vesper');
set role authenticated;
do $$ declare r jsonb;attempt jsonb;begin
 r:=public.rb_evolution_cloud_sync(auth.uid());if r->>'revision'<>'3' or r->'blocked_species'<>'["iron-vesper"]'::jsonb then raise exception 'Trade revision';end if;
 attempt:=jsonb_set(r->'state','{progress,xp,iron-vesper}','100');
 r:=public.rb_evolution_cloud_sync(auth.uid(),2,attempt);if (r->>'accepted')::boolean then raise exception 'Stale trade save';end if;
 r:=public.rb_evolution_cloud_sync(auth.uid(),3,attempt);if (r->>'accepted')::boolean or r->'state'#>'{progress,xp}' ? 'iron-vesper' then raise exception 'Tombstone bypass';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
do $$ declare r jsonb;begin
 begin perform public.rb_evolution_cloud_sync('00000000-0000-4000-8000-000000000001');raise exception 'Cross-account read';exception when insufficient_privilege then null;end;
 begin perform public.rb_evolution_cloud_sync('00000000-0000-4000-8000-000000000001',3,public.rb_evolution_fixture());raise exception 'Cross-account write';exception when insufficient_privilege then null;end;
 r:=public.rb_evolution_cloud_sync(auth.uid());if r->>'revision'<>'0' or r->'blocked_species'<>'[]'::jsonb then raise exception 'Owner isolation';end if;
 r:=public.rb_evolution_cloud_sync(auth.uid(),0,jsonb_set(jsonb_set(public.rb_evolution_fixture(),'{progress,xp}','{"aqua-wyvern":0}'),'{progress,party}','["aqua-wyvern"]'));if not (r->>'accepted')::boolean or r#>'{state,progress,party}'<>'["aqua-wyvern"]'::jsonb then raise exception 'Single Rookie account';end if;
end $$;
select set_config('request.jwt.claims','{"is_anonymous":true}',false);
do $$ begin
 begin perform public.rb_evolution_cloud_sync(auth.uid());raise exception 'Anonymous Rich ID call';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{}',false);
reset role;
set role anon;
do $$ begin
 begin perform public.rb_evolution_cloud_sync(auth.uid());raise exception 'Anonymous call';exception when insufficient_privilege then null;end;
end $$;
reset role;
select 'HERO_EVOLUTION_CLOUD_DB_PASS ownership, CAS, validation, no downgrade, quest flags, trade tombstone and private grants' as result;

do $$ declare base jsonb:=public.rb_evolution_fixture();trained jsonb;bonded jsonb;begin
 trained:=jsonb_set(base,'{progress,xp,aqua-wyvern}','8');bonded:=jsonb_set(trained,'{progress,paths}','{"aqua-wyvern":"guardian"}');
 if not rb_evolution_cloud.valid_state(base) or not rb_evolution_cloud.valid_state(bonded) then raise exception 'Old and Guardian checkpoints must remain valid';end if;
 if rb_evolution_cloud.valid_state(jsonb_set(bonded,'{progress,xp,aqua-wyvern}','7')) or rb_evolution_cloud.valid_state(jsonb_set(bonded,'{progress,paths}','{"storm-heir":"guardian"}')) or rb_evolution_cloud.valid_state(jsonb_set(bonded,'{progress,paths}','{"aqua-wyvern":"unknown"}')) then raise exception 'Invalid Guardian path accepted';end if;
 if not rb_evolution_cloud.monotonic(trained,bonded) or rb_evolution_cloud.monotonic(bonded,trained) then raise exception 'Bond monotonicity';end if;
 if not rb_evolution_online.eligible(trained,'aqua-wyvern','dune-fang') or rb_evolution_online.eligible(bonded,'aqua-wyvern','dune-fang') then raise exception 'Bonded partner trade boundary';end if;
 if has_function_privilege('anon','rb_evolution_cloud.valid_state(jsonb)','EXECUTE') or has_function_privilege('authenticated','rb_evolution_cloud.valid_state(jsonb)','EXECUTE') then raise exception 'Validator exposed';end if;
end $$;
select 'HERO_GUARDIAN_PATH_DB_PASS optional old save, earned path, monotonic bond and trade exclusion' as result;

do $$ declare old jsonb:=public.rb_evolution_fixture();converted jsonb; x integer; expected integer;begin
 for x in 0..100 loop
  expected:=case when x>=90 then x when x>=15 then least(89,x+49) when x>=8 then 36+(x-8)*4 when x>=3 then 17+((x-3)*19)/5 else x*6 end;
  if rb_evolution_cloud.legacy_curve_xp(x)<>expected then raise exception 'Level scale mismatch at %',x;end if;
 end loop;
 old:=jsonb_set(old,'{progress,xp,pyre-drake}','8');old:=jsonb_set(old,'{progress,paths}','{"pyre-drake":"guardian"}');
 converted:=jsonb_set(jsonb_set(old,'{progress,levelCurve}','2'),'{progress,xp,pyre-drake}','36');
 if not rb_evolution_cloud.valid_state(old) or not rb_evolution_cloud.valid_state(converted) then raise exception 'Legacy/new checkpoint rejected';end if;
 if not rb_evolution_cloud.monotonic(old,converted) or rb_evolution_cloud.monotonic(converted,old) then raise exception 'Curve transition not monotonic';end if;
 if rb_evolution_cloud.valid_state(jsonb_set(converted,'{progress,xp,pyre-drake}','35')) or rb_evolution_cloud.valid_state(jsonb_set(converted,'{progress,levelCurve}','3')) then raise exception 'Invalid new curve';end if;
 if rb_evolution_cloud.monotonic(old,jsonb_set(converted,'{progress,xp,pyre-drake}','35')) then raise exception 'Lost earned stage';end if;
 if has_function_privilege('anon','rb_evolution_cloud.legacy_curve_xp(integer)','EXECUTE') or has_function_privilege('authenticated','rb_evolution_cloud.legacy_curve_xp(integer)','EXECUTE') then raise exception 'Internal converter exposed';end if;
end $$;
select 'HERO_LEVEL_CURVE_DB_PASS old checkpoint retained, exact one-way conversion, Guardian bond intact, lower XP and invalid curve denied' as result;
-- Trade between different level scales must not transfer incompatible XP.
do $$ declare h uuid:='00000000-0000-4000-8000-000000000001';g uuid:='00000000-0000-4000-8000-000000000002';r jsonb;c text;before_h jsonb;before_g jsonb;begin
 update rb_evolution_cloud.progress set state=jsonb_set(state,'{progress,xp,dune-fang}','8'),revision=revision+1 where user_id=h;
 update rb_evolution_cloud.progress set state=jsonb_set(jsonb_set(state,'{progress,levelCurve}','2'),'{progress,xp,zephyr-horn}','36'),revision=revision+1 where user_id=g;
 select state into before_h from rb_evolution_cloud.progress where user_id=h;
 select state into before_g from rb_evolution_cloud.progress where user_id=g;
 perform set_config('request.jwt.claim.sub',h::text,false);
 r:=public.rb_evolution_trade_v1('create',null,'dune-fang','zephyr-horn');c:=r->>'code';
 if not coalesce((r->>'ok')::boolean,false) then raise exception 'Legacy trade creation %',r;end if;
 perform set_config('request.jwt.claim.sub',g::text,false);
 r:=public.rb_evolution_trade_v1('join',c);
 if r->>'reason'<>'curve-mismatch' then raise exception 'Mixed curve trade permitted %',r;end if;
 if (select state from rb_evolution_cloud.progress where user_id=h)<>before_h or (select state from rb_evolution_cloud.progress where user_id=g)<>before_g then raise exception 'Rejected trade modified checkpoint';end if;
 perform set_config('request.jwt.claim.sub',h::text,false);perform public.rb_evolution_trade_v1('cancel',c);
end $$;
select 'HERO_LEVEL_CURVE_TRADE_PASS mixed-curve trade rejected without altering either checkpoint' as result;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$ declare r jsonb;prior jsonb;converted jsonb;rev bigint;begin
 r:=public.rb_evolution_cloud_sync(auth.uid());prior:=r->'state';rev:=(r->>'revision')::bigint;
 if prior#>'{progress,levelCurve}' is not null then raise exception 'Migration unexpectedly rewrote old record';end if;
 converted:=jsonb_set(jsonb_set(jsonb_set(prior,'{progress,levelCurve}','2'),'{progress,xp,gold-sentinel}','12'),'{progress,xp,dune-fang}','36');
 r:=public.rb_evolution_cloud_sync(auth.uid(),rev,converted);
 if not (r->>'accepted')::boolean or r->'state'<>converted or (r->>'revision')::bigint<>rev+1 then raise exception 'Owner curve conversion failed %',r;end if;
 r:=public.rb_evolution_cloud_sync(auth.uid(),rev+1,prior);
 if (r->>'accepted')::boolean or r->'state'<>converted then raise exception 'Curve downgrade accepted';end if;
end $$;
reset role;
select 'HERO_LEVEL_CURVE_ACCOUNT_DB_PASS actual account CAS converts legacy checkpoint once, no migration rewrite, no downgrade' as result;
do $$ declare h uuid:='00000000-0000-4000-8000-000000000001';g uuid:='00000000-0000-4000-8000-000000000002';r jsonb;c text;begin
 perform set_config('request.jwt.claim.sub',h::text,false);
 r:=public.rb_evolution_trade_v1('create',null,'dune-fang','zephyr-horn');c:=r->>'code';
 perform set_config('request.jwt.claim.sub',g::text,false);r:=public.rb_evolution_trade_v1('join',c);
 if r->>'status'<>'confirm' or r->>'offeredXp'<>'36' or r->>'requestedXp'<>'36' then raise exception 'Same-curve trade preview mismatch %',r;end if;
 r:=public.rb_evolution_trade_v1('confirm',c,null,null,(r->>'rev')::int);
 perform set_config('request.jwt.claim.sub',h::text,false);r:=public.rb_evolution_trade_v1('confirm',c,null,null,(r->>'rev')::int);
 if r->>'status'<>'complete' then raise exception 'Same-curve trade failed %',r;end if;
 if (select state#>>'{progress,xp,zephyr-horn}' from rb_evolution_cloud.progress where user_id=h)<>'36'
 or (select state#>>'{progress,xp,dune-fang}' from rb_evolution_cloud.progress where user_id=g)<>'36'
 or (select state#>'{progress,xp}' ? 'dune-fang' from rb_evolution_cloud.progress where user_id=h)
 or (select state#>'{progress,xp}' ? 'zephyr-horn' from rb_evolution_cloud.progress where user_id=g) then raise exception 'Trade level mismatch';end if;
end $$;
select 'HERO_LEVEL_CURVE_SAME_TRADE_PASS two synchronized trainers exchange exact earned level without reset' as result;
