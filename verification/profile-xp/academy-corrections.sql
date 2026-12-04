-- Fixture-only candidate changes: existing canonical processor, initial certificate issuance only, explicit classroom roles.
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
  if q.event_key in ('profile_complete','profile_completed','profile_updated') then
    if q.status in ('rejected','failed') or q.event_key='profile_completed'
       or q.payload->>'contract' is distinct from 'profile_reward_v2' then
      return jsonb_build_object('ok',false,'reason','profile_reward_not_replayable');
    end if;
    if (q.event_key='profile_complete' and (q.source_table is distinct from 'profiles' or q.source_id is distinct from q.user_id))
       or (q.event_key='profile_updated' and (q.source_table is distinct from 'xp_event_queue' or q.source_id is distinct from q.id)) then
      return jsonb_build_object('ok',false,'reason','invalid_profile_reward_source');
    end if;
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

  -- Queue FK checks already hold KEY SHARE on the Profile. Do not upgrade
  -- to FOR UPDATE, which conflicts with another queue insert's FK lock.
  -- NO KEY UPDATE still serializes non-key changes and Profile projection.
  perform 1 from public.profiles where id=q.user_id for no key update;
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
create or replace function rb_learning_internal.approve_review(p_request uuid) returns uuid
language plpgsql security definer set search_path='' as $review$
declare v_review public.rb_learning_review_requests%rowtype; v_instructor uuid:=auth.uid(); v_cert uuid;
begin
 if v_instructor is null or coalesce(auth.jwt()->>'is_anonymous','false')<>'false' then
  raise exception 'review_not_authorized' using errcode='42501';
 end if;
 select r.* into v_review from public.rb_learning_review_requests r
 join public.rb_learning_review_assignments a on a.request_id=r.id
 where r.id=p_request and a.active and a.instructor_id=v_instructor and r.user_id<>v_instructor
 for update of r,a;
 if not found then raise exception 'review_not_authorized' using errcode='42501'; end if;
 insert into public.rb_learning_certificates(request_id,user_id,class_id,instructor_id)
 values(v_review.id,v_review.user_id,v_review.class_id,v_instructor)
 on conflict(user_id,class_id) do nothing returning id into v_cert;
 if v_cert is null then
  select id into v_cert from public.rb_learning_certificates where user_id=v_review.user_id and class_id=v_review.class_id;
 else
  -- Only newly issued certificates can earn XP. Never backfill on replay.
  perform rb_learning_internal.enqueue_certificate(v_cert);
 end if;
 return v_cert;
end
$review$;
create or replace function rb_learning_internal.provision_classroom(p_request uuid,p_thread uuid) returns uuid
language plpgsql security invoker set search_path='' as $provision$
declare learner uuid; instructor uuid; new_call uuid; existing_call uuid;
begin
 select r.user_id,a.instructor_id into learner,instructor
 from public.rb_learning_review_requests r join public.rb_learning_review_assignments a on a.request_id=r.id
 join rb_learning_internal.mentor_consents m on m.request_id=r.id and m.instructor_id=a.instructor_id
 where r.id=p_request and a.active and m.learner_accepted and m.instructor_accepted and r.user_id<>a.instructor_id
 for update of r,a,m;
 if not found then raise exception 'classroom_consent_required' using errcode='42501'; end if;
 if not exists(select 1 from rb_dm_private.trusted_threads where thread_id=p_thread)
 or (select count(*) from public.dm_thread_members where thread_id=p_thread and status='active')<>2
 or (select count(*) from public.dm_thread_members where thread_id=p_thread and status='active' and user_id in (learner,instructor))<>2
 then raise exception 'verified_pair_required' using errcode='42501'; end if;
 select x.call_id into existing_call from rb_learning_internal.classroom_calls x join public.dm_call_sessions c on c.id=x.call_id
 where x.request_id=p_request and x.active and c.thread_id=p_thread and c.ended_at is null and c.call_status in ('ringing','active');
 if existing_call is not null then return existing_call; end if;
 if exists(select 1 from rb_learning_internal.classroom_calls where request_id=p_request and active) then
  raise exception 'existing_classroom_requires_review';
 end if;
 new_call:=gen_random_uuid();
 insert into public.dm_call_sessions(id,thread_id,started_by,call_type,call_status,livekit_room_name)
 values(new_call,p_thread,instructor,'video','ringing','rich-call-'||replace(new_call::text,'-',''));
 insert into public.dm_call_participants(call_id,user_id,role,status,audio_enabled,video_enabled) values(new_call,learner,'participant','invited',true,true),(new_call,instructor,'host','invited',true,true);
 insert into rb_dm_private.trusted_calls(call_id) values(new_call);
 insert into rb_learning_internal.classroom_calls(call_id,request_id) values(new_call,p_request);
 return new_call;
end
$provision$;
