-- DISPOSABLE DATABASE ONLY: minimal table shapes for the canonical XP processor.
-- Canonical function bodies below are extracted from the repository and read-only
-- production definitions; no mock award algorithm or direct balance writes.
create table public.profiles(id uuid primary key references auth.users(id));
insert into public.profiles select id from auth.users;
create table public.xp_events(event_key text primary key,section text not null,xp_amount integer,coins_amount integer,rich_points_amount integer,is_active boolean,cooldown_seconds integer,daily_limit integer);
create table public.xp_event_queue(id uuid primary key default gen_random_uuid(),user_id uuid not null references public.profiles(id),event_key text not null references public.xp_events(event_key),section text not null,source_table text,source_id uuid,status text not null default 'queued' check(status in ('queued','processing','awarded','rejected','failed')),idempotency_key text not null unique,payload jsonb not null default '{}',error_message text,processed_at timestamptz);
create table public.user_xp_ledger(id uuid primary key default gen_random_uuid(),user_id uuid not null,event_key text not null,section text not null,xp_amount integer,coins_amount integer,rich_points_amount integer,source_table text,source_id uuid,metadata jsonb,created_at timestamptz default now());
create unique index user_xp_ledger_source_event_unique on public.user_xp_ledger(user_id,event_key,source_table,source_id) where source_id is not null;
create table public.user_levels(user_id uuid primary key,level integer,xp_total integer,xp_current integer,xp_next integer,rank_title text,rich_points integer,coins integer,trust_score integer,metadata jsonb,updated_at timestamptz);
create table public.xp_section_progress(user_id uuid,section text,xp_total integer,level integer,current_streak integer,longest_streak integer,achievements jsonb,counters jsonb,last_event_at timestamptz,updated_at timestamptz,primary key(user_id,section));
create table public.store_orders(id uuid primary key,buyer_id uuid,payment_status text);
CREATE OR REPLACE FUNCTION public.rb_rank_for_level(p_level integer)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select case
    when coalesce(p_level,1) >= 50 then 'Rich Bizness Legend'
    when coalesce(p_level,1) >= 35 then 'Biz Legend'
    when coalesce(p_level,1) >= 25 then 'Empire Boss'
    when coalesce(p_level,1) >= 15 then 'Universe Elite'
    when coalesce(p_level,1) >= 8 then 'Smoke Cloud Star'
    when coalesce(p_level,1) >= 4 then 'Rich Playa'
    else 'Rookie Rich'
  end;
$function$;
CREATE OR REPLACE FUNCTION public.rb_xp_event_allowed(p_user_id uuid, p_event_key text)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare e public.xp_events%rowtype; v_last timestamptz; v_today int;
begin
  select * into e from public.xp_events where event_key=p_event_key and is_active=true limit 1;
  if not found then return false; end if;
  select max(created_at),count(*) filter(where created_at>=date_trunc('day',now())) into v_last,v_today from public.user_xp_ledger where user_id=p_user_id and event_key=p_event_key;
  if coalesce(e.daily_limit,0)>0 and v_today>=e.daily_limit then return false; end if;
  if coalesce(e.cooldown_seconds,0)>0 and v_last is not null and v_last>now()-make_interval(secs=>e.cooldown_seconds) then return false; end if;
  return true;
