-- Havoc public UNRANKED matchmaking. Uses the existing canonical private-seat
-- table and never touches XP, financial records, or other game room tables.
-- Prerequisite: recovery/20261220095000_samurai_private_pixel_matches.sql.
begin;

alter table rb_samurai_net.matches add column if not exists queue_kind text not null default 'private'
 check(queue_kind in ('private','public'));
create index if not exists samurai_private_match_host_idx
 on rb_samurai_net.matches(host_id,expires_at) where queue_kind='private';

create table if not exists rb_samurai_net.public_queue (
 user_id uuid primary key,
 queued_at timestamptz not null,
 waiting_until timestamptz not null,
 match_id uuid references rb_samurai_net.matches(id) on delete cascade,
 matched_at timestamptz,
 check ((match_id is null) = (matched_at is null))
);
alter table rb_samurai_net.public_queue enable row level security;
revoke all on rb_samurai_net.public_queue from public, anon, authenticated;
create index if not exists samurai_public_queue_order_idx
 on rb_samurai_net.public_queue(queued_at,user_id) where match_id is null;
create index if not exists samurai_public_queue_expiry_idx
 on rb_samurai_net.public_queue(waiting_until) where match_id is null;
create index if not exists samurai_public_queue_match_idx
 on rb_samurai_net.public_queue(match_id) where match_id is not null;

-- Preserve existing invite/seat semantics. Private create must not reuse a
-- public room owned by the same host. No public assignment modifies seat rights.
create or replace function public.rb_samurai_pixel_seat(p_action text,p_code text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare u uuid:=auth.uid(); m rb_samurai_net.matches%rowtype;
begin
 if u is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then
  return jsonb_build_object('error','signin_required');
 end if;
 if p_action='create' then
  perform pg_advisory_xact_lock(hashtextextended(u::text,20844));
  delete from rb_samurai_net.matches where host_id=u and expires_at<=now();
  select * into m from rb_samurai_net.matches where host_id=u and expires_at>now() and queue_kind='private' order by expires_at desc limit 1;
  if not found then
   insert into rb_samurai_net.matches(code,host_id)
   values(upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)),u) returning * into m;
  end if;
 elsif p_action in ('join','seat') then
  if p_code is null or p_code !~ '^[A-F0-9]{12}$' then return jsonb_build_object('error','invalid_code'); end if;
  select * into m from rb_samurai_net.matches where code=p_code and expires_at>now() for update;
  if not found then return jsonb_build_object('error','unavailable'); end if;
  if m.host_id<>u and m.guest_id is distinct from u then
   if p_action<>'join' or m.guest_id is not null then return jsonb_build_object('error','unavailable'); end if;
   update rb_samurai_net.matches set guest_id=u where id=m.id returning * into m;
  end if;
 else
  return jsonb_build_object('error','invalid_action');
 end if;
 return jsonb_build_object('id',m.id,'code',m.code,'seat',case when m.host_id=u then 'host' else 'guest' end,'expires_at',m.expires_at,'queue_kind',m.queue_kind);
end;
$fn$;
revoke all on function public.rb_samurai_pixel_seat(text,text) from public,anon;
grant execute on function public.rb_samurai_pixel_seat(text,text) to authenticated;

