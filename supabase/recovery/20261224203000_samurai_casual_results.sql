-- Mutually confirmed, provisional Havoc standings. Not proof of honest simulation,
-- no XP, cash, wagering, or payment operations. Requires private seats and public
-- matchmaking recovery migrations. Existing match admission remains untouched.
begin;

create table if not exists rb_samurai_net.result_votes (
 match_id uuid not null references rb_samurai_net.matches(id) on delete cascade,
 user_id uuid not null,
 run bigint not null check (run between 1 and 4294967295),
 round integer not null check (round between 1 and 1000000),
 host_hp integer not null check (host_hp between 0 and 100),
 guest_hp integer not null check (guest_hp between 0 and 100),
 submitted_at timestamptz not null default clock_timestamp(),
 primary key(match_id,user_id)
);
create table if not exists rb_samurai_net.result_players (
 user_id uuid primary key,
 alias text not null unique default ('RIFT-'||upper(replace(gen_random_uuid()::text,'-',''))) check (alias ~ '^RIFT-[0-9A-F]{32}$'),
 wins integer not null default 0 check(wins>=0),
 losses integer not null default 0 check(losses>=0),
 draws integer not null default 0 check(draws>=0)
);
-- Deliberately no foreign key to the ephemeral room; expiry/deletion must not
-- erase agreed history. Only the privileged confirmation RPC can insert.
create table if not exists rb_samurai_net.result_receipts (
 match_id uuid primary key,
 host_id uuid not null,
 guest_id uuid not null check(host_id<>guest_id),
 run bigint not null check(run between 1 and 4294967295),
 round integer not null check(round between 1 and 1000000),
 host_hp integer not null check(host_hp between 0 and 100),
 guest_hp integer not null check(guest_hp between 0 and 100),
 queue_kind text not null check(queue_kind in ('public','private')),
 counted boolean not null check(not counted or queue_kind='public'),
 rank_day date not null,
 recorded_at timestamptz not null default clock_timestamp()
);
alter table rb_samurai_net.result_votes enable row level security;
alter table rb_samurai_net.result_players enable row level security;
alter table rb_samurai_net.result_receipts enable row level security;
revoke all on rb_samurai_net.result_votes,rb_samurai_net.result_players,rb_samurai_net.result_receipts from public,anon,authenticated;
-- Cap counted public results between the same two accounts to one per UTC day.
create unique index if not exists samurai_rank_pair_day_idx on rb_samurai_net.result_receipts(least(host_id,guest_id),greatest(host_id,guest_id),rank_day) where counted;
create index if not exists samurai_result_history_host_idx on rb_samurai_net.result_receipts(host_id,recorded_at desc);
create index if not exists samurai_result_history_guest_idx on rb_samurai_net.result_receipts(guest_id,recorded_at desc);
create index if not exists samurai_result_rank_idx on rb_samurai_net.result_players((wins::bigint*3+draws) desc,wins desc,losses,alias) where wins>0 or draws>0 or losses>0;

-- Return only pseudonyms and aggregates on the shared board. Own history is
-- restricted to the two original consenting participants. Confirmation cannot
-- assign identities, choose an opponent or write monetary/XP state.
create or replace function public.rb_samurai_pixel_results(
 p_action text,
 p_match_id uuid default null,
 p_host_hp integer default null,
 p_guest_hp integer default null,
 p_run bigint default null,
 p_round integer default null
) returns jsonb
language plpgsql
security definer
set search_path=''
as $fn$
declare
 u uuid:=auth.uid();
 m rb_samurai_net.matches%rowtype;
 v rb_samurai_net.result_votes%rowtype;
 peer rb_samurai_net.result_votes%rowtype;
 receipt rb_samurai_net.result_receipts%rowtype;
 day date;
 eligible boolean;
 other_user uuid;
 low_id uuid;
 high_id uuid;
 output jsonb;
