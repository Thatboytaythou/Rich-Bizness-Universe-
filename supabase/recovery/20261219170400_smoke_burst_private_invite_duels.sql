-- Optional unranked invite mode. Independent of legacy room, score, XP, and payment tables.
create schema if not exists rb_smoke_duel;
revoke all on schema rb_smoke_duel from public, anon, authenticated;

create table rb_smoke_duel.rooms (
  code text primary key check (code ~ '^[A-F0-9]{12}$'),
  host uuid not null,
  guest uuid check (guest <> host),
  made_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null default clock_timestamp()+interval '30 minutes',
  state jsonb not null
);
alter table rb_smoke_duel.rooms enable row level security;
revoke all on table rb_smoke_duel.rooms from public, anon, authenticated;
create index rb_smoke_duel_by_host on rb_smoke_duel.rooms (host,made_at desc);
create index rb_smoke_duel_expiry on rb_smoke_duel.rooms (expires_at);

create function rb_smoke_duel.new_player(f text,x numeric,t bigint) returns jsonb
language sql immutable set search_path=pg_catalog
as $$
select jsonb_build_object(
 'fighter',f,'pos',x,'hp',100,'meter',100,'meter_at',t,'seen',0,'busy',0,'dodge',0,'guard',0,'guard_at',0,
 'pressure',0,'block_at',0,'jump',0,'launch',0,'chain',0,'chain_at',0,'counter',0,'cast',null);
$$;

create function rb_smoke_duel.frame(f text,k text) returns jsonb
language sql immutable set search_path=pg_catalog
as $$
select case
 when k='light' then '{"lead":110,"rest":240,"reach":22,"damage":8,"cost":0,"role":"linear","pressure":16}'
 when k='heavy' then '{"lead":320,"rest":390,"reach":27,"damage":15,"cost":12,"role":"linear","pressure":33}'
 when k='technique' and f='cloud-prince' then '{"lead":230,"rest":400,"reach":33,"damage":14,"cost":18,"role":"sweep","pressure":30}'
 when k='technique' and f='mist-reaper' then '{"lead":185,"rest":350,"reach":38,"damage":16,"cost":16,"role":"rush","pressure":22}'
 when k='technique' and f='golden-smoke' then '{"lead":380,"rest":530,"reach":30,"damage":20,"cost":25,"role":"crush","pressure":63}'
 when k='technique' and f='storm-daughter' then '{"lead":215,"rest":410,"reach":29,"damage":16,"cost":20,"role":"rise","pressure":24}'
 when k='burst' and f='mist-reaper' then '{"lead":280,"rest":550,"reach":43,"damage":25,"cost":34,"role":"rush","pressure":46}'
 when k='burst' and f='golden-smoke' then '{"lead":470,"rest":590,"reach":31,"damage":32,"cost":46,"role":"crush","pressure":59}'
 when k='burst' then '{"lead":430,"rest":470,"reach":78,"damage":24,"cost":40,"role":"projectile","pressure":40}'
 else null end::jsonb;
$$;

create function rb_smoke_duel.energy(p jsonb,t bigint) returns integer
language sql immutable strict set search_path=pg_catalog
as $$
select least(100,(p->>'meter')::integer+greatest(0,((t-(p->>'meter_at')::bigint)/650)::integer));
$$;

create function rb_smoke_duel.event(s jsonb,i integer,k text,t bigint) returns jsonb
language sql immutable set search_path=pg_catalog
as $$
select s || jsonb_build_object('rev',(s->>'rev')::bigint+1,
 'event',jsonb_build_object('seat',i,'kind',k,'at',t));
$$;

-- Advance at most the two accepted casts, in deadline then sequence order.
create function rb_smoke_duel.advance(s jsonb,t bigint) returns jsonb
language plpgsql immutable set search_path=pg_catalog
as $$
declare i integer; j integer; c0 jsonb; c1 jsonb; c jsonb; p jsonb; q jsonb;
 due bigint; limit_at bigint; role text; k text; amount integer; hit_pressure integer;
 guarded boolean; perfect boolean; broken boolean; airborne boolean; target_up boolean; launch_hit boolean;
 dist numeric; idx integer; h0 integer; h1 integer;
