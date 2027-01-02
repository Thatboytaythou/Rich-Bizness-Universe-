-- Private, opt-in quick-chat pilot. No existing room, score, account or reward rows are modified.
CREATE SCHEMA rb_game_chat;
REVOKE ALL ON SCHEMA rb_game_chat FROM PUBLIC, anon, authenticated;
CREATE TABLE rb_game_chat.consent(room_id uuid NOT NULL REFERENCES public.game_rooms(id) ON DELETE CASCADE,user_id uuid NOT NULL,enabled_until timestamptz NOT NULL,muted boolean NOT NULL DEFAULT false,PRIMARY KEY(room_id,user_id));
CREATE TABLE rb_game_chat.blocks(owner_id uuid NOT NULL,peer_id uuid NOT NULL,PRIMARY KEY(owner_id,peer_id),CHECK(owner_id<>peer_id));
CREATE TABLE rb_game_chat.messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),room_id uuid NOT NULL REFERENCES public.game_rooms(id) ON DELETE CASCADE,sender_id uuid NOT NULL,phrase text NOT NULL CHECK(phrase IN ('Ready!','Follow me','Need help','Nice work!','Wait a moment','Great game!')),created_at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE INDEX game_chat_room_recent ON rb_game_chat.messages(room_id,created_at DESC);
CREATE INDEX game_chat_sender_recent ON rb_game_chat.messages(sender_id,created_at DESC);
CREATE TABLE rb_game_chat.reports(message_id uuid NOT NULL REFERENCES rb_game_chat.messages(id),reporter_id uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(message_id,reporter_id));
ALTER TABLE rb_game_chat.consent ENABLE ROW LEVEL SECURITY;
ALTER TABLE rb_game_chat.blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE rb_game_chat.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE rb_game_chat.reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA rb_game_chat FROM PUBLIC, anon, authenticated;
CREATE FUNCTION public.rb_game_quick_chat(p_action text,p_room_id uuid,p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); peer uuid; enabled boolean; muted boolean; paired boolean; v_now timestamptz:=clock_timestamp(); message_id uuid; body text; feed jsonb:='[]'::jsonb;
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
 -- Lock in the same order as canonical join/leave; no membership spoofing.
 PERFORM 1 FROM public.game_rooms r WHERE r.id=p_room_id AND r.game_key='portal-room-rush' AND r.room_type='private' AND r.max_players=2 AND r.metadata->>'contract'='portal-rift-expedition-v1' AND r.status IN ('open','waiting','active') AND r.ended_at IS NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Room chat unavailable' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.game_room_members m WHERE m.room_id=p_room_id AND m.user_id=u AND m.role IN ('host','player') AND m.status IN ('active','ready');
 IF NOT FOUND THEN RAISE EXCEPTION 'Room chat unavailable' USING ERRCODE='42501'; END IF;
 SELECT m.user_id INTO peer FROM public.game_room_members m WHERE m.room_id=p_room_id AND m.user_id<>u AND m.role IN ('host','player') AND m.status IN ('active','ready') LIMIT 1;
 IF p_action IN ('enable','heartbeat') THEN
   IF p_action='enable' THEN INSERT INTO rb_game_chat.consent(room_id,user_id,enabled_until) VALUES(p_room_id,u,v_now+interval '20 seconds') ON CONFLICT(room_id,user_id) DO UPDATE SET enabled_until=excluded.enabled_until;
   ELSE UPDATE rb_game_chat.consent SET enabled_until=v_now+interval '20 seconds' WHERE room_id=p_room_id AND user_id=u AND enabled_until>v_now; END IF;
 ELSIF p_action='disable' THEN UPDATE rb_game_chat.consent SET enabled_until=v_now WHERE room_id=p_room_id AND user_id=u;
 ELSIF p_action='mute' THEN UPDATE rb_game_chat.consent SET muted=(p_payload->>'muted')::boolean WHERE room_id=p_room_id AND user_id=u;
 ELSIF p_action='block' AND peer IS NOT NULL THEN INSERT INTO rb_game_chat.blocks(owner_id,peer_id) VALUES(u,peer) ON CONFLICT DO NOTHING;
 ELSIF p_action='unblock' AND peer IS NOT NULL THEN DELETE FROM rb_game_chat.blocks WHERE owner_id=u AND peer_id=peer;
 ELSIF p_action NOT IN ('snapshot','send','report') THEN RAISE EXCEPTION 'Unsupported chat action'; END IF;
 SELECT COALESCE(c.enabled_until>v_now,false),c.muted INTO enabled,muted FROM rb_game_chat.consent c WHERE c.room_id=p_room_id AND c.user_id=u;
 enabled:=COALESCE(enabled,false); muted:=COALESCE(muted,false);
 paired:=enabled AND peer IS NOT NULL AND EXISTS(SELECT 1 FROM rb_game_chat.consent c WHERE c.room_id=p_room_id AND c.user_id=peer AND c.enabled_until>v_now) AND NOT EXISTS(SELECT 1 FROM rb_game_chat.blocks b WHERE (b.owner_id=u AND b.peer_id=peer) OR (b.owner_id=peer AND b.peer_id=u));
 IF p_action='send' THEN
   IF NOT paired OR muted THEN RAISE EXCEPTION 'Both players must enable chat' USING ERRCODE='42501'; END IF;
   body:=p_payload->>'phrase';
   IF body IS NULL OR body NOT IN ('Ready!','Follow me','Need help','Nice work!','Wait a moment','Great game!') THEN RAISE EXCEPTION 'Use a safe quick-chat phrase'; END IF;
   PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('rb-game-chat:'||u::text,0));
   IF (SELECT count(*) FROM rb_game_chat.messages m WHERE m.sender_id=u AND m.created_at>v_now-interval '10 seconds')>=3 OR (SELECT count(*) FROM rb_game_chat.messages m WHERE m.sender_id=u AND m.created_at>v_now-interval '1 minute')>=20 THEN RAISE EXCEPTION 'Chat sending too quickly'; END IF;
   INSERT INTO rb_game_chat.messages(room_id,sender_id,phrase) VALUES(p_room_id,u,body);
 ELSIF p_action='report' THEN
   message_id:=(p_payload->>'message_id')::uuid;
   IF NOT enabled OR NOT EXISTS(SELECT 1 FROM rb_game_chat.messages m WHERE m.id=message_id AND m.room_id=p_room_id AND m.sender_id=peer AND m.created_at>v_now-interval '24 hours') THEN RAISE EXCEPTION 'Message unavailable' USING ERRCODE='42501'; END IF;
   INSERT INTO rb_game_chat.reports(message_id,reporter_id) VALUES(message_id,u) ON CONFLICT DO NOTHING;
   IF FOUND THEN
     -- Only the selected allowlisted phrase reaches the existing protected moderation queue.
     INSERT INTO public.moderation_reports(reporter_id,reported_user_id,target_table,target_id,reason,details,status,priority,metadata)
     SELECT (SELECT id FROM public.profiles WHERE id=u),(SELECT id FROM public.profiles WHERE id=peer),
       'rb_game_chat.messages',m.id,'Private game chat report','Portal Rift quick-chat phrase: '||m.phrase,'open','normal',jsonb_build_object('source','private_quick_chat','game_slug','portal-room-rush')
       FROM rb_game_chat.messages m WHERE m.id=message_id;
   END IF;
 END IF;
 IF paired AND NOT muted THEN
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id',m.id,'mine',m.sender_id=u,'phrase',m.phrase,'reported',EXISTS(SELECT 1 FROM rb_game_chat.reports rp WHERE rp.message_id=m.id AND rp.reporter_id=u)) ORDER BY m.created_at),'[]'::jsonb) INTO feed
   FROM (SELECT * FROM rb_game_chat.messages WHERE room_id=p_room_id AND sender_id IN(u,peer) AND created_at>v_now-interval '24 hours' ORDER BY created_at DESC LIMIT 24) m;
 END IF;
 RETURN jsonb_build_object('enabled',enabled,'paired',paired,'muted',muted,'blocked',EXISTS(SELECT 1 FROM rb_game_chat.blocks b WHERE b.owner_id=u AND b.peer_id=peer),'messages',feed);
END $$;
REVOKE ALL ON FUNCTION public.rb_game_quick_chat(text,uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rb_game_quick_chat(text,uuid,jsonb) TO authenticated;
