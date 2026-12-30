-- Starfall v1 isolated ranked career. Service-only verified replay receipts.
-- No access to the legacy scores, XP ledger, financial or identity records.
begin;
create schema if not exists rb_starfall;
revoke all on schema rb_starfall from public,anon,authenticated,service_role;
create table if not exists rb_starfall.runs(
 id uuid primary key default gen_random_uuid(), pilot uuid not null,
 ship text not null check(ship in ('phantom','nova','titan')),
 day date not null, seed bigint not null check(seed between 0 and 4294967295),
 version integer not null default 1 check(version=1),
 started timestamptz not null default clock_timestamp(), finished timestamptz,
 score integer check(score between 0 and 1000000), wave integer check(wave between 1 and 6),
 kills integer check(kills between 0 and 1000), won boolean, ticks integer check(ticks between 1 and 7201)
);
alter table rb_starfall.runs enable row level security;
revoke all on rb_starfall.runs from public,anon,authenticated,service_role;
create index if not exists starfall_pilot_run on rb_starfall.runs(pilot,started desc);
create index if not exists starfall_daily_score on rb_starfall.runs(day,ship,score desc) where finished is not null;
create or replace function public.rb_starfall_ranked_v1(p_op text,p_user uuid,p_ship text default null,p_id uuid default null,p_result jsonb default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare r rb_starfall.runs%rowtype; d date:=(clock_timestamp() at time zone 'UTC')::date; sd bigint; sc integer; w integer; k integer; t integer; v boolean;
begin
 if p_user is null then return '{"ok":false,"error":"signin_required"}';end if;
 if p_op='career' then
  return jsonb_build_object('ok',true,'day',d,'career',(
   select jsonb_build_object('best',coalesce(max(score),0),'flights',count(*),'wins',count(*) filter(where won),'kills',coalesce(sum(kills),0))
   from rb_starfall.runs where pilot=p_user and finished is not null),
   'board',coalesce((select jsonb_agg(to_jsonb(b) order by b.score desc,b.pilot_tag,b.ship) from (
    select 'Pilot-'||substr(md5(pilot::text),1,10) as pilot_tag,ship,max(score) score
    from rb_starfall.runs where day=d and finished is not null group by pilot,ship order by max(score) desc,pilot_tag,ship limit 20)b),'[]'::jsonb));
 elsif p_op='start' then
  if p_ship is null or p_ship not in ('phantom','nova','titan') then return '{"ok":false,"error":"invalid_ship"}';end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,38429));
  if (select count(*) from rb_starfall.runs where pilot=p_user and started>clock_timestamp()-interval '1 hour')>=20 then return '{"ok":false,"error":"rate_limit"}';end if;
  -- Same daily course for every ship and pilot. No local upgrades in ranked.
  sd:=(('x'||substr(md5('starfall-v1:'||d::text),1,8))::bit(32)::bigint);
  insert into rb_starfall.runs(pilot,ship,day,seed) values(p_user,p_ship,d,sd) returning * into r;
  return jsonb_build_object('ok',true,'id',r.id,'seed',r.seed,'ship',r.ship,'version',r.version);
 elsif p_op in ('session','finish') then
  select * into r from rb_starfall.runs where id=p_id and pilot=p_user for update;
  if not found then return '{"ok":false,"error":"unavailable"}';end if;
  if r.finished is not null then
   return jsonb_build_object('ok',true,'finished',true,'score',r.score,'wave',r.wave,'kills',r.kills,'won',r.won,'ticks',r.ticks);
  end if;
  if r.started<clock_timestamp()-interval '24 hours' then return '{"ok":false,"error":"expired"}';end if;
  if p_op='session' then return jsonb_build_object('ok',true,'id',r.id,'seed',r.seed,'ship',r.ship,'version',r.version);end if;
  if p_result is null or jsonb_typeof(p_result)<>'object' then return '{"ok":false,"error":"invalid_result"}';end if;
  sc:=(p_result->>'score')::integer;w:=(p_result->>'wave')::integer;k:=(p_result->>'kills')::integer;t:=(p_result->>'ticks')::integer;v:=(p_result->>'won')::boolean;
  if sc is null or w is null or k is null or t is null or v is null or sc not between 0 and 1000000 or w not between 1 and 6 or k not between 0 and 1000 or t not between 1 and 7201 or (v and w<>6) then return '{"ok":false,"error":"invalid_result"}';end if;
  if extract(epoch from clock_timestamp()-r.started)+1<t/60.0 then return '{"ok":false,"error":"too_fast"}';end if;
  update rb_starfall.runs set finished=clock_timestamp(),score=sc,wave=w,kills=k,won=v,ticks=t where id=r.id;
  return jsonb_build_object('ok',true,'finished',true,'score',sc,'wave',w,'kills',k,'won',v,'ticks',t);
 end if;
 return '{"ok":false,"error":"invalid_action"}';
end $$;
revoke all on function public.rb_starfall_ranked_v1(text,uuid,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.rb_starfall_ranked_v1(text,uuid,text,uuid,jsonb) to service_role;
commit;
