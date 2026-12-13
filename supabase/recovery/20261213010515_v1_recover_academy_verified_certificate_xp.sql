-- Source: reviewed Academy proposal and no-backfill fixture at 00051d3f571cd97869c80958f59b60f1bfdd65f5.
DO $rb_guard$ BEGIN
IF to_regnamespace('rb_learning_internal') IS NOT NULL OR to_regclass('public.rb_learning_review_requests') IS NOT NULL OR to_regclass('public.rb_learning_review_assignments') IS NOT NULL OR to_regclass('public.rb_learning_certificates') IS NOT NULL OR EXISTS(SELECT 1 FROM public.xp_events WHERE event_key='academy_certificate_verified') THEN RAISE EXCEPTION 'Academy recovery precondition changed'; END IF;
IF (SELECT md5(trim(prosrc)) FROM pg_proc WHERE oid='public.rb_apply_xp_queue_row(uuid)'::regprocedure) IS DISTINCT FROM '05ff5e356c5a6d062bd5fced063add38' THEN RAISE EXCEPTION 'XP processor changed'; END IF;
IF (SELECT count(*) FROM public.user_xp_ledger)<>489 OR (SELECT md5(string_agg(md5(to_jsonb(l)::text),',' ORDER BY id)) FROM public.user_xp_ledger l) IS DISTINCT FROM 'de9910983cc866afa6d844c46023fca1' THEN RAISE EXCEPTION 'Historical ledger changed'; END IF;
IF has_table_privilege('authenticated','public.xp_event_queue','INSERT') OR has_function_privilege('authenticated','public.rb_apply_xp_queue_row(uuid)','EXECUTE') THEN RAISE EXCEPTION 'Reward authority not protected'; END IF;
END $rb_guard$;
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
-- Selectively recovered, verified review/mentorship schema; excludes classroom provisioning.
-- Review submission is explicit consent to share this particular workbook snapshot
-- with an assigned instructor. No public directory or automatic disclosure.

create table public.rb_learning_review_requests (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id),
 class_id text not null references public.rb_learning_classes(id),
 revision uuid not null,
 goal text not null check(length(goal) between 1 and 2000),
 work text not null check(length(work) between 1 and 2000),
 next_step text not null check(length(next_step) between 1 and 2000),
 created_at timestamptz not null default now(),
 unique(user_id,class_id,revision)
);
create table public.rb_learning_review_assignments (
 request_id uuid primary key references public.rb_learning_review_requests(id),
 instructor_id uuid not null references auth.users(id),
 active boolean not null default true
);
create table public.rb_learning_certificates (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null unique references public.rb_learning_review_requests(id),
 user_id uuid not null references auth.users(id),
 class_id text not null references public.rb_learning_classes(id),
 instructor_id uuid not null references auth.users(id),
 issued_at timestamptz not null default now(),
 unique(user_id,class_id),
 check(user_id<>instructor_id)
);
alter table public.rb_learning_review_requests enable row level security;
alter table public.rb_learning_review_assignments enable row level security;
alter table public.rb_learning_certificates enable row level security;
revoke all on public.rb_learning_review_requests,public.rb_learning_review_assignments,public.rb_learning_certificates from public,anon,authenticated;
grant select,insert(user_id,class_id,revision,goal,work,next_step) on public.rb_learning_review_requests to authenticated;
grant select on public.rb_learning_review_assignments,public.rb_learning_certificates to authenticated;
create policy learning_assignment_instructor on public.rb_learning_review_assignments for select to authenticated
 using(active and instructor_id=(select auth.uid()));
create policy learning_review_read on public.rb_learning_review_requests for select to authenticated
 using(user_id=(select auth.uid()) or exists(select 1 from public.rb_learning_review_assignments a where a.request_id=id and a.active and a.instructor_id=(select auth.uid())));