-- Short transaction-level advisory lock serializes the queue, including
-- match creation, cancellation and leaving. This intentionally uses the
-- two-int advisory-lock namespace, distinct from per-host private locks.
-- The database is authoritative; caller cannot supply a user ID or choose
-- an opponent. No role has direct queue-table rights.
create or replace function public.rb_samurai_pixel_matchmake(p_action text,p_code text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
 u uuid:=auth.uid();
 ts timestamptz;
 q rb_samurai_net.public_queue%rowtype;
 m rb_samurai_net.matches%rowtype;
 peer_id uuid;
 attempt integer;
begin
 if u is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then
  return jsonb_build_object('error','signin_required');
 end if;
 if p_action is null or p_action not in ('matchmake','cancel-matchmake','leave-matchmaking') then
  return jsonb_build_object('error','invalid_action');
 end if;
 if p_action='leave-matchmaking' and (p_code is null or p_code !~ '^[A-F0-9]{12}$') then
  return jsonb_build_object('error','invalid_code');
 end if;
 perform pg_advisory_xact_lock(20844,120);
 ts:=clock_timestamp();

 -- A paused/disconnected waiting browser cannot hold a queue position. Once
 -- paired, the canonical room expiration governs assignment lifetime instead.
 delete from rb_samurai_net.public_queue where match_id is null and waiting_until<=ts;
 delete from rb_samurai_net.public_queue pq using rb_samurai_net.matches mm
  where pq.match_id=mm.id and mm.expires_at<=ts;

 if p_action='leave-matchmaking' then
  select * into m from rb_samurai_net.matches
   where code=p_code and queue_kind='public' and expires_at>ts and (host_id=u or guest_id=u);
  if not found then return jsonb_build_object('error','unavailable'); end if;
  -- Idempotent for the exact owned room, without releasing another queue
  -- position and without changing the other player's canonical seat.
  delete from rb_samurai_net.public_queue where user_id=u and match_id=m.id;
  return jsonb_build_object('left',true);
 end if;

 select * into q from rb_samurai_net.public_queue where user_id=u;
 if found and q.match_id is not null then
  select * into m from rb_samurai_net.matches
   where id=q.match_id and queue_kind='public' and expires_at>ts and (host_id=u or guest_id=u);
  if found then
   if p_action='cancel-matchmake' then
    return jsonb_build_object('cancelled',false,'matched',true,'code',m.code);
   end if;
   return jsonb_build_object('id',m.id,'code',m.code,'seat',case when m.host_id=u then 'host' else 'guest' end,'expires_at',m.expires_at,'queue_kind',m.queue_kind);
  end if;
  -- Defensive cleanup if an administrator removed or changed a seat.
  delete from rb_samurai_net.public_queue where user_id=u;
 end if;
 if p_action='cancel-matchmake' then
  delete from rb_samurai_net.public_queue where user_id=u and match_id is null;
  return jsonb_build_object('cancelled',true);
 end if;

 -- Idempotent polling retains the original FIFO position, refreshing a short
 -- heartbeat lease. At most one live queue entry exists per signed-in user.
 insert into rb_samurai_net.public_queue(user_id,queued_at,waiting_until)
  values(u,ts,ts+interval '15 seconds')
  on conflict(user_id) do update set waiting_until=excluded.waiting_until;
 select pq.user_id into peer_id from rb_samurai_net.public_queue pq
  where pq.user_id<>u and pq.match_id is null and pq.waiting_until>ts
  order by pq.queued_at,pq.user_id limit 1;
 if not found then return jsonb_build_object('waiting',true); end if;

 -- Older waiting player hosts. The exact same canonical seat table is used
 -- atomically, so neither side is offered a room before both are admitted.
 for attempt in 1..4 loop
  insert into rb_samurai_net.matches(code,host_id,guest_id,expires_at,queue_kind)
   values(upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)),peer_id,u,ts+interval '30 minutes','public')
   on conflict(code) do nothing returning * into m;
  exit when found;
 end loop;
 if m.id is null then raise exception 'could not allocate unique match code'; end if;
 update rb_samurai_net.public_queue set match_id=m.id,matched_at=ts where user_id in (u,peer_id);
 return jsonb_build_object('id',m.id,'code',m.code,'seat','guest','expires_at',m.expires_at,'queue_kind',m.queue_kind);
end;
$fn$;
revoke all on function public.rb_samurai_pixel_matchmake(text,text) from public,anon;
grant execute on function public.rb_samurai_pixel_matchmake(text,text) to authenticated;
commit;
