-- Rich Bizness V1 consolidation: one XP authority, no user-row backfill.
-- Corrects duplicate avatar XP increments and points overwritten by avatar XP.
-- No trigger additions, drops, schema tables, or historical record rewrites.
begin;
-- Existing function: rb_sync_meta_avatar_to_profile
CREATE OR REPLACE FUNCTION public.rb_sync_meta_avatar_to_profile()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'auth', 'storage', 'pg_temp'
AS $function$
begin
  -- XP and points belong to user_levels. Avatar changes only update display identity.
  if tg_op='UPDATE' and new.display_name is not distinct from old.display_name
      and new.avatar_url is not distinct from old.avatar_url
      and coalesce(new.metadata->'avatar_config','{}'::jsonb) is not distinct from coalesce(old.metadata->'avatar_config','{}'::jsonb)
  then return new; end if;
  update public.profiles
     set display_name = coalesce(new.display_name, profiles.display_name),
         avatar_url = coalesce(new.avatar_url, profiles.avatar_url, '/images/brand/Avatar-hero-Banner.png.jpeg'),
         metadata = coalesce(profiles.metadata, '{}'::jsonb)
           || jsonb_build_object(
                'avatar_required', true,
                'avatar_source', 'meta_avatars',
                'avatar_config', coalesce(new.metadata->'avatar_config', '{}'::jsonb),
                'meta_avatar_id', new.id
              ),
         updated_at = now()
   where profiles.id = new.user_id;
  return new;
end;
$function$;

-- Existing function: rb_apply_xp_queue_row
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

-- Existing function: rb_award_xp
CREATE OR REPLACE FUNCTION public.rb_award_xp(p_event_key text, p_section text DEFAULT 'global'::text, p_source_table text DEFAULT NULL::text, p_source_id uuid DEFAULT NULL::uuid, p_amount integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'auth', 'storage', 'pg_temp'
AS $function$
declare v_game_source uuid; v_user uuid:=auth.uid(); e public.xp_events%rowtype; vx int; vc int; vp int; vt int; vl int; vcur int; vr text;
begin
  if v_user is null then return jsonb_build_object('ok',false,'reason','not_signed_in'); end if;
  perform 1 from public.profiles where id=v_user for update;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('rb-xp:'||v_user::text,0));
  select * into e from public.xp_events where event_key=p_event_key and is_active=true limit 1;
  if not found then return jsonb_build_object('ok',false,'reason','unknown_event'); end if;
  -- Only low-value presence events may be claimed without a persisted source.
  if p_event_key in ('daily_tap_in','section_visit') then
    if p_source_id is not null or p_source_table is not null then return jsonb_build_object('ok',false,'reason','invalid_presence_source'); end if;
  else
    if p_source_id is null or (
      (p_event_key='creator_publish' and p_source_table='creator_page_settings' and exists(select 1 from public.creator_page_settings where id=p_source_id and user_id=v_user and updated_at>=now()-interval '10 minutes'))
      or (p_event_key='sports_pick' and p_source_table='sports_picks' and exists(select 1 from public.sports_picks where id=p_source_id and user_id=v_user and created_at>=now()-interval '10 minutes'))
      or (p_event_key='game_played' and p_source_table='game_sessions' and exists(select 1 from public.game_sessions where (id=p_source_id or session_key=p_source_id) and user_id=v_user and ended_at>=now()-interval '10 minutes' and duration_seconds>=5 and result not in ('abandoned','expired') and metadata->>'contract'='rb_game_action_v2'))
    ) is not true then return jsonb_build_object('ok',false,'reason','verified_activity_required'); end if;
    if p_event_key='game_played' then
      select id into v_game_source from public.game_sessions where user_id=v_user and (id=p_source_id or session_key=p_source_id) order by id limit 1;
      p_source_id:=v_game_source;
    end if;
    if exists(select 1 from public.user_xp_ledger where user_id=v_user and event_key=p_event_key and source_table=p_source_table and source_id=p_source_id) then return jsonb_build_object('ok',false,'reason','source_already_rewarded'); end if;
  end if;
  if not public.rb_xp_event_allowed(v_user,p_event_key) then return jsonb_build_object('ok',false,'reason','cooldown_or_daily_limit'); end if;
  if e.section<>'global' then p_section:=e.section; elsif p_section is null or p_section !~ '^[a-z][a-z0-9_-]{0,39}$' then p_section:='global'; end if;
  vx:=greatest(coalesce(e.xp_amount,0),0); vc:=greatest(coalesce(e.coins_amount,0),0); vp:=greatest(coalesce(e.rich_points_amount,vx),0);
  insert into public.user_xp_ledger(user_id,event_key,section,xp_amount,coins_amount,rich_points_amount,source_table,source_id,metadata)
  values(v_user,p_event_key,coalesce(nullif(p_section,''),e.section,'global'),vx,vc,vp,p_source_table,p_source_id,jsonb_build_object('source','rb_award_xp','requested_amount_ignored',p_amount));
  insert into public.user_levels(user_id,level,xp_total,xp_current,xp_next,rich_points,coins,rank_title) values(v_user,1,0,0,1000,0,0,'Rookie Rich') on conflict(user_id) do nothing;
  update public.user_levels set xp_total=coalesce(xp_total,0)+vx,rich_points=coalesce(rich_points,0)+vp,coins=coalesce(coins,0)+vc,updated_at=now() where user_id=v_user returning xp_total into vt;
  vl:=greatest(1,floor(vt/1000.0)::int+1); vcur:=mod(vt,1000); vr:=public.rb_rank_for_level(vl);
  update public.user_levels set level=vl,xp_current=vcur,xp_next=1000,rank_title=vr,updated_at=now() where user_id=v_user;
  insert into public.xp_section_progress(user_id,section,xp_total,level,current_streak,longest_streak,achievements,counters,last_event_at,updated_at)
  values(v_user,coalesce(nullif(p_section,''),e.section,'global'),vx,greatest(1,floor(vx/1000.0)::int+1),0,0,'[]','{}',now(),now())
  on conflict(user_id,section) do update set xp_total=public.xp_section_progress.xp_total+excluded.xp_total,level=greatest(1,floor((public.xp_section_progress.xp_total+excluded.xp_total)/1000.0)::int+1),last_event_at=now(),updated_at=now();
  -- Preserve presence updates; user_levels trigger owns XP and rank projections.
  update public.profiles set online_status='online',last_seen_at=now(),updated_at=now() where id=v_user;
  return jsonb_build_object('ok',true,'xp',vx,'coins',vc,'points',vp,'total',vt,'level',vl,'rank',vr,'current',vcur,'next',1000);
