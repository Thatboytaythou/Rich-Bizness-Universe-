-- Scope privacy to newly created Rift Expedition rooms only.
-- Old Portal Room Rush rooms and every other game retain their existing behavior.
-- No existing records are updated/deleted. Canonical room RPC remains unchanged.
CREATE SCHEMA IF NOT EXISTS rb_rift_security;
REVOKE ALL ON SCHEMA rb_rift_security FROM PUBLIC;
GRANT USAGE ON SCHEMA rb_rift_security TO anon, authenticated;

CREATE OR REPLACE FUNCTION rb_rift_security.room_permission(p_room uuid, p_access text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT CASE
    WHEN NOT EXISTS (
      SELECT 1 FROM public.game_rooms r
      WHERE r.id=p_room AND r.game_key='portal-room-rush'
        AND r.metadata->>'contract'='portal-rift-expedition-v1'
    ) THEN true
    WHEN p_access='read' AND auth.uid() IS NOT NULL THEN EXISTS (
      SELECT 1 FROM public.game_room_members m
      WHERE m.room_id=p_room AND m.user_id=auth.uid()
        AND m.status IN ('active','ready')
    )
    WHEN p_access='move' AND auth.uid() IS NOT NULL THEN EXISTS (
      SELECT 1 FROM public.game_room_members m
      WHERE m.room_id=p_room AND m.user_id=auth.uid()
        AND m.status IN ('active','ready') AND m.role IN ('host','player')
    )
    ELSE false
  END
$$;
REVOKE ALL ON FUNCTION rb_rift_security.room_permission(uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION rb_rift_security.room_permission(uuid,text) TO anon, authenticated;

-- Restrictive policies AND with the existing permissive rules, rather than
-- accidentally leaving the existing broad public SELECT policy in effect.
CREATE POLICY portal_rift_room_read ON public.game_rooms AS RESTRICTIVE
FOR SELECT TO PUBLIC USING (rb_rift_security.room_permission(id,'read'));
CREATE POLICY portal_rift_room_direct_insert ON public.game_rooms AS RESTRICTIVE
FOR INSERT TO PUBLIC WITH CHECK (
  NOT (game_key IS NOT DISTINCT FROM 'portal-room-rush' AND COALESCE(metadata->>'contract','')='portal-rift-expedition-v1')
);
CREATE POLICY portal_rift_room_direct_update ON public.game_rooms AS RESTRICTIVE
FOR UPDATE TO PUBLIC USING (rb_rift_security.room_permission(id,'direct'))
WITH CHECK (
  rb_rift_security.room_permission(id,'direct')
  AND NOT (game_key IS NOT DISTINCT FROM 'portal-room-rush' AND COALESCE(metadata->>'contract','')='portal-rift-expedition-v1')
);
CREATE POLICY portal_rift_room_direct_delete ON public.game_rooms AS RESTRICTIVE
FOR DELETE TO PUBLIC USING (rb_rift_security.room_permission(id,'direct'));

CREATE POLICY portal_rift_member_read ON public.game_room_members AS RESTRICTIVE
FOR SELECT TO PUBLIC USING (rb_rift_security.room_permission(room_id,'read'));
CREATE POLICY portal_rift_member_direct_insert ON public.game_room_members AS RESTRICTIVE
FOR INSERT TO PUBLIC WITH CHECK (rb_rift_security.room_permission(room_id,'direct'));
CREATE POLICY portal_rift_member_direct_update ON public.game_room_members AS RESTRICTIVE
FOR UPDATE TO PUBLIC USING (rb_rift_security.room_permission(room_id,'direct'))
WITH CHECK (rb_rift_security.room_permission(room_id,'direct'));
CREATE POLICY portal_rift_member_direct_delete ON public.game_room_members AS RESTRICTIVE
FOR DELETE TO PUBLIC USING (rb_rift_security.room_permission(room_id,'direct'));

CREATE POLICY portal_rift_move_read ON public.game_moves AS RESTRICTIVE
FOR SELECT TO PUBLIC USING (rb_rift_security.room_permission(room_id,'read'));
CREATE POLICY portal_rift_move_insert ON public.game_moves AS RESTRICTIVE
FOR INSERT TO PUBLIC WITH CHECK (rb_rift_security.room_permission(room_id,'move'));
CREATE POLICY portal_rift_move_direct_update ON public.game_moves AS RESTRICTIVE
FOR UPDATE TO PUBLIC USING (rb_rift_security.room_permission(room_id,'direct'))
WITH CHECK (rb_rift_security.room_permission(room_id,'direct'));
CREATE POLICY portal_rift_move_direct_delete ON public.game_moves AS RESTRICTIVE
FOR DELETE TO PUBLIC USING (rb_rift_security.room_permission(room_id,'direct'));