begin
 if s->>'status'<>'duel' then return s; end if;
 limit_at:=(s->>'deadline')::bigint;
 for idx in 1..2 loop
  c0:=s#>'{a,0,cast}'; c1:=s#>'{a,1,cast}';
  if c0->>'due' is null or (c1->>'due' is not null and
     ((c1->>'due')::bigint,(c1->>'order')::bigint)<((c0->>'due')::bigint,(c0->>'order')::bigint)) then i:=1;c:=c1;else i:=0;c:=c0;end if;
  if c->>'due' is null then exit; end if;
  due:=(c->>'due')::bigint;
  if due>least(t,limit_at) then exit; end if;
  j:=1-i;p:=s->'a'->i;q:=s->'a'->j;
  p:=p || '{"cast":null}'::jsonb;
  role:=c->>'role'; k:=c->>'kind';dist:=abs((p->>'pos')::numeric-(q->>'pos')::numeric);
  airborne:=(p->>'jump')::bigint>due;
  target_up:=greatest((q->>'jump')::bigint,(q->>'launch')::bigint)>due;
  if dist>(c->>'reach')::numeric or
     ((q->>'dodge')::bigint>due and role not in ('sweep','crush')) or
     (target_up and not airborne and k='light') or
     ((q->>'launch')::bigint>due and not airborne and k<>'burst' and role<>'rise') then
   s:=jsonb_set(s,array['a',i::text],p||'{"chain":0}'::jsonb);
   s:=rb_smoke_duel.event(s,j,case when (q->>'dodge')::bigint>due and role not in ('sweep','crush') then 'evade' else 'miss' end,due);
   continue;
  end if;
  if role='rush' then p:=p||jsonb_build_object('pos',(q->>'pos')::numeric+(case when i=0 then -10 else 10 end));end if;
  guarded:=(q->>'guard')::bigint>due and (q->>'launch')::bigint<=due;
  perfect:=guarded and due-(q->>'guard_at')::bigint<=205;
  hit_pressure:=0; broken:=false;
  if guarded and not perfect then
   hit_pressure:=case when due-(q->>'block_at')::bigint>1800 then 0 else (q->>'pressure')::integer end+(c->>'pressure')::integer;
   broken:=hit_pressure>=100;
   q:=q||jsonb_build_object('pressure',case when broken then 0 else hit_pressure end,'block_at',due);
  end if;
  if perfect then q:=q||jsonb_build_object('counter',due+950);end if;
  amount:=greatest(1,round((c->>'damage')::integer*(case when perfect then .12 when guarded and not broken then .28 else 1 end)));
  launch_hit:=(role='rise' or (c->>'launcher')::boolean) and not guarded and (q->>'launch')::bigint<=due;
  if launch_hit then q:=q||jsonb_build_object('launch',due+1200);end if;
  if not guarded or broken then
   q:=q||jsonb_build_object('cast',null,'busy',greatest((q->>'busy')::bigint,due+(case when broken then 550 else 160 end)),
      'guard',0,'chain',0);
   if airborne and (q->>'launch')::bigint>due and not launch_hit then amount:=amount+4;end if;
  end if;
  q:=q||jsonb_build_object('hp',greatest(0,(q->>'hp')::integer-amount));
  p:=p||jsonb_build_object('chain',case when k='light' and not guarded then least(2,case when (p->>'chain_at')::bigint>due then (p->>'chain')::integer+1 else 1 end) else 0 end,'chain_at',due+1050);
  s:=jsonb_set(jsonb_set(s,array['a',i::text],p),array['a',j::text],q);
  s:=rb_smoke_duel.event(s,case when perfect or guarded and not broken then j else i end,
      case when broken then 'guard-break' when perfect then 'perfect' when guarded then 'block' when launch_hit then 'launch' when airborne and target_up then 'air-hit' else 'hit' end,due);
  if (q->>'hp')::integer<=0 then return s||jsonb_build_object('status','complete','winner',i);end if;
 end loop;
 if t>=limit_at then
  h0:=(s#>>'{a,0,hp}')::integer;h1:=(s#>>'{a,1,hp}')::integer;
  s:=s||jsonb_build_object('status','complete','winner',case when h0=h1 then -1 when h0>h1 then 0 else 1 end);
 end if;
 return s;
end $$;

-- One actor, one accepted sequence number, one authoritative hit result.
create function rb_smoke_duel.command(s jsonb,i integer,k text,n integer,t bigint) returns jsonb
language plpgsql immutable set search_path=pg_catalog
as $$
declare p jsonb; q jsonb; frame jsonb; j integer:=1-i; x numeric; y numeric; z numeric;
 cost integer:=0; gap integer:=0; elapsed integer; regen bigint; launch_attack boolean:=false;
begin
 if s->>'status'<>'duel' or t<(s->>'start')::bigint or t>=(s->>'deadline')::bigint then return s;end if;
 p:=s->'a'->i;q:=s->'a'->j;
 if n is null or n<>(p->>'seen')::integer+1 or n>1000000 or
   greatest((p->>'busy')::bigint,(p->>'launch')::bigint)>t then return s;end if;
 x:=(p->>'pos')::numeric;y:=(q->>'pos')::numeric;z:=x;
 elapsed:=rb_smoke_duel.energy(p,t);
 regen:= (p->>'meter_at')::bigint;
 regen:=case when elapsed=100 then t else greatest(regen, t-((t-regen)%650)) end;
 frame:=rb_smoke_duel.frame(p->>'fighter',k);
 if frame is not null then cost:=(frame->>'cost')::integer;
 elsif k='left' then z:=x-7;gap:=115;
 elsif k='right' then z:=x+7;gap:=115;
 elsif k='dash' then z:=x+(case when i=0 then 14 else -14 end);gap:=190;cost:=8;
 elsif k='backstep' then z:=x+(case when i=0 then -13 else 13 end);gap:=260;cost:=5;
 elsif k='sidestep' then cost:=10;gap:=440;
 elsif k='jump' then if (p->>'jump')::bigint>t then return s;end if;gap:=105;
 elsif k='guard' then if (p->>'guard_at')::bigint+810>t then return s;end if;gap:=115;
 else return s;
 end if;
 if elapsed<cost then return s;end if;
 p:=p||jsonb_build_object('seen',n,'meter',elapsed-cost,'meter_at',regen);
 if frame is not null then
  launch_attack:=k='heavy' and (p->>'chain')::integer=2 and (p->>'chain_at')::bigint>t;
  if k='heavy' and (p->>'counter')::bigint>t then
   frame:=frame||jsonb_build_object('lead',145,'damage',22,'reach',31);p:=p||'{"counter":0}'::jsonb;
  elsif k='heavy' and launch_attack then frame:=frame||'{"lead":235,"rest":220}'::jsonb;
  end if;
  p:=p||jsonb_build_object('guard',0,'cast',frame||jsonb_build_object('kind',k,'launcher',launch_attack,
    'due',t+(frame->>'lead')::integer,'order',(s->>'rev')::bigint+1),'busy',t+(frame->>'lead')::integer+(frame->>'rest')::integer);
 else
  z:=case when i=0 then least(y-8,greatest(12,z)) else greatest(y+8,least(88,z)) end;
  p:=p||jsonb_build_object('pos',z,'busy',t+gap);
  if k='sidestep' then p:=p||jsonb_build_object('dodge',t+355,'guard',0);end if;
  if k in ('dash','backstep','jump') then p:=p||'{"guard":0}'::jsonb;end if;
  if k='jump' then p:=p||jsonb_build_object('jump',t+610);end if;
  if k='guard' then p:=p||jsonb_build_object('guard',t+570,'guard_at',t);end if;
 end if;
 return rb_smoke_duel.event(jsonb_set(s,array['a',i::text],p),i,case when frame is not null then 'windup' else k end,t);
end $$;

create function public.rb_smoke_duel_invite_v1(
 p_op text,p_code text default null,p_fighter text default null,p_action text default null,p_seq integer default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog
as $$
declare who uuid:=auth.uid(); rt rb_smoke_duel.rooms%rowtype; code_arg text; chosen text; s jsonb; old jsonb;
 t bigint; seat integer; idx integer; q jsonb; view_a jsonb:='[]'::jsonb;
 unavailable constant jsonb:='{"ok":false,"reason":"unavailable"}';
begin
 if who is null or coalesce((auth.jwt()->>'is_anonymous')='true',false) then return '{"ok":false,"reason":"sign-in"}';end if;
 if p_op is null or p_op not in ('ready','create','join','state','move','forfeit') then return unavailable;end if;
 if p_op='ready' then return '{"ok":true,"ready":true}';end if;
 chosen:=case when p_fighter in ('cloud-prince','mist-reaper','golden-smoke','storm-daughter') then p_fighter else null end;
 if p_op in ('create','join') and chosen is null then return '{"ok":false,"reason":"fighter"}';end if;
 t:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 if p_op='create' then
  perform pg_advisory_xact_lock(hashtextextended(who::text,82119011));
  -- A retry after a lost create response returns the same still-open seat.
  select * into rt from rb_smoke_duel.rooms as r
    where r.host=who and r.guest is null and r.state->>'status'='waiting' and r.expires_at>clock_timestamp()
    order by r.made_at desc limit 1 for update;
  if rt.code is null then
  if (select count(*) from rb_smoke_duel.rooms as q1 where q1.host=who and q1.made_at>clock_timestamp()-interval '30 minutes')>=8 then
   return '{"ok":false,"reason":"limit"}';
  end if;
  delete from rb_smoke_duel.rooms as gone where gone.code in
     (select stale.code from rb_smoke_duel.rooms as stale where stale.expires_at<clock_timestamp()-interval '1 day'
       order by stale.expires_at limit 20 for update skip locked);
  for idx in 1..5 loop
   code_arg:=upper(left(replace(gen_random_uuid()::text,'-',''),12));
   insert into rb_smoke_duel.rooms(code,host,state)
    values(code_arg,who,jsonb_build_object('status','waiting','rev',0,'a',jsonb_build_array(rb_smoke_duel.new_player(chosen,26,t),null)))
    on conflict do nothing returning * into rt;
   exit when found;
  end loop;
  if rt.code is null then return unavailable;end if;
  end if;
 else
  if p_code is null or length(p_code)>32 then return unavailable;end if;
  code_arg:=regexp_replace(upper(p_code),'[[:space:]\-]','','g');
  if code_arg !~ '^[A-F0-9]{12}$' then return unavailable;end if;
  select * into rt from rb_smoke_duel.rooms as r
     where r.code=code_arg and r.expires_at>clock_timestamp()
       and (r.host=who or r.guest=who or (p_op='join' and r.guest is null and r.state->>'status'='waiting'))
     for update;
  if not found then return unavailable;end if;
  t:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 end if;
 if p_op='join' and rt.guest is null and rt.host<>who then
  rt.guest:=who;
  rt.state:=jsonb_set(rt.state,'{a,1}',rb_smoke_duel.new_player(chosen,74,t+2800))
    ||jsonb_build_object('start',t+2800,'deadline',t+92800,'status','duel','rev',1);
  update rb_smoke_duel.rooms as r set guest=rt.guest,state=rt.state,expires_at=clock_timestamp()+interval '30 minutes' where r.code=rt.code;
 end if;
 if rt.host=who then seat:=0;elsif rt.guest=who then seat:=1;else return unavailable;end if;
 old:=rt.state;
 s:=rb_smoke_duel.advance(old,t);
 if p_op='move' then s:=rb_smoke_duel.command(s,seat,p_action,p_seq,t);
 elsif p_op='forfeit' and s->>'status' in ('waiting','duel') then
  s:=rb_smoke_duel.event(s,seat,'forfeit',t)||jsonb_build_object('status','complete','winner',case when rt.guest is null then -1 else 1-seat end);
 end if;
 if s<>old then update rb_smoke_duel.rooms as r set state=s where r.code=rt.code;end if;
 for idx in 0..1 loop
  q:=s->'a'->idx;
  if q->>'fighter' is null then view_a:=view_a||'[null]'::jsonb;
  else view_a:=view_a||jsonb_build_array(jsonb_build_object(
   'fighter',q->'fighter','pos',q->'pos','hp',q->'hp','meter',rb_smoke_duel.energy(q,t),
   'guard',(q->>'guard')::bigint>t,'dodge',(q->>'dodge')::bigint>t,
   'air',greatest((q->>'jump')::bigint,(q->>'launch')::bigint)>t,
   'pose',q#>'{cast,kind}','busy',greatest((q->>'busy')::bigint,(q->>'launch')::bigint)>t));
  end if;
 end loop;
 return jsonb_build_object('ok',true,'code',rt.code,'seat',seat,'seq',s->'a'->seat->'seen','rev',s->'rev',
   'status',s->'status','start',s->'start','deadline',s->'deadline','winner',s->'winner','event',s->'event','now',t,'actors',view_a);
end $$;

revoke all on all functions in schema rb_smoke_duel from public, anon, authenticated;
revoke all on function public.rb_smoke_duel_invite_v1(text,text,text,text,integer) from public, anon, authenticated;
grant execute on function public.rb_smoke_duel_invite_v1(text,text,text,text,integer) to authenticated;