create policy learning_review_submit on public.rb_learning_review_requests for insert to authenticated
 with check(user_id=(select auth.uid()) and exists(
  select 1 from public.rb_learning_projects p where p.user_id=rb_learning_review_requests.user_id
   and p.class_id=rb_learning_review_requests.class_id and p.revision=rb_learning_review_requests.revision
   and p.finished and p.goal=rb_learning_review_requests.goal and p.work=rb_learning_review_requests.work and p.next_step=rb_learning_review_requests.next_step));
create policy learning_certificate_owner on public.rb_learning_certificates for select to authenticated
 using(user_id=(select auth.uid()));
-- An assigned instructor can approve only the submitted snapshot, never their own.
-- The internal function has an explicit identity check and is not exposed as a public API.
create schema rb_learning_internal;
revoke all on schema rb_learning_internal from public,anon;
grant usage on schema rb_learning_internal to authenticated;
-- Existing canonical processor owns all progression writes. The helper is internal
-- and cannot be called by browser roles. Absence of an approved event is not a reward.
create function rb_learning_internal.enqueue_certificate(p_certificate uuid) returns void
language sql security invoker set search_path='' as $queue$
 insert into public.xp_event_queue(user_id,event_key,section,source_table,source_id,status,idempotency_key,payload)
 select c.user_id,e.event_key,e.section,'rb_learning_certificates',c.id,'queued',
        'rb_learning_certificates:'||c.id::text||':academy_certificate_verified','{}'::jsonb
 from public.rb_learning_certificates c
 join public.xp_events e on e.event_key='academy_certificate_verified'
 where c.id=p_certificate and e.is_active=true and e.section='academy'
   and e.xp_amount>0 and e.coins_amount=0 and e.rich_points_amount=0
 on conflict(idempotency_key) do nothing
$queue$;
revoke all on function rb_learning_internal.enqueue_certificate(uuid) from public,anon,authenticated;
create function rb_learning_internal.approve_review(p_request uuid) returns uuid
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
revoke all on function rb_learning_internal.approve_review(uuid) from public,anon,authenticated;
grant execute on function rb_learning_internal.approve_review(uuid) to authenticated;
create function public.rb_learning_approve_review(p_request uuid) returns uuid
language sql security invoker set search_path='' as $review$
 select rb_learning_internal.approve_review(p_request)
$review$;
revoke all on function public.rb_learning_approve_review(uuid) from public,anon,authenticated;
grant execute on function public.rb_learning_approve_review(uuid) to authenticated;
-- No production XP event registration or direct ledger writes. The trusted event
-- catalog must be configured and active before this contract can enqueue rewards.
-- Mutual mentorship consent is independent of certificate approval. Neither
-- consenting nor reading status creates a DM, grants a call, or sends coursework.
create table rb_learning_internal.mentor_consents (
 request_id uuid primary key references public.rb_learning_review_requests(id),
 instructor_id uuid not null references auth.users(id),
 learner_accepted boolean not null default false,
 instructor_accepted boolean not null default false
);
revoke all on rb_learning_internal.mentor_consents from public,anon,authenticated;
-- A revoked or reassigned review cannot inherit an earlier consent.
create function rb_learning_internal.reset_mentor_consent() returns trigger
language plpgsql security invoker set search_path='' as $reset$
begin
 if old.instructor_id is distinct from new.instructor_id or old.active is distinct from new.active then
  update rb_learning_internal.mentor_consents set learner_accepted=false,instructor_accepted=false where request_id=old.request_id;
 end if;
 return new;