end $function$;

-- Existing function: rb_reconcile_xp_identity
CREATE OR REPLACE FUNCTION public.rb_reconcile_xp_identity(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'auth', 'storage', 'pg_temp'
AS $function$
declare v_total int; v_points int; v_coins int; v_level int; v_current int; v_rank text;
begin
  if auth.uid() is distinct from p_user_id and not public.rb_is_admin(1) then raise exception 'access_denied'; end if;
  perform 1 from public.profiles where id=p_user_id for update;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('rb-xp:'||p_user_id::text,0));
  select coalesce(sum(xp_amount),0),coalesce(sum(rich_points_amount),0),coalesce(sum(coins_amount),0) into v_total,v_points,v_coins from public.user_xp_ledger where user_id=p_user_id;
  v_level:=greatest(1,floor(v_total/1000.0)::int+1); v_current:=mod(v_total,1000); v_rank:=public.rb_rank_for_level(v_level);
  insert into public.user_levels(user_id,level,xp_total,xp_current,xp_next,rank_title,rich_points,coins,trust_score,metadata)
  values(p_user_id,v_level,v_total,v_current,1000,v_rank,v_points,v_coins,0,jsonb_build_object('reconciled_at',now()))
  on conflict(user_id) do update set level=excluded.level,xp_total=excluded.xp_total,xp_current=excluded.xp_current,xp_next=1000,rank_title=excluded.rank_title,rich_points=excluded.rich_points,coins=excluded.coins,metadata=coalesce(public.user_levels.metadata,'{}')||excluded.metadata,updated_at=now();
  -- user_levels trigger projects reconciled values to Profile and Avatar.
  return public.rb_xp_snapshot(p_user_id);
end $function$;
-- Existing function: rb_queue_profile_update_xp (suppress XP-driven self-rewards)
CREATE OR REPLACE FUNCTION public.rb_queue_profile_update_xp()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'auth', 'storage', 'pg_temp'
AS $function$
begin
  -- Ignore internal XP metadata but keep user-facing profile metadata rewardable.
  if (to_jsonb(new) - array['rich_points','rich_level','rank_title','online_status','last_seen_at','updated_at','preferred_avatar_loadout_id','has_avatar','metadata']) is not distinct from
     (to_jsonb(old) - array['rich_points','rich_level','rank_title','online_status','last_seen_at','updated_at','preferred_avatar_loadout_id','has_avatar','metadata']) and
     (coalesce(new.metadata,'{}'::jsonb) - array['xp_total','xp_current','xp_next','coins','xp_synced_at']) is not distinct from
     (coalesce(old.metadata,'{}'::jsonb) - array['xp_total','xp_current','xp_next','coins','xp_synced_at']) then return new; end if;
  insert into public.xp_event_queue(
    user_id,event_key,section,source_table,source_id,status,idempotency_key,payload
  ) values (
    new.id,
    'profile_updated',
    'profile',
    'profiles',
    new.id,
    'queued',
    'profile_updated:' || new.id::text || ':' || floor(extract(epoch from clock_timestamp()) / 60)::bigint::text,
    jsonb_build_object('source_action','UPDATE','contract','profile_update_v1')
  ) on conflict (idempotency_key) do nothing;
  return new;