begin
 if u is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then
  return jsonb_build_object('error','signin_required');
 end if;

 if p_action='history' then
  select coalesce(jsonb_agg(to_jsonb(h) order by h.recorded_at desc,h.match_id),'[]'::jsonb) into output
  from (
   select r.match_id,r.run,r.round,r.queue_kind,r.counted,r.recorded_at,
    case when r.host_id=u then r.host_hp else r.guest_hp end as my_hp,
    case when r.host_id=u then r.guest_hp else r.host_hp end as opponent_hp,
    case when r.host_hp=r.guest_hp then 'draw'
         when (r.host_id=u and r.host_hp>r.guest_hp) or (r.guest_id=u and r.guest_hp>r.host_hp) then 'win' else 'loss' end as outcome,
    p.alias as opponent_alias
   from rb_samurai_net.result_receipts r
   join rb_samurai_net.result_players p on p.user_id=(case when r.host_id=u then r.guest_id else r.host_id end)
   where r.host_id=u or r.guest_id=u
   order by r.recorded_at desc,r.match_id limit 40
  ) h;
  return jsonb_build_object('history',output);
 elsif p_action='standings' then
  with standings as (
   select p.user_id,p.alias,p.wins,p.losses,p.draws,p.wins::bigint*3+p.draws as points,
    rank() over (order by p.wins::bigint*3+p.draws desc,p.wins desc,p.losses) as rank
   from rb_samurai_net.result_players p where p.wins>0 or p.draws>0 or p.losses>0
  ), top50 as (
   select alias,wins,losses,draws,points,rank,user_id=u as mine
   from standings order by rank,alias limit 50
  )
  select jsonb_build_object(
    'standings',coalesce((select jsonb_agg(to_jsonb(t) order by t.rank,t.alias) from top50 t),'[]'::jsonb),
    'mine',(select to_jsonb(s)-'user_id' from standings s where user_id=u)
  ) into output;
  return output;
 elsif p_action is distinct from 'confirm' then
  return jsonb_build_object('error','invalid_action');
 end if;
 if p_match_id is null or p_host_hp is null or p_guest_hp is null or p_run is null or p_round is null or
    p_host_hp not between 0 and 100 or p_guest_hp not between 0 and 100 or
    p_run not between 1 and 4294967295 or p_round not between 1 and 1000000 then
  return jsonb_build_object('error','invalid_result');
 end if;

 -- Idempotent even after the admission room is expired or deleted.
 select * into receipt from rb_samurai_net.result_receipts where match_id=p_match_id and (host_id=u or guest_id=u);
 if found then
  if (receipt.run,receipt.round,receipt.host_hp,receipt.guest_hp) is distinct from (p_run,p_round,p_host_hp,p_guest_hp) then
   return jsonb_build_object('state','room_recorded');
  end if;
  return jsonb_build_object('state','agreed','counted',receipt.counted);
 end if;
 select * into m from rb_samurai_net.matches where id=p_match_id and expires_at>clock_timestamp() and guest_id is not null and (host_id=u or guest_id=u) for update;
 if not found then return jsonb_build_object('error','unavailable'); end if;
 -- A concurrent other-seat request may have closed this room's receipt while
 -- we waited on its row lock; never allow a second receipt.
 select * into receipt from rb_samurai_net.result_receipts where match_id=p_match_id;
 if found then
  if (receipt.run,receipt.round,receipt.host_hp,receipt.guest_hp) is distinct from (p_run,p_round,p_host_hp,p_guest_hp) then
   return jsonb_build_object('state','room_recorded');
  end if;
  return jsonb_build_object('state','agreed','counted',receipt.counted);
 end if;
 other_user:=case when m.host_id=u then m.guest_id else m.host_id end;
 -- Each original seat provides an immutable confirmation. A disagreement
 -- never awards points. No one can submit for, overwrite or retract the peer.
 insert into rb_samurai_net.result_votes(match_id,user_id,run,round,host_hp,guest_hp)
  values(m.id,u,p_run,p_round,p_host_hp,p_guest_hp)
  on conflict(match_id,user_id) do nothing;
 select * into v from rb_samurai_net.result_votes where match_id=m.id and user_id=u;
 if (v.run,v.round,v.host_hp,v.guest_hp) is distinct from (p_run,p_round,p_host_hp,p_guest_hp) then
  return jsonb_build_object('state','disputed');
 end if;
 select * into peer from rb_samurai_net.result_votes where match_id=m.id and user_id=other_user;
 if not found then return jsonb_build_object('state','pending'); end if;
 if (peer.run,peer.round,peer.host_hp,peer.guest_hp) is distinct from (v.run,v.round,v.host_hp,v.guest_hp) then
  return jsonb_build_object('state','disputed');
 end if;

 -- Pair lock serializes two rooms with the same pair, independently of
 -- matchmaking and private seat admission. Sorted player updates avoid a
 -- reversed-host/guest lock cycle when different pairs finish concurrently.
 low_id:=least(m.host_id,m.guest_id);high_id:=greatest(m.host_id,m.guest_id);
 perform pg_advisory_xact_lock(hashtextextended(low_id::text||high_id::text,20845));
 day:=(clock_timestamp() at time zone 'UTC')::date;
 eligible:=m.queue_kind='public' and not exists(
  select 1 from rb_samurai_net.result_receipts r where r.counted and least(r.host_id,r.guest_id)=low_id and greatest(r.host_id,r.guest_id)=high_id and r.rank_day=day
 );
 insert into rb_samurai_net.result_players(user_id) values(low_id),(high_id) on conflict(user_id) do nothing;
 -- Lock rows in stable order. The table is private, so no caller can change a
 -- rank or alias; counters change only with the immutable, unique receipt.
 perform 1 from rb_samurai_net.result_players where user_id in (low_id,high_id) order by user_id for update;
 insert into rb_samurai_net.result_receipts(match_id,host_id,guest_id,run,round,host_hp,guest_hp,queue_kind,counted,rank_day)
  values(m.id,m.host_id,m.guest_id,p_run,p_round,p_host_hp,p_guest_hp,m.queue_kind,eligible,day);
 if eligible then
  update rb_samurai_net.result_players set
   wins=wins+case when (user_id=m.host_id and p_host_hp>p_guest_hp) or (user_id=m.guest_id and p_guest_hp>p_host_hp) then 1 else 0 end,
   losses=losses+case when (user_id=m.host_id and p_host_hp<p_guest_hp) or (user_id=m.guest_id and p_guest_hp<p_host_hp) then 1 else 0 end,
   draws=draws+case when p_host_hp=p_guest_hp then 1 else 0 end
  where user_id in (low_id,high_id);
 end if;
 return jsonb_build_object('state','agreed','counted',eligible);
end;
$fn$;
revoke all on function public.rb_samurai_pixel_results(text,uuid,integer,integer,bigint,integer) from public,anon;
grant execute on function public.rb_samurai_pixel_results(text,uuid,integer,integer,bigint,integer) to authenticated;
commit;
