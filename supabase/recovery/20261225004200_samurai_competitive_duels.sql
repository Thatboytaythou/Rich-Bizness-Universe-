-- Opt-in server-owned Rift Trial; separate from casual peer-simulated standings.
-- Only original public/private match seats may play. No XP, cash or payouts.
begin;
create table if not exists rb_samurai_net.competitive_duels (
 match_id uuid primary key references rb_samurai_net.matches(id) on delete cascade,
 host_id uuid not null, guest_id uuid not null check(host_id<>guest_id),
 joined boolean[] not null default array[false,false], fighter text[] not null default array['original','rival'], school text[] not null default array['fire','water'],
 created_at timestamptz not null default clock_timestamp(), started_at timestamptz, tick integer not null default 0,
 phase text not null default 'waiting' check(phase in ('waiting','live','done','abandoned')),
 x integer[] not null default array[140,244], hp integer[] not null default array[100,100], aura integer[] not null default array[35,35],
 axis integer[] not null default array[0,0], guard_lane integer[] not null default array[0,0],
 seq integer[] not null default array[0,0], lease integer[] not null default array[0,0],
 seen integer[] not null default array[0,0], request_at timestamptz[] not null default array[null::timestamptz,null::timestamptz],
 jumped integer[] not null default array[0,0], dash integer[] not null default array[0,0],
 busy integer[] not null default array[0,0], stun integer[] not null default array[0,0],
 attack text[] not null default array['none','none'], contact integer[] not null default array[0,0],
 pose text[] not null default array['idle','idle'], pose_until integer[] not null default array[0,0],
 inputs integer[] not null default array[0,0], hits integer[] not null default array[0,0],
 event_id integer not null default 0, events jsonb not null default '[]'::jsonb,
 outcome text, counted boolean not null default false
);
create table if not exists rb_samurai_net.competitive_players (
 user_id uuid primary key,
 alias text not null unique default ('TRIAL-'||upper(replace(gen_random_uuid()::text,'-',''))),
 wins integer not null default 0 check(wins>=0), losses integer not null default 0 check(losses>=0), draws integer not null default 0 check(draws>=0)
);
create table if not exists rb_samurai_net.competitive_receipts (
 match_id uuid primary key, host_id uuid not null, guest_id uuid not null check(host_id<>guest_id),
 tick integer not null check(tick between 0 and 900), host_hp integer not null check(host_hp between 0 and 100), guest_hp integer not null check(guest_hp between 0 and 100),
 outcome text not null check(outcome in ('host','guest','draw','abandoned')), counted boolean not null, day date not null,
 recorded_at timestamptz not null default clock_timestamp()
);
create unique index if not exists samurai_competitive_pair_day_idx
 on rb_samurai_net.competitive_receipts(least(host_id,guest_id),greatest(host_id,guest_id),day) where counted;
alter table rb_samurai_net.competitive_duels enable row level security;
alter table rb_samurai_net.competitive_players enable row level security;
alter table rb_samurai_net.competitive_receipts enable row level security;
revoke all on rb_samurai_net.competitive_duels,rb_samurai_net.competitive_players,rb_samurai_net.competitive_receipts from public,anon,authenticated;

-- Server derives position, hit timing, lane, energy, HP, time and winner.
-- Clients send only intent and a monotonically increasing per-seat sequence.
create or replace function public.rb_samurai_competitive(
 p_action text, p_match uuid default null, p_seq integer default null, p_axis integer default null,
 p_guard integer default null, p_move text default null, p_fighter text default null, p_school text default null
) returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 u uuid:=auth.uid(); m rb_samurai_net.matches%rowtype; d rb_samurai_net.competitive_duels%rowtype;
 ts timestamptz; target integer; i integer; j integer; idx integer; move_name text; reach integer; damage integer; lane integer; lift integer;
 damage_taken integer[]; hit_side boolean[]; blocked boolean; height integer[]; dx integer[]; oldx integer[]; oldhp integer[];
 status text:='ok'; accepted boolean:=false; fresh_join boolean:=false; readonly_join boolean:=false; day date; receipt_created boolean; out jsonb;