end;
$function$;
-- Existing function: rb_live_snapshot (remove financial/private metadata for public viewers)
CREATE OR REPLACE FUNCTION public.rb_live_snapshot(p_stream_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'auth', 'storage', 'pg_temp'
AS $function$
declare
  v_user uuid := auth.uid();
  v_result jsonb;
  v_is_admin boolean := false;
  v_is_owner boolean := false;
  v_public_room boolean := false;
  v_can_access boolean := false;
begin
  if v_user is not null then
    v_is_admin := public.rb_is_admin(1);
  end if;

  if p_stream_id is not null then
    select
      (v_user is not null and s.creator_id = v_user),
      (s.status = 'live' and coalesce(s.access_type,'free') in ('free','public'))
    into v_is_owner, v_public_room
    from public.live_streams s
    where s.id = p_stream_id;

    if found then
      if v_user is null then
        v_can_access := v_public_room;
      else
        v_can_access := v_is_admin or public.rb_live_can_access(p_stream_id, v_user);
      end if;
    end if;
  end if;

  select jsonb_build_object(
    'profile', case when v_user is null then null else (
      select to_jsonb(p) from (
        select id,username,display_name,avatar_url,rank_title,rich_level,rich_points
        from public.profiles where id=v_user
      ) p
    ) end,
    'live', coalesce((
      select jsonb_agg((case when v_user is not null and (s.creator_id=v_user or v_is_admin)
          then to_jsonb(s)
          else to_jsonb(s) - array['total_revenue_cents','platform_fee_cents','creator_amount_cents','moderation_config','metadata']
        end) order by (s.status='live') desc,s.is_featured desc,s.created_at desc)
      from (
        select * from public.live_streams
        where status in ('draft','scheduled','upcoming','ready','live')
          and (
            creator_id = v_user
            or (status='live' and coalesce(access_type,'free') in ('free','public'))
          )
        order by (creator_id=v_user) desc,(status='live') desc,is_featured desc,created_at desc
        limit 120
      ) s
    ), '[]'::jsonb),
    'recordings','[]'::jsonb,
    'alerts', case when v_user is null then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('creator_id',creator_id,'stream_id',stream_id,'alert_level',alert_level))
      from public.live_alert_subscriptions
      where user_id=v_user and coalesce(is_active,true)
    ), '[]'::jsonb) end,
    'chat', case when p_stream_id is null or not v_can_access then '[]'::jsonb else coalesce((
      select jsonb_agg(to_jsonb(c) order by c.is_pinned desc,c.created_at asc)
      from (
        select id,stream_id,user_id,username,display_name,message,body,is_pinned,created_at
        from public.live_chat_messages
        where stream_id=p_stream_id and coalesce(is_deleted,false)=false
        order by is_pinned desc,created_at desc,id desc limit 160
      ) c
    ), '[]'::jsonb) end,
    'activity', case when p_stream_id is null or not v_can_access then '[]'::jsonb else coalesce((
      select jsonb_agg(to_jsonb(a) order by a.created_at desc)
      from (select * from public.live_member_activity where stream_id=p_stream_id order by created_at desc limit 80) a
    ), '[]'::jsonb) end,
    'members', case when p_stream_id is null or not v_can_access then '[]'::jsonb else coalesce((
      select jsonb_agg(to_jsonb(m) order by m.joined_at desc)
      from (
        select stream_id,user_id,role,status,joined_at,left_at,metadata
        from public.live_stream_members where stream_id=p_stream_id order by joined_at desc limit 120
      ) m
    ), '[]'::jsonb) end,
    'tips', case when p_stream_id is null or not (v_is_owner or v_is_admin) then '[]'::jsonb else coalesce((
      select jsonb_agg(to_jsonb(t) order by t.created_at desc)
      from (select * from public.live_tips where stream_id=p_stream_id order by created_at desc limit 80) t
    ), '[]'::jsonb) end,
    'purchases', case
      when p_stream_id is null or not v_can_access then '[]'::jsonb
      when v_is_owner or v_is_admin then coalesce((
        select jsonb_agg(to_jsonb(p) order by p.created_at desc)
        from (select * from public.live_stream_purchases where stream_id=p_stream_id order by created_at desc limit 80) p
      ), '[]'::jsonb)
      when v_user is not null then coalesce((
        select jsonb_agg(
          jsonb_build_object('id',p.id,'stream_id',p.stream_id,'status',p.status,'purchased_at',p.purchased_at)
          order by p.created_at desc
        )
        from (
          select id,stream_id,status,purchased_at,created_at
          from public.live_stream_purchases
          where stream_id=p_stream_id and user_id=v_user
          order by created_at desc limit 20
        ) p
      ), '[]'::jsonb)
      else '[]'::jsonb
    end,
    'metrics', jsonb_build_object(
      'live_count',(select count(*) from public.live_streams where status='live' and (creator_id=v_user or coalesce(access_type,'free') in ('free','public'))),
      'viewer_count',(select coalesce(sum(viewer_count),0) from public.live_streams where status='live' and (creator_id=v_user or coalesce(access_type,'free') in ('free','public'))),
      'chat_count',(select coalesce(sum(total_chat_messages),0) from public.live_streams where status='live' and (creator_id=v_user or coalesce(access_type,'free') in ('free','public'))),
      'reaction_count',(select coalesce(sum(total_reactions),0) from public.live_streams where status='live' and (creator_id=v_user or coalesce(access_type,'free') in ('free','public'))),
      'revenue_cents',case when v_user is null then 0 else (select coalesce(sum(total_revenue_cents),0) from public.live_streams where creator_id=v_user) end,
      'tip_cents',case when p_stream_id is null or not (v_is_owner or v_is_admin) then 0 else (select coalesce(sum(amount_cents),0) from public.live_tips where stream_id=p_stream_id) end,
      'purchase_cents',case when p_stream_id is null or not (v_is_owner or v_is_admin) then 0 else (select coalesce(sum(amount_cents),0) from public.live_stream_purchases where stream_id=p_stream_id) end,
      'member_count',case when p_stream_id is null or not v_can_access then 0 else (select count(*) from public.live_stream_members where stream_id=p_stream_id and status='active') end
    )
  ) into v_result;

  return v_result;
