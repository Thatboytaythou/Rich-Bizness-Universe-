-- DEVELOPMENT PROPOSAL ONLY. Do not apply in production without review.
-- Selective recovery from 20261129125800_v1_canonical_xp_projection_fix.sql.
-- Preconditions: existing user_levels identity-sync trigger has been inspected;
-- no existing balances, ledger records, or Profile/Avatar metadata are backfilled.
begin;
do $guard$begin
 if not exists(select 1 from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relname='user_levels' and t.tgname='trg_user_levels_identity_sync' and t.tgenabled in ('O','A') and t.tgfoid=to_regprocedure('public.rb_sync_level_identity()'))
 then raise exception 'canonical projection trigger not available'; end if;
end$guard$;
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
-- The existing queue processor is server-owned.
revoke all on function public.rb_apply_xp_queue_row(uuid) from public,anon,authenticated;

-- Review-only fixture proposal. Never use as a live migration.
DO $guard$
BEGIN
  IF current_database() <> 'rb_profile_fixture' OR current_user <> 'postgres' OR inet_server_addr() IS NOT NULL THEN RAISE EXCEPTION 'Disposable socket fixture required'; END IF;
  IF EXISTS (SELECT 1 FROM pg_proc WHERE oid IN (to_regprocedure('public.rb_queue_profile_update_xp()'),to_regprocedure('public.rb_apply_xp_queue_row(uuid)')) AND pg_get_userbyid(proowner) <> current_user) THEN
    RAISE EXCEPTION 'Unexpected canonical XP function owner';
  END IF;
  IF (SELECT count(*) FROM public.xp_events WHERE section='profile' AND
      ((event_key='profile_complete' AND is_active AND xp_amount=150 AND rich_points_amount=150 AND coins_amount=10 AND cooldown_seconds=0 AND daily_limit=1)
       OR (event_key='profile_updated' AND is_active AND xp_amount=10 AND rich_points_amount=3 AND coins_amount=0 AND cooldown_seconds=60 AND daily_limit=10)
       OR (event_key='profile_completed' AND is_active=false))) <> 3 THEN RAISE EXCEPTION 'Profile XP catalog drift'; END IF;
  IF EXISTS (SELECT 1 FROM public.xp_event_queue WHERE event_key IN ('profile_complete','profile_completed','profile_updated') AND status NOT IN ('awarded','rejected','failed')) THEN RAISE EXCEPTION 'Unresolved historical Profile queue'; END IF;
  IF EXISTS (SELECT 1 FROM public.xp_rule_bindings WHERE is_active AND (source_table='profiles' OR event_key IN ('profile_complete','profile_completed','profile_updated'))) THEN RAISE EXCEPTION 'Overlapping Profile XP binding'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.profiles'::regclass AND tgname='trg_profiles_xp_completion' AND tgfoid=to_regprocedure('public.rb_award_profile_completion()') AND tgenabled IN ('O','A')) OR
     NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='public.profiles'::regclass AND tgname='trg_profiles_xp_update_queue' AND tgfoid=to_regprocedure('public.rb_queue_profile_update_xp()') AND tgenabled IN ('O','A')) THEN RAISE EXCEPTION 'Unexpected Profile trigger ownership'; END IF;
END $guard$;
CREATE SCHEMA rb_profile_xp_private;
REVOKE ALL ON SCHEMA rb_profile_xp_private FROM PUBLIC, anon, authenticated, service_role;
CREATE TABLE rb_profile_xp_private.reward_state (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  completion_seen boolean NOT NULL,
  observed_fields text[] NOT NULL DEFAULT ARRAY[]::text[]
);
ALTER TABLE rb_profile_xp_private.reward_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE rb_profile_xp_private.reward_state FROM PUBLIC, anon, authenticated, service_role;
CREATE FUNCTION rb_profile_xp_private.enriched_fields(p public.profiles)
RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path TO '' AS $fn$
 SELECT ARRAY(SELECT f.key FROM (VALUES
  ('bio', char_length(regexp_replace(coalesce((p).bio,''),'[[:space:]]','','g')) >= 20),
  ('avatar_url', coalesce(btrim((p).avatar_url),'') ~* '^https?://[^[:space:]]+$'),
  ('banner_url', coalesce(btrim((p).banner_url),'') ~* '^https?://[^[:space:]]+$'),
  ('website_url', coalesce(btrim((p).website_url),'') ~* '^https?://[^[:space:]]+$'),
  ('instagram_url', coalesce(btrim((p).instagram_url),'') ~* '^https?://[^[:space:]]+$'),
  ('youtube_url', coalesce(btrim((p).youtube_url),'') ~* '^https?://[^[:space:]]+$'),
  ('tiktok_url', coalesce(btrim((p).tiktok_url),'') ~* '^https?://[^[:space:]]+$'),
  ('facebook_url', coalesce(btrim((p).facebook_url),'') ~* '^https?://[^[:space:]]+$'),
  ('snapchat_url', coalesce(btrim((p).snapchat_url),'') ~* '^https?://[^[:space:]]+$')
 ) AS f(key,valid) WHERE f.valid ORDER BY f.key);
