-- Private Crown Connect Four spectator leases; no changes to game state or reward records.
-- Only the independently authenticated server endpoint may invoke this RPC.
BEGIN;
CREATE TABLE public.rb_crown_spectator_consents (
 room_code text NOT NULL CHECK (room_code ~ '^[A-F0-9]{12}$'),
 seat smallint NOT NULL CHECK (seat IN (1,2)),
 actor uuid NOT NULL,
 round integer NOT NULL CHECK (round > 0),
 viewer uuid NOT NULL CHECK (viewer <> actor),
 watch_hash text NOT NULL CHECK (watch_hash ~ '^[0-9a-f]{64}$'),
 lease_id uuid NOT NULL,
 expires_at timestamptz NOT NULL,
 PRIMARY KEY(room_code, seat)
);
CREATE INDEX rb_crown_spectator_watch_idx ON public.rb_crown_spectator_consents(viewer,watch_hash,expires_at);
ALTER TABLE public.rb_crown_spectator_consents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.rb_crown_spectator_consents FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.rb_crown_spectator_action(p_action text,p_actor uuid,p_code text,p_round integer,p_viewer uuid,p_hash text,p_lease uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE r record; me smallint; partner uuid; expiry timestamptz; matches integer; selected_code text; selected_round integer; now_at timestamptz := clock_timestamp();
BEGIN
 IF p_actor IS NULL OR p_action IS NULL OR p_action NOT IN ('watch','allow','renew','revoke','status') THEN RETURN jsonb_build_object('ok',false); END IF;
 IF p_action='watch' THEN
  IF p_code IS NOT NULL OR p_round IS NOT NULL OR p_lease IS NOT NULL OR p_viewer IS DISTINCT FROM p_actor OR coalesce(p_hash,'') !~ '^[0-9a-f]{64}$' THEN RETURN jsonb_build_object('ok',false); END IF;
  -- Derive access and board from one statement snapshot. No player room code, identity, or mutation is returned.
  SELECT count(*)::integer,min(q.code),min(q.round) INTO matches,selected_code,selected_round FROM (
   SELECT gr.code,a.round FROM public.rb_crown_spectator_consents a JOIN public.rb_crown_spectator_consents b ON a.room_code=b.room_code AND a.round=b.round AND a.seat=1 AND b.seat=2
   JOIN public.crown_connect_four_rooms gr ON gr.code=a.room_code
   WHERE gr.expires_at>now_at AND gr.state->>'round'=a.round::text AND gr.state->>'owner'=a.actor::text AND gr.state->>'guest'=b.actor::text
    AND a.actor<>p_actor AND b.actor<>p_actor AND a.viewer=p_actor AND b.viewer=p_actor AND a.watch_hash=p_hash AND b.watch_hash=p_hash AND a.expires_at>now_at AND b.expires_at>now_at LIMIT 2
  ) q;
  IF matches<>1 THEN RETURN jsonb_build_object('ok',false); END IF;
  -- Lock consent operations for this match before rechecking, so a completed revocation cannot be followed by a stale successful read.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('rb-crown-watch:'||selected_code,0));
  now_at:=clock_timestamp();
  SELECT gr.state->'position' AS position,gr.version,a.round INTO r FROM public.crown_connect_four_rooms gr JOIN public.rb_crown_spectator_consents a ON a.room_code=gr.code AND a.seat=1 JOIN public.rb_crown_spectator_consents b ON a.room_code=b.room_code AND b.seat=2 AND a.round=b.round
   WHERE gr.code=selected_code AND gr.expires_at>now_at AND a.round=selected_round AND gr.state->>'round'=a.round::text AND gr.state->>'owner'=a.actor::text AND gr.state->>'guest'=b.actor::text AND a.actor<>p_actor AND b.actor<>p_actor AND a.viewer=p_actor AND b.viewer=p_actor AND a.watch_hash=p_hash AND b.watch_hash=p_hash AND a.expires_at>now_at AND b.expires_at>now_at;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false); END IF;
  RETURN jsonb_build_object('ok',true,'position',r.position,'version',r.version,'round',r.round);
 END IF;
 IF coalesce(p_code,'') !~ '^[A-F0-9]{12}$' OR p_round IS NULL OR p_round<1 THEN RETURN jsonb_build_object('ok',false); END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('rb-crown-watch:'||p_code,0));
 now_at:=clock_timestamp();
 SELECT state,expires_at INTO r FROM public.crown_connect_four_rooms WHERE code=p_code AND expires_at>now_at;
 IF NOT FOUND OR r.state->>'round' IS DISTINCT FROM p_round::text OR nullif(r.state->>'guest','') IS NULL THEN RETURN jsonb_build_object('ok',false); END IF;
 IF r.state->>'owner'=p_actor::text THEN me:=1;partner:=(r.state->>'guest')::uuid;
 ELSIF r.state->>'guest'=p_actor::text THEN me:=2;partner:=(r.state->>'owner')::uuid;
 ELSE RETURN jsonb_build_object('ok',false); END IF;
 IF p_action IN ('allow','renew') THEN
  IF p_viewer IS NULL OR p_viewer IN(p_actor,partner) OR coalesce(p_hash,'') !~ '^[0-9a-f]{64}$' OR p_lease IS NULL OR r.state->'position'->>'winner' IS NOT NULL THEN RETURN jsonb_build_object('ok',false); END IF;
  expiry:=least(now_at+interval '12 seconds',r.expires_at);
  IF p_action='allow' THEN
   -- Purge this actor's expired permission rows on explicit consent; no gameplay/history rows are touched.
   DELETE FROM public.rb_crown_spectator_consents WHERE actor=p_actor AND expires_at<=now_at;
   -- Fresh consent comes only from an explicit user action. One seat or target change never grants both sides.
   INSERT INTO public.rb_crown_spectator_consents(room_code,seat,actor,round,viewer,watch_hash,lease_id,expires_at) VALUES(p_code,me,p_actor,p_round,p_viewer,p_hash,p_lease,expiry)
   ON CONFLICT(room_code,seat) DO UPDATE SET actor=excluded.actor,round=excluded.round,viewer=excluded.viewer,watch_hash=excluded.watch_hash,lease_id=excluded.lease_id,expires_at=excluded.expires_at;
  ELSE
   UPDATE public.rb_crown_spectator_consents SET expires_at=expiry WHERE room_code=p_code AND seat=me AND actor=p_actor AND round=p_round AND viewer=p_viewer AND watch_hash=p_hash AND lease_id=p_lease AND expires_at>now_at;
   IF NOT FOUND THEN RETURN jsonb_build_object('ok',false); END IF;
  END IF;
 ELSIF p_action='revoke' THEN
  -- Either player can stop the viewer; invalidate BOTH leases for this round. No automatic re-consent.
  DELETE FROM public.rb_crown_spectator_consents WHERE room_code=p_code AND round=p_round;
  RETURN jsonb_build_object('ok',true,'enabled',false,'shared',false);
 END IF;
 RETURN jsonb_build_object('ok',true,'enabled',EXISTS(SELECT 1 FROM public.rb_crown_spectator_consents a WHERE a.room_code=p_code AND a.round=p_round AND a.seat=me AND a.actor=p_actor AND a.expires_at>now_at),'shared',EXISTS(SELECT 1 FROM public.rb_crown_spectator_consents a JOIN public.rb_crown_spectator_consents b ON a.room_code=b.room_code AND a.round=b.round AND a.seat<>b.seat AND a.viewer=b.viewer AND a.watch_hash=b.watch_hash WHERE a.room_code=p_code AND a.round=p_round AND a.seat=me AND a.actor=p_actor AND b.actor=partner AND a.expires_at>now_at AND b.expires_at>now_at));
END $fn$;
REVOKE ALL ON FUNCTION public.rb_crown_spectator_action(text,uuid,text,integer,uuid,text,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.rb_crown_spectator_action(text,uuid,text,integer,uuid,text,uuid) TO service_role;
COMMIT;
