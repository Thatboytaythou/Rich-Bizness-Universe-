-- Game 9 ranked arena: isolated normalized combat, no campaign/financial writes.
begin;
create table if not exists rb_evolution_online.ranked_rating(
 user_id uuid primary key references auth.users(id) on delete cascade,
 tag text unique not null default ('Trainer-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12))),
 rating int not null default 1000 check(rating between 100 and 3000),
 wins int not null default 0, losses int not null default 0, draws int not null default 0
);
create table if not exists rb_evolution_online.ranked_queue(
 user_id uuid primary key references auth.users(id) on delete cascade,
 team jsonb not null, queued_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null default clock_timestamp()+interval '15 seconds'
);
create table if not exists rb_evolution_online.ranked_matches(
 code text primary key check(code~'^[A-F0-9]{16}$'),
 host uuid not null references auth.users(id) on delete cascade,
 guest uuid not null references auth.users(id) on delete cascade check(host<>guest),
 created_at timestamptz not null default clock_timestamp(),
 state jsonb not null, settled boolean not null default false,
 rating_change int[] default null
);
alter table rb_evolution_online.ranked_rating enable row level security;
alter table rb_evolution_online.ranked_queue enable row level security;
alter table rb_evolution_online.ranked_matches enable row level security;
revoke all on rb_evolution_online.ranked_rating, rb_evolution_online.ranked_queue, rb_evolution_online.ranked_matches from public,anon,authenticated;
create index if not exists evo_rank_queue_expiry on rb_evolution_online.ranked_queue(expires_at,queued_at);
create index if not exists evo_ranked_host on rb_evolution_online.ranked_matches(host,created_at desc);
create index if not exists evo_ranked_guest on rb_evolution_online.ranked_matches(guest,created_at desc);
create index if not exists evo_ranked_ladder on rb_evolution_online.ranked_rating(rating desc,wins desc,tag);

create or replace function rb_evolution_online.ranked(p_op text,p_code text default null,p_team text[] default null,p_move text default null,p_revision integer default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare uid uuid:=auth.uid(); c text:=upper(trim(coalesce(p_code,'')));
 r rb_evolution_online.ranked_matches%rowtype; q rb_evolution_online.ranked_queue%rowtype;
 rival rb_evolution_online.ranked_queue%rowtype;
 me rb_evolution_online.ranked_rating%rowtype;
 hr int; gr int; delta int; score numeric; s jsonb; seat int; t bigint; team jsonb;
 own_delta int; ladder jsonb;
begin
 if uid is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then return '{"ok":false,"reason":"sign-in"}';end if;
 if p_op='health' then return '{"ok":true,"ready":true}';end if;
 if p_op is null or p_op not in ('create','resume','state','move','leave','cancel','ladder') then return '{"ok":false,"reason":"invalid"}';end if;
 if p_op='ladder' then
  select coalesce(jsonb_agg(to_jsonb(x) order by x.rating desc,x.wins desc,x.tag),'[]'::jsonb) into ladder from
   (select tag,rating,wins,losses,draws from rb_evolution_online.ranked_rating where wins+losses+draws>0 order by rating desc,wins desc,tag limit 20) x;
  select * into me from rb_evolution_online.ranked_rating where user_id=uid;
  return jsonb_build_object('ok',true,'ladder',ladder,'rating',coalesce(me.rating,1000),'tag',me.tag,'wins',coalesce(me.wins,0),'losses',coalesce(me.losses,0),'draws',coalesce(me.draws,0));
 end if;
 -- Queue matchmaking is serialized, room commands only lock the room row.
 if p_op in ('create','resume','cancel') or (p_op='state' and c='') then
  perform pg_advisory_xact_lock(596330021);
  select * into r from rb_evolution_online.ranked_matches where (host=uid or guest=uid) and state->>'status'='playing' order by created_at desc limit 1 for update;
  if not found and p_op in ('resume','state') then
   -- Restore a just-finished result on a device without the room code.
   select * into r from rb_evolution_online.ranked_matches where (host=uid or guest=uid) and created_at>clock_timestamp()-interval '2 minutes' order by created_at desc limit 1 for update;
   if found and r.state->>'status'='complete' and exists(select 1 from rb_evolution_online.ranked_queue where user_id=uid) then r.code:=null;end if;
  end if;
  if r.code is null then
   if p_op='cancel' then delete from rb_evolution_online.ranked_queue where user_id=uid;return '{"ok":true,"queued":false}';end if;
   delete from rb_evolution_online.ranked_queue where expires_at<=clock_timestamp();
   select * into q from rb_evolution_online.ranked_queue where user_id=uid for update;
   if p_op='create' then
    team:=rb_evolution_online.make_team(p_team);if team is null then return '{"ok":false,"reason":"invalid-team"}';end if;
    insert into rb_evolution_online.ranked_rating(user_id) values(uid) on conflict(user_id) do nothing;
    insert into rb_evolution_online.ranked_queue(user_id,team) values(uid,team)
     on conflict(user_id) do update set team=excluded.team,expires_at=clock_timestamp()+interval '15 seconds' returning * into q;
   elsif q.user_id is null then return '{"ok":false,"reason":"unavailable"}';
   else update rb_evolution_online.ranked_queue set expires_at=clock_timestamp()+interval '15 seconds' where user_id=uid;end if;
   select * into me from rb_evolution_online.ranked_rating where user_id=uid;
   select v.* into rival from rb_evolution_online.ranked_queue v join rb_evolution_online.ranked_rating rt on rt.user_id=v.user_id
    where v.user_id<>uid and v.expires_at>clock_timestamp()
    and abs(rt.rating-me.rating)<=least(600,150+floor(extract(epoch from clock_timestamp()-least(v.queued_at,q.queued_at))/15)*75)
    and not exists(select 1 from rb_evolution_online.ranked_matches m where m.created_at>clock_timestamp()-interval '2 minutes' and ((m.host=uid and m.guest=v.user_id) or (m.guest=uid and m.host=v.user_id)))
    order by abs(rt.rating-me.rating),v.queued_at,v.user_id limit 1 for update of v;
   if not found then return jsonb_build_object('ok',true,'queued',true,'rating',me.rating,'tag',me.tag);end if;
   t:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
   s:=jsonb_build_object('ranked',true,'status','playing','rev',1,'turn',floor(random()*2)::int,'teams',jsonb_build_array(rival.team,q.team),'active',jsonb_build_array(0,0),'focus',jsonb_build_array(3,3),'winner',null,'last',null,'deadline',t+30000);
   loop c:=upper(substr(replace(gen_random_uuid()::text,'-',''),1,16));insert into rb_evolution_online.ranked_matches(code,host,guest,state) values(c,rival.user_id,uid,s) on conflict(code) do nothing returning * into r;exit when found;end loop;
   delete from rb_evolution_online.ranked_queue where user_id in (uid,rival.user_id);
  end if;
 elsif c~'^[A-F0-9]{16}$' then
  select * into r from rb_evolution_online.ranked_matches where code=c and (host=uid or guest=uid) for update;
 end if;
 if r.code is null or (uid<>r.host and uid<>r.guest) then return '{"ok":false,"reason":"unavailable"}';end if;
 seat:=case when r.host=uid then 0 else 1 end;
 t:=floor(extract(epoch from clock_timestamp())*1000)::bigint;s:=rb_evolution_online.timeout(r.state,t);
 if p_op='move' and p_revision=(s->>'rev')::int then s:=rb_evolution_online.act(s,seat,p_move,t);
 elsif p_op='leave' and s->>'status'='playing' then
  s:=s||jsonb_build_object('status','complete','rev',(s->>'rev')::int+1,'winner',1-seat,'last',jsonb_build_object('actor',seat,'move','leave','label','Trainer forfeited','events','[]'::jsonb,'at',t));
 end if;
 if s is distinct from r.state then update rb_evolution_online.ranked_matches set state=s where code=r.code;end if;
 if s->>'status'='complete' and not r.settled then
  -- Row lock on match + stable account lock ordering gives exactly-once settlement.
  perform 1 from rb_evolution_online.ranked_rating where user_id in (r.host,r.guest) order by user_id for update;
  select rating into hr from rb_evolution_online.ranked_rating where user_id=r.host;
  select rating into gr from rb_evolution_online.ranked_rating where user_id=r.guest;
  score:=case (s->>'winner')::int when 0 then 1 when 1 then 0 else .5 end;
  delta:=round(24*(score-1/(1+power(10::numeric,(gr-hr)/400::numeric))))::int;
  update rb_evolution_online.ranked_rating set rating=greatest(100,least(3000,rating+delta)),wins=wins+(score=1)::int,losses=losses+(score=0)::int,draws=draws+(score=.5)::int where user_id=r.host;
  update rb_evolution_online.ranked_rating set rating=greatest(100,least(3000,rating-delta)),wins=wins+(score=0)::int,losses=losses+(score=1)::int,draws=draws+(score=.5)::int where user_id=r.guest;
  update rb_evolution_online.ranked_matches set settled=true,rating_change=array[greatest(100,least(3000,hr+delta))-hr,greatest(100,least(3000,gr-delta))-gr] where code=r.code returning * into r;
 end if;
 select * into me from rb_evolution_online.ranked_rating where user_id=uid;
 own_delta:=coalesce(r.rating_change[seat+1],0);
 return rb_evolution_online.project(s,r.code,seat,true,t)||jsonb_build_object('ranked',true,'rating',me.rating,'ratingChange',own_delta,'tag',me.tag);
end;
$$;
revoke all on function rb_evolution_online.ranked(text,text,text[],text,integer) from public,anon,authenticated;
grant execute on function rb_evolution_online.ranked(text,text,text[],text,integer) to authenticated;
create or replace function public.rb_evolution_ranked_v1(p_op text,p_code text default null,p_team text[] default null,p_move text default null,p_revision integer default null)
returns jsonb language sql security invoker set search_path=pg_catalog as $$ select rb_evolution_online.ranked(p_op,p_code,p_team,p_move,p_revision) $$;
revoke all on function public.rb_evolution_ranked_v1(text,text,text[],text,integer) from public,anon,authenticated;
grant execute on function public.rb_evolution_ranked_v1(text,text,text[],text,integer) to authenticated;
notify pgrst,'reload schema';
commit;
