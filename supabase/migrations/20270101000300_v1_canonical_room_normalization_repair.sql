-- PRIVATE DRAFT. Canonical guest admission and room contract preservation.
-- Applies no data rewrite. Existing RLS still prevents direct non-host room UPDATE.
BEGIN;
DO $guard$
DECLARE d text;
BEGIN
 SELECT pg_get_functiondef(oid) INTO STRICT d FROM pg_proc WHERE oid='public.rb_normalize_game_room_write()'::regprocedure AND md5(prosrc)='6c9f29c096c5dbbf17c70a544907d168';
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid='public.rb_normalize_game_room_member_write()'::regprocedure AND md5(prosrc)='04f8a919bdddcb98f7b34c186598b2ae') THEN
   RAISE EXCEPTION 'Unexpected game member trigger; review';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.game_rooms'::regclass AND tgname='trg_rb_normalize_game_room_write' AND tgenabled='O') OR NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.game_room_members'::regclass AND tgname='trg_rb_normalize_game_room_member_write' AND tgenabled='O') THEN
   RAISE EXCEPTION 'Unexpected trigger state; review';
 END IF;
 d:=replace(d,$old$if auth.uid() is not null and new.host_user_id<>auth.uid() then raise exception 'Room owner mismatch'; end if;$old$,
 $new$if auth.uid() is not null then
    if TG_OP='INSERT' and new.host_user_id<>auth.uid() then raise exception 'Room owner mismatch'; end if;
    -- Existing UPDATE RLS restricts ordinary direct writes to host. The canonical definer RPC
    -- and member activity trigger may update room status/timestamps for admitted guest.
    if TG_OP='UPDATE' then
      if new.host_user_id IS DISTINCT FROM old.host_user_id OR
         new.game_id IS DISTINCT FROM old.game_id OR new.game_key IS DISTINCT FROM old.game_key OR
         new.room_code IS DISTINCT FROM old.room_code then
        raise exception 'Room identity mismatch';
      end if;
      if new.host_user_id<>auth.uid() then
        -- Nested member trigger writes only activity timestamp fields, before its new member row
        -- is visible. No application-provided session flag can manufacture trigger depth.
        if pg_catalog.pg_trigger_depth()>1 AND
           (to_jsonb(new)-array['updated_at','last_activity_at'])=(to_jsonb(old)-array['updated_at','last_activity_at']) then
          null;
        elsif EXISTS(SELECT 1 FROM public.game_room_members m WHERE m.room_id=old.id AND m.user_id=auth.uid() AND m.status IN ('active','ready','left'))
          AND (new.status=old.status OR (old.status='waiting' AND new.status='active'))
          AND (new.game_state IS NOT DISTINCT FROM old.game_state OR old.game_key IN ('money-road-runner','market-flip'))
          AND (to_jsonb(new)-array['status','game_state','updated_at','last_activity_at','ended_at'])=(to_jsonb(old)-array['status','game_state','updated_at','last_activity_at','ended_at']) then
          null;
        else raise exception 'Room owner mismatch'; end if;
      end if;
    end if;
  end if;$new$);
 d:=replace(d,$old$new.metadata:=coalesce(new.metadata,'{}'::jsonb)||jsonb_build_object('contract','rb-game-room-v2','game_slug',g.slug);$old$,
 $new$new.metadata:=(CASE WHEN jsonb_typeof(new.metadata)='object' THEN new.metadata ELSE '{}'::jsonb END)||
    jsonb_build_object('contract',
      CASE WHEN (g.slug,new.room_type,new.metadata->>'contract') IN (
       ('vault-unlock','private','vault-eclipse-practice-v1'),
       ('portal-room-rush','private','portal-rift-expedition-v1'),
       ('avatar-free-roam','private','avatar-living-universe-practice-v1'),
       ('empire-builder','private','empire-v2-practice'),
       ('dj-radio-run','private','dj-score-relay-v1'),
       ('cash-rain-catcher','private','cash-rain-score-relay-v1'),
       ('treehouse-ride','private','treehouse-score-relay-v1'),
       ('rich-court-king','private','court-score-relay-v1'),
       ('smoke-city-hustle','smoke_city_crew_presence','smoke-city-crew-presence-v1'),
       ('smoke-room-cards','smoke_cards_share','smoke-cards-share-v1'),
       ('studio-showdown','studio_score_relay','studio-score-relay-v1'),
       ('diamond-bat-flip','diamond_score_challenge','diamond-score-challenge-v1'),
       ('portal-dash','portal_dash_score_relay','portal-dash-score-relay-v1'))
      THEN new.metadata->>'contract' ELSE 'rb-game-room-v2' END,
      'game_slug',g.slug);$new$);
 -- For exact checked body, both source fragments must occur and be replaced.
 IF strpos(d,'pg_catalog.pg_trigger_depth()>1')=0 OR strpos(d,'jsonb_typeof(new.metadata)')=0 THEN
   RAISE EXCEPTION 'Normalizing trigger replacement failed';
 END IF;
 EXECUTE d;
END $guard$;
COMMIT;