end
$reset$;
revoke all on function rb_learning_internal.reset_mentor_consent() from public,anon,authenticated;
create trigger rb_learning_reset_mentor_consent after update of instructor_id,active on public.rb_learning_review_assignments for each row execute function rb_learning_internal.reset_mentor_consent();
create function rb_learning_internal.mentor_consent(p_request uuid,p_accept boolean default null) returns jsonb
language plpgsql security definer set search_path='' as $mentor$
declare v_user uuid:=auth.uid(); v_learner uuid; v_instructor uuid; v_consent rb_learning_internal.mentor_consents%rowtype; v_is_learner boolean;
begin
 if v_user is null or coalesce(auth.jwt()->>'is_anonymous','false')<>'false' then
  raise exception 'mentorship_not_authorized' using errcode='42501';
 end if;
 select r.user_id,a.instructor_id into v_learner,v_instructor
 from public.rb_learning_review_requests r join public.rb_learning_review_assignments a on a.request_id=r.id
 where r.id=p_request and a.active and r.user_id<>a.instructor_id and v_user in (r.user_id,a.instructor_id)
 for update of r,a;
 if not found then return jsonb_build_object('available',false); end if;
 v_is_learner:=v_user=v_learner;
 select * into v_consent from rb_learning_internal.mentor_consents where request_id=p_request and instructor_id=v_instructor;
 if p_accept is not null then
  if v_is_learner then
   insert into rb_learning_internal.mentor_consents(request_id,instructor_id,learner_accepted,instructor_accepted)
   values(p_request,v_instructor,p_accept,false)
   on conflict(request_id) do update set instructor_id=excluded.instructor_id,learner_accepted=excluded.learner_accepted,
    instructor_accepted=case when mentor_consents.instructor_id=excluded.instructor_id and excluded.learner_accepted then mentor_consents.instructor_accepted else false end;
  else
   update rb_learning_internal.mentor_consents set instructor_accepted=p_accept
   where request_id=p_request and instructor_id=v_instructor and learner_accepted;
  end if;
  select * into v_consent from rb_learning_internal.mentor_consents where request_id=p_request and instructor_id=v_instructor;
 end if;
 return jsonb_build_object('available',true,'learner_accepted',coalesce(v_consent.learner_accepted,false),
   'instructor_accepted',coalesce(v_consent.instructor_accepted,false),
   'peer',case when v_consent.learner_accepted and v_consent.instructor_accepted then case when v_is_learner then v_instructor else v_learner end else null end);
end
$mentor$;
revoke all on function rb_learning_internal.mentor_consent(uuid,boolean) from public,anon,authenticated;
grant execute on function rb_learning_internal.mentor_consent(uuid,boolean) to authenticated;
create function public.rb_learning_mentor_consent(p_request uuid,p_accept boolean default null) returns jsonb
language sql security invoker set search_path='' as $mentor$
 select rb_learning_internal.mentor_consent(p_request,p_accept)
$mentor$;
revoke all on function public.rb_learning_mentor_consent(uuid,boolean) from public,anon,authenticated;
grant execute on function public.rb_learning_mentor_consent(uuid,boolean) to authenticated;


INSERT INTO public.xp_events(event_key,title,section,xp_amount,coins_amount,rich_points_amount,is_active,cooldown_seconds,daily_limit,metadata)
VALUES('academy_certificate_verified','Verified Academy certificate','academy',25,0,0,true,0,0,jsonb_build_object('contract','verified_certificate_v1','source','reviewed_fixture'));
DO $rb_verify$ BEGIN
IF (SELECT count(*) FROM public.user_xp_ledger)<>489 OR (SELECT md5(string_agg(md5(to_jsonb(l)::text),',' ORDER BY id)) FROM public.user_xp_ledger l) IS DISTINCT FROM 'de9910983cc866afa6d844c46023fca1' THEN RAISE EXCEPTION 'Historical reward data changed'; END IF;
IF EXISTS(SELECT 1 FROM public.rb_learning_certificates) OR EXISTS(SELECT 1 FROM public.xp_event_queue WHERE event_key='academy_certificate_verified') THEN RAISE EXCEPTION 'Unexpected certificate or reward'; END IF;
IF has_function_privilege('authenticated','rb_learning_internal.enqueue_certificate(uuid)','EXECUTE') OR has_function_privilege('anon','public.rb_learning_approve_review(uuid)','EXECUTE') OR has_table_privilege('authenticated','public.rb_learning_certificates','INSERT') THEN RAISE EXCEPTION 'Certificate authorization boundary invalid'; END IF;
END $rb_verify$;