begin
 if u is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then return jsonb_build_object('error','signin_required'); end if;
 if p_action='board' then
  select jsonb_build_object('standings',coalesce((select jsonb_agg(to_jsonb(b)) from (
   select alias,wins,losses,draws,wins::bigint*3+draws as points,user_id=u as mine from rb_samurai_net.competitive_players
   where wins+losses+draws>0 order by wins::bigint*3+draws desc,wins desc,losses,alias limit 50) b),'[]'::jsonb)) into out;
  return out;
 end if;
 if p_action is null or p_action not in ('join','input') or p_match is null then return jsonb_build_object('error','invalid_action'); end if;
 if p_action='join' and (p_fighter is null or p_fighter not in ('original','rival','style:flash','style:iron','style:comet','element:earth','element:water','element:air','element:fire','element:light','element:dark','element:necromancer','element:summoner') or p_school is null or p_school not in ('earth','water','air','fire','light','dark','necromancer','summoner') or p_seq is not null or p_axis is not null or p_guard is not null or p_move is not null) then return jsonb_build_object('error','invalid_build'); end if;
 if p_action='input' and (p_seq is null or p_seq<1 or p_seq>10000000 or p_axis is null or p_axis not between -1 and 1 or p_guard is null or p_guard not between 0 and 2 or p_move is null or p_move not in ('none','quick','heavy','low-strike','low-kick','jump','dash','special','ultimate') or p_fighter is not null or p_school is not null) then return jsonb_build_object('error','invalid_input'); end if;
 -- Existing joined seats receive a read-only recovery snapshot, without row
 -- locks, heartbeat, sequence, sim advance or write amplification by rejoin.
 select * into m from rb_samurai_net.matches where id=p_match and guest_id is not null and expires_at>clock_timestamp() and (host_id=u or guest_id=u);
 if not found then return jsonb_build_object('error','unavailable'); end if;
 idx:=case when m.host_id=u then 1 else 2 end;
 if p_action='join' then
  select * into d from rb_samurai_net.competitive_duels where match_id=m.id and host_id=m.host_id and guest_id=m.guest_id;
  readonly_join:=found and d.joined[idx];
 end if;
 if not readonly_join then
  -- Mutating requests lock the canonical room first and recheck admission.
  select * into m from rb_samurai_net.matches where id=p_match and guest_id is not null and expires_at>clock_timestamp() and (host_id=u or guest_id=u) for update;
  if not found then return jsonb_build_object('error','unavailable'); end if;
  if p_action='join' then
   insert into rb_samurai_net.competitive_duels(match_id,host_id,guest_id) values(m.id,m.host_id,m.guest_id) on conflict(match_id) do nothing;
  end if;
  select * into d from rb_samurai_net.competitive_duels where match_id=m.id and host_id=m.host_id and guest_id=m.guest_id for update;
  if not found then return jsonb_build_object('error','unavailable'); end if;
 end if;
 ts:=clock_timestamp();
 if p_action='join' and not d.joined[idx] and d.phase='waiting' then
  fresh_join:=true;d.joined[idx]:=true;d.fighter[idx]:=p_fighter;d.school[idx]:=p_school;
  if d.joined[1] and d.joined[2] then
   d.started_at:=ts+interval '2 seconds';d.phase:='live';d.seen:=array[0,0];
  end if;
 end if;
 if not d.joined[idx] then return jsonb_build_object('error','not_joined'); end if;
 -- Early duplicate / rate checks don't refresh heartbeat or advance state.
 if p_action='input' then
  if p_seq<>d.seq[idx]+1 then status:='stale';
  elsif d.request_at[idx] is not null and ts<d.request_at[idx]+interval '150 milliseconds' then status:='rate_limited';
  else accepted:=true;d.request_at[idx]:=ts;d.seq[idx]:=p_seq; end if;
 end if;
 -- A join/reload returns saved progress and cannot submit another seat's inputs.
 -- Server clock determines all discrete 100ms simulation steps.
 if d.phase='live' and accepted then
  target:=greatest(0,least(900,floor(extract(epoch from ts-d.started_at)*10)::integer));
  while d.tick<target and d.phase='live' loop
   d.tick:=d.tick+1;
   -- A gone client cannot keep holding movement/guard. A disconnected trial is
   -- abandoned rather than handed to a farmless opponent for ranking points.
   if d.tick>=100 and (d.tick-d.seen[1]>100 or d.tick-d.seen[2]>100) then
    d.phase:='abandoned';d.outcome:='abandoned';exit;
   end if;
   oldx:=d.x;oldhp:=d.hp;dx:=array[0,0];height:=array[0,0];damage_taken:=array[0,0];hit_side:=array[false,false];
   for i in 1..2 loop
    if d.lease[i]<d.tick then d.axis[i]:=0;d.guard_lane[i]:=0; end if;
    if d.jumped[i]>d.tick then height[i]:=1; end if;
    if d.stun[i]<=d.tick and d.contact[i]<=d.tick and d.guard_lane[i]=0 and d.busy[i]<=d.tick then
     dx[i]:=d.axis[i]*9;
    elsif d.dash[i]>d.tick and d.stun[i]<=d.tick then
     dx[i]:=d.axis[i]*17;
    end if;
    d.x[i]:=greatest(16,least(368,oldx[i]+dx[i]));
   end loop;
   -- Solid body separation; no attack direction/range is supplied by clients.
   if d.x[2]-d.x[1]<23 then
    d.x[1]:=greatest(16,least(345,(d.x[1]+d.x[2]-23)/2));d.x[2]:=d.x[1]+23;
   end if;
   for i in 1..2 loop
    j:=3-i;
    if d.attack[i]='none' or d.contact[i]<>d.tick then continue; end if;
    move_name:=d.attack[i];d.attack[i]:='none';
    if d.stun[i]>d.tick then continue; end if;
    reach:=case move_name when 'quick' then 43 when 'heavy' then 51 when 'low-strike' then 39 when 'low-kick' then 48 when 'ultimate' then 132 else case d.school[i] when 'air' then 112 when 'water' then 100 when 'light' then 116 when 'fire' then 90 when 'earth' then 76 when 'dark' then 96 when 'necromancer' then 87 else 104 end end;
    damage:=case move_name when 'quick' then 7 when 'heavy' then 13 when 'low-strike' then 8 when 'low-kick' then 11 when 'ultimate' then 27 else case d.school[i] when 'earth' then 19 when 'fire' then 18 when 'dark' then 17 when 'water' then 16 when 'necromancer' then 18 else 15 end end;
    lane:=case when move_name in ('low-strike','low-kick') then 2 when move_name in ('special','ultimate') and d.school[i] in ('earth','water','necromancer') then 2 else 1 end;
    if abs(d.x[i]-d.x[j])>reach or (lane=2 and height[j]>0) or (lane=1 and height[i]<>height[j] and move_name not in ('special','ultimate')) then
     d.event_id:=d.event_id+1;d.events:=d.events||jsonb_build_array(jsonb_build_object('id',d.event_id,'tick',d.tick,'side',i-1,'move',move_name,'damage',0,'kind','miss','school',d.school[i]));
     continue;
    end if;
    blocked:=d.guard_lane[j]=lane and d.stun[j]<=d.tick;
    damage_taken[j]:=damage_taken[j]+case when blocked then greatest(1,damage/5) else damage end;
    if not blocked then hit_side[j]:=true;d.hits[i]:=d.hits[i]+1;d.aura[i]:=least(100,d.aura[i]+8);else d.aura[j]:=least(100,d.aura[j]+5); end if;
    d.event_id:=d.event_id+1;
    d.events:=d.events||jsonb_build_array(jsonb_build_object('id',d.event_id,'tick',d.tick,'side',i-1,'move',move_name,'damage',case when blocked then greatest(1,damage/5) else damage end,'kind',case when blocked then 'guard' else 'hit' end,'school',d.school[i]));
   end loop;
   for i in 1..2 loop
    if damage_taken[i]>0 then d.hp[i]:=greatest(0,oldhp[i]-damage_taken[i]); end if;
    if hit_side[i] then
     d.stun[i]:=greatest(d.stun[i],d.tick+2);d.attack[i]:='none';d.pose[i]:='hit';d.pose_until[i]:=d.tick+3;
     d.x[i]:=greatest(16,least(368,d.x[i]+case when i=1 then -7 else 7 end));d.aura[i]:=least(100,d.aura[i]+3);
    end if;
   end loop;
   while jsonb_array_length(d.events)>12 loop d.events:=d.events-0; end loop;
   if d.hp[1]<=0 or d.hp[2]<=0 or d.tick>=900 then
    d.phase:='done';d.outcome:=case when d.hp[1]=d.hp[2] then 'draw' when d.hp[1]>d.hp[2] then 'host' else 'guest' end;
   end if;
  end loop;
 end if;
 if accepted and d.phase='live' and ts>=d.started_at then
  d.seen[idx]:=d.tick;d.axis[idx]:=p_axis;d.lease[idx]:=d.tick+5;
  d.guard_lane[idx]:=case when d.stun[idx]<=d.tick and d.busy[idx]<=d.tick then p_guard else 0 end;
  if p_move<>'none' and d.busy[idx]<=d.tick and d.stun[idx]<=d.tick and p_guard=0 then
   if p_move='jump' and d.jumped[idx]<=d.tick then
    d.jumped[idx]:=d.tick+7;d.busy[idx]:=d.tick+2;d.pose[idx]:='jump';d.pose_until[idx]:=d.tick+7;d.inputs[idx]:=d.inputs[idx]+1;
   elsif p_move='dash' and p_axis<>0 then
    d.dash[idx]:=d.tick+3;d.busy[idx]:=d.tick+5;d.pose[idx]:='dash';d.pose_until[idx]:=d.tick+3;d.inputs[idx]:=d.inputs[idx]+1;
   elsif p_move in ('quick','heavy','low-strike','low-kick','special','ultimate') and (p_move not in ('special','ultimate') or d.aura[idx]>=case when p_move='ultimate' then 60 else 25 end) then
    d.attack[idx]:=p_move;d.contact[idx]:=d.tick+case when p_move in ('quick','low-strike') then 2 when p_move='ultimate' then 5 else 3 end;
    d.busy[idx]:=d.contact[idx]+case when p_move in ('quick','low-strike') then 2 when p_move='ultimate' then 7 else 4 end;
    d.pose[idx]:=case when p_move='ultimate' then 'special' else p_move end;d.pose_until[idx]:=d.busy[idx];d.inputs[idx]:=d.inputs[idx]+1;
    if p_move in ('special','ultimate') then d.aura[idx]:=d.aura[idx]-case when p_move='ultimate' then 60 else 25 end;end if;
   end if;
  end if;
 elsif accepted and d.phase='waiting' then
  null; -- no pre-start actions, no client movement before mutual opt-in
 end if;
 if accepted and d.phase in ('done','abandoned') and not exists(select 1 from rb_samurai_net.competitive_receipts where match_id=d.match_id) then
  perform pg_advisory_xact_lock(hashtextextended(least(d.host_id,d.guest_id)::text||greatest(d.host_id,d.guest_id)::text,20846));
  day:=(ts at time zone 'UTC')::date;
  -- Public one-per-pair/day with both sides actually landing a hit. No idle
  -- or abandoned fight counts; still not protection against deliberate collusion.
  d.counted:=d.phase='done' and m.queue_kind='public' and d.tick>=80 and d.hits[1]>0 and d.hits[2]>0 and not exists(select 1 from rb_samurai_net.competitive_receipts r where r.counted and least(r.host_id,r.guest_id)=least(d.host_id,d.guest_id) and greatest(r.host_id,r.guest_id)=greatest(d.host_id,d.guest_id) and r.day=(ts at time zone 'UTC')::date);
  insert into rb_samurai_net.competitive_receipts(match_id,host_id,guest_id,tick,host_hp,guest_hp,outcome,counted,day) values(d.match_id,d.host_id,d.guest_id,d.tick,d.hp[1],d.hp[2],d.outcome,d.counted,day) on conflict do nothing returning true into receipt_created;
  if receipt_created and d.counted then
   insert into rb_samurai_net.competitive_players(user_id) values(least(d.host_id,d.guest_id)),(greatest(d.host_id,d.guest_id)) on conflict do nothing;
   perform 1 from rb_samurai_net.competitive_players where user_id in (d.host_id,d.guest_id) order by user_id for update;
   update rb_samurai_net.competitive_players set wins=wins+case when (d.outcome='host' and user_id=d.host_id) or (d.outcome='guest' and user_id=d.guest_id) then 1 else 0 end,
    losses=losses+case when (d.outcome='host' and user_id=d.guest_id) or (d.outcome='guest' and user_id=d.host_id) then 1 else 0 end,draws=draws+case when d.outcome='draw' then 1 else 0 end where user_id in(d.host_id,d.guest_id);
  end if;
 end if;
 if accepted or fresh_join then
 update rb_samurai_net.competitive_duels x set joined=d.joined,fighter=d.fighter,school=d.school,started_at=d.started_at,tick=d.tick,phase=d.phase,x=d.x,hp=d.hp,aura=d.aura,axis=d.axis,guard_lane=d.guard_lane,seq=d.seq,lease=d.lease,seen=d.seen,request_at=d.request_at,jumped=d.jumped,dash=d.dash,busy=d.busy,stun=d.stun,attack=d.attack,contact=d.contact,pose=d.pose,pose_until=d.pose_until,inputs=d.inputs,hits=d.hits,event_id=d.event_id,events=d.events,outcome=d.outcome,counted=d.counted where x.match_id=d.match_id;
 end if;
 select jsonb_build_object('status',status,'phase',d.phase,'seat',idx-1,'tick',d.tick,'remaining',greatest(0,90-d.tick/10),'countdown',case when d.started_at is null then 0 else greatest(0,ceil(extract(epoch from d.started_at-ts))::integer) end,
 'ack',d.seq[idx],'joined',to_jsonb(d.joined),'outcome',d.outcome,'counted',d.counted,'events',d.events,
 'fighters',(select jsonb_agg(jsonb_build_object('id',d.fighter[s],'school',d.school[s],'x',d.x[s],'hp',d.hp[s],'aura',d.aura[s],
 'y',case when d.jumped[s]>d.tick then greatest(0,round(50*sin(pi()*(7-(d.jumped[s]-d.tick))/7.0)))::integer else 0 end,
 'pose',case when d.hp[s]=0 then 'knockdown' when d.pose_until[s]>d.tick then d.pose[s] when d.guard_lane[s]=1 then 'guard' when d.guard_lane[s]=2 then 'guard-low' when d.jumped[s]>d.tick then 'jump' when d.axis[s]<>0 and d.busy[s]<=d.tick then 'walk' else 'idle' end) order by s) from generate_series(1,2) s)) into out;
 return out;
end;
$fn$;
revoke all on function public.rb_samurai_competitive(text,uuid,integer,integer,integer,text,text,text) from public,anon;
grant execute on function public.rb_samurai_competitive(text,uuid,integer,integer,integer,text,text,text) to authenticated;
commit;