end;
$function$;
-- Existing function: rb_queue_bound_xp_event (respect conditions and rule precedence)
CREATE OR REPLACE FUNCTION public.rb_queue_bound_xp_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  row_data jsonb;
  binding_record record;
  derived_user_id uuid;
  derived_source_id uuid;
  idem text;
begin
  row_data := to_jsonb(new);
  if tg_table_name='store_orders' then
    if row_data->>'payment_status' is distinct from 'paid' then return new; end if;
    if tg_op='UPDATE' and to_jsonb(old)->>'payment_status'='paid' then return new; end if;
  end if;
  -- Prefer the front-half contract only for the two verified duplicate
  -- save/send actions. Other event bindings remain independent and awardable.
  for binding_record in
    select b.* from public.xp_rule_bindings b
    where b.source_table = tg_table_name
      and b.source_action = lower(tg_op)
      and b.is_active = true
      and (
        b.source_table not in ('dm_messages','user_avatar_loadouts')
        or b.metadata->>'owner' = 'front-half'
        or not exists (
          select 1 from public.xp_rule_bindings preferred
          where preferred.source_table=b.source_table
            and preferred.source_action=b.source_action
            and preferred.is_active=true
            and preferred.metadata->>'owner'='front-half'
        )
      )
  loop
    -- Fail closed on unsupported condition keys, rather than silently awarding.
    if exists (
      select 1 from jsonb_object_keys(coalesce(binding_record.conditions,'{}'::jsonb)) as condition_name(key)
      where condition_name.key not in ('message_type','viewer_id')
    ) then continue; end if;
    if binding_record.conditions ? 'message_type'
       and binding_record.conditions->'message_type' ? 'neq'
       and (row_data->>'message_type' is null
            or row_data->>'message_type' = binding_record.conditions->'message_type'->>'neq')
    then continue; end if;
    if binding_record.conditions ? 'viewer_id'
       and binding_record.conditions->'viewer_id'->>'not_null'='true'
       and nullif(row_data->>'viewer_id','') is null
    then continue; end if;
    derived_user_id := nullif(row_data ->> binding_record.user_column,'')::uuid;
    derived_source_id := nullif(row_data ->> 'id','')::uuid;
    if derived_user_id is not null then
      idem := tg_table_name || ':' || coalesce(derived_source_id::text, gen_random_uuid()::text) || ':' || binding_record.event_key;
      insert into public.xp_event_queue(user_id,event_key,section,source_table,source_id,idempotency_key,payload)
      values(derived_user_id,binding_record.event_key,binding_record.section,tg_table_name,derived_source_id,idem,row_data)
      on conflict (idempotency_key) do nothing;
    end if;
  end loop;
  return new;
end;
$function$;
commit;
