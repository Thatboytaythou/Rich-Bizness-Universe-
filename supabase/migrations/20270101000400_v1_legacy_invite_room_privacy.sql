-- PRIVATE DRAFT ONLY: explicit invite rooms; no application of this file to production.
-- Preserve unresolved public/realtime/ranked/score_race/board discovery until separately approved.
BEGIN;
CREATE SCHEMA IF NOT EXISTS rb_invite_security;
REVOKE ALL ON SCHEMA rb_invite_security FROM PUBLIC;
GRANT USAGE ON SCHEMA rb_invite_security TO anon,authenticated;
CREATE FUNCTION rb_invite_security.is_invite(p_game text,p_type text,p_meta jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT coalesce(p_type='private',false)
 OR coalesce((p_game,p_type) IN (
 ('diamond-bat-flip','diamond_score_challenge'),
 ('studio-showdown','studio_score_relay'),
 ('smoke-city-hustle','smoke_city_crew_presence'),
 ('smoke-room-cards','smoke_cards_share'),
 ('portal-dash','portal_dash_score_relay')),false)
 OR coalesce((p_game,p_meta->>'contract') IN (
 ('vault-unlock','vault-eclipse-practice-v1'),
 ('portal-room-rush','portal-rift-expedition-v1'),
 ('avatar-free-roam','avatar-living-universe-practice-v1')),false)
$$;
REVOKE ALL ON FUNCTION rb_invite_security.is_invite(text,text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION rb_invite_security.is_invite(text,text,jsonb) TO anon,authenticated;
-- SECURITY DEFINER deliberately performs only a boolean authorization lookup, avoiding mutual RLS
-- recursion between rooms and members. No row contents returned. Never trust a caller-supplied uid.
CREATE FUNCTION rb_invite_security.room_permission(p_room uuid,p_access text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce((SELECT CASE
 WHEN NOT rb_invite_security.is_invite(r.game_key,r.room_type,r.metadata) THEN true
 WHEN p_access='read' AND auth.uid() IS NOT NULL THEN
 (r.host_user_id=auth.uid() OR EXISTS (
 SELECT 1 FROM public.game_room_members m WHERE m.room_id=r.id AND m.user_id=auth.uid()
 AND m.status IN ('active','ready')))
 WHEN p_access='move' AND auth.uid() IS NOT NULL THEN
 (r.status IN ('open','waiting','active') AND EXISTS (
 SELECT 1 FROM public.game_room_members m WHERE m.room_id=r.id AND m.user_id=auth.uid()
 AND m.status IN ('active','ready') AND m.role IN ('host','player')))
 ELSE false END FROM public.game_rooms r WHERE r.id=p_room),false)
$$;
REVOKE ALL ON FUNCTION rb_invite_security.room_permission(uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION rb_invite_security.room_permission(uuid,text) TO anon,authenticated;
-- Same restriction must be observed by SECURITY DEFINER catalog RPCs, including the earlier
-- narrower Vault/Rift/Avatar contracts whose RLS would otherwise be bypassed.
CREATE FUNCTION rb_invite_security.catalog_read(p_room uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT rb_invite_security.room_permission(p_room,'read')
 AND rb_vault_security.room_permission(p_room,'read')
 AND rb_rift_security.room_permission(p_room,'read')
 AND rb_afr_security.room_permission(p_room,'read')
$$;
REVOKE ALL ON FUNCTION rb_invite_security.catalog_read(uuid) FROM PUBLIC;
-- Restrictive policies AND with existing permissive policies; no replacement of existing rules.
CREATE POLICY legacy_invite_room_select ON public.game_rooms AS RESTRICTIVE FOR SELECT TO anon,authenticated USING (rb_invite_security.room_permission(id,'read'));
CREATE POLICY legacy_invite_member_select ON public.game_room_members AS RESTRICTIVE FOR SELECT TO anon,authenticated USING (rb_invite_security.room_permission(room_id,'read'));
CREATE POLICY legacy_invite_move_select ON public.game_moves AS RESTRICTIVE FOR SELECT TO anon,authenticated USING (rb_invite_security.room_permission(room_id,'read'));
-- Canonical RPC owns invite create/join/leave; direct admission can defeat read privacy otherwise.
CREATE POLICY legacy_invite_room_insert ON public.game_rooms AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (NOT rb_invite_security.is_invite(game_key,room_type,metadata));
CREATE POLICY legacy_invite_room_update ON public.game_rooms AS RESTRICTIVE FOR UPDATE TO authenticated USING (rb_invite_security.room_permission(id,'direct')) WITH CHECK (rb_invite_security.room_permission(id,'direct') AND NOT rb_invite_security.is_invite(game_key,room_type,metadata));
CREATE POLICY legacy_invite_room_delete ON public.game_rooms AS RESTRICTIVE FOR DELETE TO authenticated USING (rb_invite_security.room_permission(id,'direct'));
CREATE POLICY legacy_invite_member_insert ON public.game_room_members AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (rb_invite_security.room_permission(room_id,'direct'));
CREATE POLICY legacy_invite_member_update ON public.game_room_members AS RESTRICTIVE FOR UPDATE TO authenticated USING (rb_invite_security.room_permission(room_id,'direct')) WITH CHECK (rb_invite_security.room_permission(room_id,'direct'));
CREATE POLICY legacy_invite_member_delete ON public.game_room_members AS RESTRICTIVE FOR DELETE TO authenticated USING (rb_invite_security.room_permission(room_id,'direct'));
CREATE POLICY legacy_invite_move_insert ON public.game_moves AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (rb_invite_security.room_permission(room_id,'move'));
CREATE POLICY legacy_invite_move_update ON public.game_moves AS RESTRICTIVE FOR UPDATE TO authenticated USING (rb_invite_security.room_permission(room_id,'direct')) WITH CHECK (rb_invite_security.room_permission(room_id,'direct'));
CREATE POLICY legacy_invite_move_delete ON public.game_moves AS RESTRICTIVE FOR DELETE TO authenticated USING (rb_invite_security.room_permission(room_id,'direct'));

-- Guard exact production function bodies. Do not overwrite any concurrent change.
DO $guard$
DECLARE sig text; old_text text; new_text text; src_hash text; definition text;
BEGIN
 FOR sig,src_hash,old_text,new_text IN (VALUES
 ('public.rb_gaming_snapshot()','cf38b50d133ffca7ddc468e488b23a07',
  $old$from public.game_rooms r where r.status in ('open','waiting','active') limit 100$old$,
  $new$from public.game_rooms r where r.status in ('open','waiting','active') AND rb_invite_security.catalog_read(r.id) limit 100$new$),
 ('public.rb_gaming_snapshot(uuid,integer,uuid)','2d7ae5c96a3405c0718beba5d6b8f311',
  $old$from public.game_rooms r
      where r.status in ('open','waiting','active')$old$,
  $new$from public.game_rooms r
      where r.status in ('open','waiting','active') AND rb_invite_security.catalog_read(r.id)$new$),
 ('public.rb_media_universe_snapshot()','ec920ac0fe593632ff12bff675ff5df0',
  $old$from game_rooms r where lower(coalesce(r.status,'open')) in ('open','waiting','active') limit 30$old$,
  $new$from public.game_rooms r where lower(coalesce(r.status,'open')) in ('open','waiting','active') AND rb_invite_security.catalog_read(r.id) limit 30$new$),
 ('public.rb_game_room_action(text,text,jsonb)','3da61449d0011f36c94837b7ba87de4f',
  $old$not exists(select 1 from public.game_room_members m where m.room_id=r.id and m.user_id=u) then raise exception 'Room membership required'$old$,
  $new$not exists(select 1 from public.game_room_members m where m.room_id=r.id and m.user_id=u
    AND (NOT rb_invite_security.is_invite(r.game_key,r.room_type,r.metadata) OR m.status IN ('active','ready'))) then raise exception 'Room membership required'$new$)
 ) LOOP
 SELECT md5(p.prosrc),pg_get_functiondef(p.oid) INTO STRICT src_hash,definition
 FROM pg_proc p WHERE p.oid=sig::regprocedure AND md5(p.prosrc)=src_hash;
 IF (length(definition)-length(replace(definition,old_text,'')))<>length(old_text) THEN
   RAISE EXCEPTION 'Unexpected body fragment in %',sig;
 END IF;
 EXECUTE replace(definition,old_text,new_text);
 END LOOP;
END $guard$;
COMMIT;