$fn$;
REVOKE ALL ON FUNCTION rb_profile_xp_private.enriched_fields(public.profiles) FROM PUBLIC, anon, authenticated, service_role;
CREATE FUNCTION rb_profile_xp_private.guard_completion_flags()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $fn$
BEGIN
 IF current_user IN ('anon','authenticated') THEN
  IF TG_OP='INSERT' THEN
   IF coalesce(NEW.has_profile_identity,false) OR NEW.onboarding_state='complete' THEN RAISE EXCEPTION 'Use Rich ID completion RPC' USING ERRCODE='42501'; END IF;
  ELSIF NEW.has_profile_identity IS DISTINCT FROM OLD.has_profile_identity OR NEW.onboarding_state IS DISTINCT FROM OLD.onboarding_state THEN RAISE EXCEPTION 'Use Rich ID completion RPC' USING ERRCODE='42501';
  END IF;
 END IF;
 RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION rb_profile_xp_private.guard_completion_flags() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER rb_profile_xp_guard_completion BEFORE INSERT OR UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION rb_profile_xp_private.guard_completion_flags();
DROP TRIGGER trg_profiles_xp_completion ON public.profiles;
CREATE OR REPLACE FUNCTION public.rb_queue_profile_update_xp()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE
 old_fields text[] := rb_profile_xp_private.enriched_fields(OLD);
 new_fields text[] := rb_profile_xp_private.enriched_fields(NEW);
 prior rb_profile_xp_private.reward_state%ROWTYPE;
 fresh text[];
 is_owner boolean := coalesce(auth.uid()=NEW.id,false);
 was_complete boolean := coalesce(OLD.has_profile_identity,false);
 now_complete boolean := coalesce(NEW.has_profile_identity,false);
 eligible_identity boolean;
 qid uuid;
BEGIN
 IF old_fields=new_fields AND was_complete=now_complete THEN RETURN NEW; END IF;
 INSERT INTO rb_profile_xp_private.reward_state(user_id,completion_seen,observed_fields)
 VALUES(NEW.id,was_complete OR EXISTS(SELECT 1 FROM public.user_xp_ledger l WHERE l.user_id=NEW.id AND l.event_key IN ('profile_complete','profile_completed')),old_fields)
 ON CONFLICT(user_id) DO NOTHING;
 SELECT * INTO STRICT prior FROM rb_profile_xp_private.reward_state WHERE user_id=NEW.id FOR UPDATE;
 SELECT ARRAY(SELECT f FROM unnest(new_fields) AS u(f) WHERE NOT(f=ANY(prior.observed_fields)) AND NOT(f=ANY(old_fields)) ORDER BY f) INTO fresh;
 UPDATE rb_profile_xp_private.reward_state SET
   completion_seen=prior.completion_seen OR was_complete OR now_complete,
   observed_fields=ARRAY(SELECT DISTINCT f FROM unnest(prior.observed_fields||old_fields||new_fields) AS u(f) ORDER BY f)
 WHERE user_id=NEW.id;
 eligible_identity := coalesce(NEW.username,'') ~ '^[a-z0-9_]{3,30}$'
   AND char_length(btrim(coalesce(NEW.display_name,''))) BETWEEN 1 AND 60
   AND coalesce(NEW.onboarding_state,'')='complete';
 IF NOT is_owner OR NOT eligible_identity OR NOT now_complete THEN RETURN NEW; END IF;
 IF NOT was_complete AND NOT prior.completion_seen THEN
   INSERT INTO public.xp_event_queue(user_id,event_key,section,source_table,source_id,status,idempotency_key,payload)
   VALUES(NEW.id,'profile_complete','profile','profiles',NEW.id,'queued',
     'profile_complete:v2:'||NEW.id::text,jsonb_build_object('contract','profile_reward_v2','source_action','initial_completion'))
   ON CONFLICT(idempotency_key) DO NOTHING;
   RETURN NEW;
 END IF;
 IF was_complete AND prior.completion_seen AND cardinality(fresh)>0 THEN
   qid:=gen_random_uuid();
   INSERT INTO public.xp_event_queue(id,user_id,event_key,section,source_table,source_id,status,idempotency_key,payload)
   VALUES(qid,NEW.id,'profile_updated','profile','xp_event_queue',qid,'queued',
     'profile_updated:v2:'||qid::text,jsonb_build_object('contract','profile_reward_v2','source_action','first_enrichment','fields',to_jsonb(fresh)));
 END IF;
 RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION public.rb_queue_profile_update_xp() FROM PUBLIC, anon, authenticated;

commit;
