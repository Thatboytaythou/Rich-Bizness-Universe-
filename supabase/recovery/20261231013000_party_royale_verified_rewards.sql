-- Private candidate: only new Party Royale events and a service-only reward RPC.
-- No changes to existing XP configuration, cash milestones, historical awards or user balances.
begin;
insert into public.xp_events(event_key,title,section,xp_amount,coins_amount,rich_points_amount,cooldown_seconds,daily_limit,is_active,metadata)
values
 ('party_royale_champion','Party Royale Tag Team Champion','gaming',100,0,0,300,5,true,'{"source":"server verified party","policy":"human winners only, active play, AI partners allowed"}'),
 ('party_royale_solo_champion','Party Royale Solo Champion','gaming',150,0,0,300,5,true,'{"source":"server verified party","policy":"individual human winner, active play, AI rivals allowed"}')
on conflict(event_key) do nothing;
do $$begin
 if (select count(*) from public.xp_events where (event_key='party_royale_champion' and xp_amount=100 or event_key='party_royale_solo_champion' and xp_amount=150) and coins_amount=0 and rich_points_amount=0 and is_active and cooldown_seconds=300 and daily_limit=5)<>2 then raise exception 'Party Royale XP event conflicts with existing policy';end if;
end$$;
-- Trusted server only. The canonical queue processor owns actual shared account XP.
create or replace function public.rb_party_royale_reward(p_code text,p_user uuid)
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare
 r public.party_royale_rooms%rowtype; b jsonb; cap integer; humans integer; teams boolean; rounds integer; winner integer; tied boolean;
 seat integer; mid uuid; qstatus text; actor uuid; is_winner boolean; reward_event text; reward_xp integer; claim text;
 min_active integer; blocked boolean:=false; started bigint; finished bigint;
begin
 select * into r from public.party_royale_rooms where code=p_code and expires_at>now() for update;
 if not found then return jsonb_build_object('status','ineligible','xp',0); end if;
 b:=r.state->'board'; cap:=jsonb_array_length(b->'seats'); rounds:=(r.state->>'turns')::int; teams:=coalesce((b->>'teams')::boolean,false);
 if b->>'phase' is distinct from 'finished' or (b->>'round')::int<>rounds or rounds not in (5,10,15,20) or cap not in (4,6,8) then return jsonb_build_object('status','ineligible','xp',0);end if;
 select ord::int-1 into seat from jsonb_array_elements(r.state->'members') with ordinality m(v,ord) where m.v->>'id'=p_user::text;
 if seat is null then return jsonb_build_object('status','ineligible','xp',0);end if;
 humans:=jsonb_array_length(r.state->'members');
 started:=(r.state->>'startedAt')::bigint;finished:=(r.state->>'finishedAt')::bigint;
 min_active:=ceil(rounds*case when humans<cap then 0.8 else 0.5 end);
 if humans<1 or humans>cap or seat>=humans or r.state->>'matchId' is null
 or started is null or finished is null or finished-started<rounds*(case when coalesce((b->>'relaxed')::boolean,false) then 23000 else 17000 end)
 or coalesce(jsonb_array_length(r.state->'participation'),0)<>cap
 or exists(select 1 from jsonb_array_elements(b->'seats') with ordinality s(v,ord) where coalesce((v->>'bot')::boolean,true) is distinct from (ord>humans))
 or exists(select 1 from jsonb_array_elements_text(r.state->'participation') with ordinality p(v,ord) where ord<=humans and coalesce(v::integer,0)<min_active)
 or (select count(distinct m->>'id') from jsonb_array_elements(r.state->'members') m)<>humans
 then return jsonb_build_object('status','ineligible','xp',0);end if;
 mid:=(r.state->>'matchId')::uuid;
 reward_event:=case when teams then 'party_royale_champion' else 'party_royale_solo_champion' end;
 reward_xp:=case when teams then 100 else 150 end;
 with totals as (select case when teams then (ord-1)::int%(cap/2) else (ord-1)::int end as team,
 sum((v->>'crowns')::int) crowns,sum((v->>'coins')::int) coins from jsonb_array_elements(b->'seats') with ordinality s(v,ord) group by 1),
 ranked as (select *,dense_rank() over(order by crowns desc,coins desc) as place from totals)
 select min(team),count(*)>1 into winner,tied from ranked where place=1;
 if tied or winner is null then return jsonb_build_object('status','ineligible','xp',0);end if;
 is_winner:=(case when teams then seat%(cap/2) else seat end)=winner;
 -- Only winning human seats have accounts. Never queue a reward for an AI teammate/rival.
 -- Lock human IDs in deterministic order, using a separate party-specific lock namespace.
 for actor in select (m.v->>'id')::uuid from jsonb_array_elements(r.state->'members') with ordinality m(v,ord)
 where (case when teams then (m.ord-1)::int%(cap/2) else (m.ord-1)::int end)=winner order by 1 loop
   perform pg_advisory_xact_lock(hashtextextended('rb-party-reward:'||actor::text,0));
   claim:='party-royale:'||mid::text||':'||actor::text;
   if exists(select 1 from public.xp_event_queue where idempotency_key=claim) then continue;end if;
   -- Shared cap across solo and team wins; both events also carry the canonical limits.
   if (select count(*) from public.xp_event_queue where user_id=actor and event_key in ('party_royale_champion','party_royale_solo_champion') and status in ('queued','processing','awarded') and created_at>=date_trunc('day',now()))>=5
   or exists(select 1 from public.xp_event_queue where user_id=actor and event_key in ('party_royale_champion','party_royale_solo_champion') and status in ('queued','processing','awarded') and created_at>now()-interval '5 minutes') then
    if actor=p_user then blocked:=true;end if;continue;
   end if;
   insert into public.xp_event_queue(user_id,event_key,section,source_table,source_id,idempotency_key,payload)
   values(actor,reward_event,'gaming','party_royale_rooms',mid,claim,jsonb_build_object('completed_rounds',rounds,'competitive_seats',cap,'human_seats',humans,'team_mode',teams))
   on conflict(idempotency_key) do nothing;
 end loop;
 if not is_winner then return jsonb_build_object('status','not_winner','xp',0);end if;
 if blocked then return jsonb_build_object('status','rejected','xp',0);end if;
 select status into qstatus from public.xp_event_queue where idempotency_key='party-royale:'||mid::text||':'||p_user::text;
 return jsonb_build_object('status',coalesce(qstatus,'pending'),'xp',case when qstatus='awarded' then reward_xp else 0 end);
end;
$$;
revoke all on function public.rb_party_royale_reward(text,uuid) from public,anon,authenticated;
grant execute on function public.rb_party_royale_reward(text,uuid) to service_role;
commit;
