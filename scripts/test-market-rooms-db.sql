-- Runs after the existing runner test in the disposable rb_runner_fixture database.
\set ON_ERROR_STOP on
reset role;
do $$begin if current_database()<>'rb_runner_fixture' then raise exception 'Expected disposable room fixture'; end if; end$$;
insert into games(slug) values ('market-flip') on conflict do nothing;
set role authenticated;
set request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
select rb_game_room_action('create','market-flip','{"room_code":"MARKET1","max_players":2,"game_state":{"type":"market-flip","history":[4]}}')#>>'{room,id}' as market \gset
reset role;
create temporary table market_before as select * from game_rooms where id=:'market';
\ir ../supabase/migrations/20261227231400_v1_market_flip_room_scores.sql
do $$begin
 if exists(select * from market_before except select * from game_rooms) then raise exception 'Migration rewrote room'; end if;
end$$;
set role authenticated;
set request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
select rb_game_room_action('score','market-flip',jsonb_build_object('room_id',:'market','score',150));
set request.jwt.claim.sub='22222222-2222-4222-8222-222222222222';
select rb_game_room_action('join','market-flip','{"room_code":"MARKET1"}');
select rb_game_room_action('score','market-flip',jsonb_build_object('room_id',:'market','score',260));
select set_config('test.market_room_id',:'market',false);
do $$declare p jsonb:=jsonb_build_object('room_id',current_setting('test.market_room_id')); v jsonb; bad jsonb; begin
 v:=rb_game_room_action('snapshot','market-flip',p)#>'{room,game_state}';
 if v is distinct from '{"type":"market-flip","history":[4],"scores":{"11111111-1111-4111-8111-111111111111":150,"22222222-2222-4222-8222-222222222222":260}}'::jsonb then raise exception 'Score or historical state mismatch: %',v; end if;
 for bad in select value from jsonb_array_elements('[{"score":-1},{"score":1.5},{"score":2147483648},{"score":"42"},{"score":15,"user_id":"other"}]') loop
  begin perform rb_game_room_action('score','market-flip',p||bad);raise exception 'Accepted bad input';
  exception when others then if sqlerrm<>'Invalid race score' then raise;end if;end;
 end loop;
 perform rb_game_room_action('leave','market-flip',p);
 begin perform rb_game_room_action('score','market-flip',p||'{"score":1}');raise exception 'Departed member scored';
 exception when others then if sqlerrm<>'Active room membership required' then raise;end if;end;
end$$;
set request.jwt.claim.sub='44444444-4444-4444-8444-444444444444';
do $$declare p jsonb:=jsonb_build_object('room_id',current_setting('test.market_room_id')); v jsonb; begin
 begin perform rb_game_room_action('snapshot','market-flip',p);raise exception 'Outsider can read scores';
 exception when others then if sqlerrm<>'Active room membership required' then raise;end if;end;
 v:=rb_game_room_action('create','market-flip','{"room_code":"MARKET2","game_state":{"type":"market-flip","scores":{"forged":999}}}')#>'{room,game_state}';
 if v is distinct from '{"type":"market-flip","scores":{"44444444-4444-4444-8444-444444444444":0}}'::jsonb then raise exception 'Initial scores were not sanitized';end if;
end$$;
reset role;
\echo MARKET_RPC_DB_PASS — exact source guard, existing rooms preserved, two-player scores, malformed/outsider/left member denied.