end $function$;
-- Exact repository implementation from 20261129125800_v1_canonical_xp_projection_fix.sql.
CREATE OR REPLACE FUNCTION public.rb_apply_xp_queue_row(p_queue_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'auth', 'storage', 'pg_temp'
AS $function$
declare
  q public.xp_event_queue%rowtype;
  e public.xp_events%rowtype;
  vx integer := 0;
  vc integer := 0;
  vp integer := 0;
  vt integer := 0;
  vl integer := 1;
  vcur integer := 0;
  vnext integer := 1000;
  vr text := 'Rookie Builder';
begin
  select * into q
  from public.xp_event_queue
  where id = p_queue_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'queue_not_found');
  end if;

  if q.status = 'awarded' then
    return jsonb_build_object('ok', true, 'reason', 'already_awarded');
  end if;

  update public.xp_event_queue
  set status = 'processing', error_message = null, processed_at = null
  where id = q.id;

  select * into e
  from public.xp_events
  where event_key = q.event_key
    and coalesce(is_active, true) = true
  limit 1;

  if not found then
    update public.xp_event_queue
    set status = 'rejected', error_message = 'unknown_event', processed_at = now()
    where id = q.id;
    return jsonb_build_object('ok', false, 'reason', 'unknown_event');
  end if;

  perform 1 from public.profiles where id=q.user_id for update;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('rb-xp:'||q.user_id::text,0));
  -- Historical aliases identify the same persisted action. Under the existing
  -- per-user lock, acknowledge a replay without modifying any earlier ledger rows.
  if q.source_id is not null and (
      (q.source_table='dm_messages' and q.event_key in ('dm_sent','message_send')
       and exists(select 1 from public.user_xp_ledger l
         where l.user_id=q.user_id and l.source_table=q.source_table
           and l.source_id=q.source_id and l.event_key in ('dm_sent','message_send')))
      or
      (q.source_table='user_avatar_loadouts' and q.event_key in ('avatar_save','avatar_saved')
       and exists(select 1 from public.user_xp_ledger l
         where l.user_id=q.user_id and l.source_table=q.source_table
           and l.source_id=q.source_id and l.event_key in ('avatar_save','avatar_saved')))
  ) then
    update public.xp_event_queue set status='awarded',error_message=null,processed_at=now() where id=q.id;
    return jsonb_build_object('ok',true,'reason','duplicate_ignored');
  end if;
  if not public.rb_xp_event_allowed(q.user_id,q.event_key) then
    update public.xp_event_queue set status='rejected',error_message='cooldown_or_daily_limit',processed_at=now() where id=q.id;
    return jsonb_build_object('ok',false,'reason','cooldown_or_daily_limit');
  end if;
  if q.event_key='purchase_made' and not exists(select 1 from public.store_orders where id=q.source_id and buyer_id=q.user_id and payment_status='paid') then
    update public.xp_event_queue set status='rejected',error_message='payment_not_verified',processed_at=now() where id=q.id;
    return jsonb_build_object('ok',false,'reason','payment_not_verified');
  end if;
  if q.event_key in ('game_played','game_score_submit') then
    update public.xp_event_queue set status='rejected',error_message='canonical_game_reward_required',processed_at=now() where id=q.id;
    return jsonb_build_object('ok',false,'reason','canonical_game_reward_required');
  end if;
  vx := greatest(coalesce(e.xp_amount, 0), 0);
  vc := greatest(coalesce(e.coins_amount, 0), 0);
  vp := greatest(coalesce(e.rich_points_amount, vx, 0), 0);

  insert into public.user_xp_ledger(
    user_id,event_key,section,xp_amount,coins_amount,rich_points_amount,
    source_table,source_id,metadata
  ) values (
    q.user_id,q.event_key,q.section,vx,vc,vp,q.source_table,q.source_id,
    jsonb_build_object('queue_id',q.id,'idempotency_key',q.idempotency_key)
  )
  on conflict do nothing;

  if not found then
    update public.xp_event_queue
    set status = 'awarded', error_message = null, processed_at = now()
    where id = q.id;
    return jsonb_build_object('ok', true, 'reason', 'duplicate_ignored');
  end if;

  insert into public.user_levels(
    user_id,level,xp_total,xp_current,xp_next,rank_title,
    rich_points,coins,trust_score,metadata
  ) values (
    q.user_id,1,0,0,1000,'Rookie Builder',0,0,100,'{}'::jsonb
  )
  on conflict(user_id) do nothing;

  update public.user_levels
  set xp_total = coalesce(xp_total,0) + vx,
      rich_points = coalesce(rich_points,0) + vp,
      coins = coalesce(coins,0) + vc,
      updated_at = now()
  where user_id = q.user_id
  returning xp_total into vt;

  vl := greatest(1, floor(vt / 1000.0)::integer + 1);
  vcur := mod(vt, 1000);
  vnext := 1000;
  vr := public.rb_rank_for_level(vl);

  update public.user_levels
  set level = vl,
      xp_current = vcur,
      xp_next = vnext,
      rank_title = vr,
      updated_at = now()
  where user_id = q.user_id;

  insert into public.xp_section_progress(
    user_id,section,xp_total,level,current_streak,longest_streak,
    achievements,counters,last_event_at,updated_at
  ) values (
    q.user_id,q.section,vx,greatest(1,floor(vx/1000.0)::integer+1),
    0,0,'[]'::jsonb,'{}'::jsonb,now(),now()
  )
  on conflict(user_id,section) do update
  set xp_total = public.xp_section_progress.xp_total + excluded.xp_total,
      level = greatest(1,floor((public.xp_section_progress.xp_total + excluded.xp_total)/1000.0)::integer+1),
      last_event_at = now(),
      updated_at = now();

  -- Projection is written once by trg_user_levels_identity_sync.

  update public.xp_event_queue
  set status = 'awarded', error_message = null, processed_at = now()
  where id = q.id;

  return jsonb_build_object('ok',true,'xp',vx,'coins',vc,'points',vp,'level',vl,'rank',vr);
exception when others then
  update public.xp_event_queue
  set status = 'failed', error_message = left(sqlerrm,500), processed_at = now()
  where id = p_queue_id;
  return jsonb_build_object('ok',false,'reason','processor_error');
end;
$function$;
CREATE OR REPLACE FUNCTION public.rb_process_xp_queue_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'auth', 'storage', 'pg_temp'
AS $function$
begin
  perform public.rb_apply_xp_queue_row(new.id);
  return new;
end;
$function$;
revoke all on function public.rb_apply_xp_queue_row(uuid),public.rb_process_xp_queue_trigger() from public,anon,authenticated;
create trigger trg_process_xp_event_queue after insert on public.xp_event_queue for each row execute function public.rb_process_xp_queue_trigger();
revoke all on public.xp_events,public.xp_event_queue,public.user_xp_ledger,public.user_levels from public,anon,authenticated;
