-- Run only after isolated Crown room fixture and private spectator migration.
DO $test$
DECLARE host uuid:='a0000000-0000-4000-8000-000000000001'; guest uuid:='a0000000-0000-4000-8000-000000000002'; viewer uuid:='a0000000-0000-4000-8000-000000000003'; outsider uuid:='a0000000-0000-4000-8000-000000000004'; lease_h uuid:='a0000000-0000-4000-8000-000000000005'; lease_g uuid:='a0000000-0000-4000-8000-000000000006'; secret text:=repeat('a',64); other_secret text:=repeat('b',64); sig text:='public.rb_crown_spectator_action(text,uuid,text,integer,uuid,text,uuid)'; room text:='AABBCCDDEEFF'; result jsonb; old jsonb; who text;
BEGIN
 IF current_database() <> 'rb_crown_connect_four_fixture' THEN RAISE EXCEPTION 'Crown spectator test requires its disposable database'; END IF;
 IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.rb_crown_spectator_consents'::regclass) THEN RAISE EXCEPTION 'spectator RLS missing'; END IF;
 FOREACH who IN ARRAY ARRAY['anon','authenticated'] LOOP
  IF has_table_privilege(who,'public.rb_crown_spectator_consents','SELECT,INSERT,UPDATE,DELETE,TRUNCATE') OR has_function_privilege(who,sig,'EXECUTE') THEN RAISE EXCEPTION 'spectator privileges exposed'; END IF;
 END LOOP;
 IF NOT has_function_privilege('service_role',sig,'EXECUTE') OR has_table_privilege('service_role','public.rb_crown_spectator_consents','SELECT,INSERT,UPDATE,DELETE,TRUNCATE') THEN RAISE EXCEPTION 'service scope wrong'; END IF;
 UPDATE public.crown_connect_four_rooms SET state=jsonb_build_object('owner',host,'guest',guest,'round',1,'position',jsonb_build_object('board',jsonb_build_array(jsonb_build_array(0,1)),'winner',null),'votes',jsonb_build_array()),version=3 WHERE code=room;
 SELECT state INTO old FROM public.crown_connect_four_rooms WHERE code=room;
 IF (public.rb_crown_spectator_action('allow',outsider,room,1,viewer,secret,lease_h)->>'ok')::boolean THEN RAISE EXCEPTION 'outsider consent accepted'; END IF;
 IF (public.rb_crown_spectator_action('allow',host,room,1,guest,secret,lease_h)->>'ok')::boolean THEN RAISE EXCEPTION 'participant granted viewer access'; END IF;
 IF (public.rb_crown_spectator_action('watch',viewer,null,null,viewer,secret,null)->>'ok')::boolean THEN RAISE EXCEPTION 'no consent view accepted'; END IF;
 result:=public.rb_crown_spectator_action('allow',host,room,1,viewer,secret,lease_h);
 IF result->>'enabled'<>'true' OR result->>'shared'<>'false' THEN RAISE EXCEPTION 'host consent incorrect %',result;END IF;
 IF (public.rb_crown_spectator_action('watch',viewer,null,null,viewer,secret,null)->>'ok')::boolean THEN RAISE EXCEPTION 'single consent view accepted'; END IF;
 PERFORM public.rb_crown_spectator_action('allow',guest,room,1,viewer,other_secret,lease_g);
 IF (public.rb_crown_spectator_action('watch',viewer,null,null,viewer,secret,null)->>'ok')::boolean THEN RAISE EXCEPTION 'mismatched request view accepted'; END IF;
 result:=public.rb_crown_spectator_action('allow',guest,room,1,viewer,secret,lease_g);
 IF result->>'shared'<>'true' THEN RAISE EXCEPTION 'dual consent not active'; END IF;
 IF (public.rb_crown_spectator_action('watch',outsider,null,null,outsider,secret,null)->>'ok')::boolean THEN RAISE EXCEPTION 'copied code outsider accepted'; END IF;
 IF (public.rb_crown_spectator_action('watch',viewer,room,null,viewer,secret,null)->>'ok')::boolean THEN RAISE EXCEPTION 'room code accepted by watch'; END IF;
 result:=public.rb_crown_spectator_action('watch',viewer,null,null,viewer,secret,null);
 IF result->>'ok'<>'true' OR result->>'version'<>'3' OR result->'position'<>old->'position' OR result ? 'code' OR result ? 'owner' OR result ? 'guest' THEN RAISE EXCEPTION 'read-only projection wrong %',result; END IF;
 IF (SELECT state FROM public.crown_connect_four_rooms WHERE code=room)<>old OR (SELECT version FROM public.crown_connect_four_rooms WHERE code=room)<>3 THEN RAISE EXCEPTION 'watch mutated game'; END IF;
 IF (public.rb_crown_spectator_action('renew',host,room,1,viewer,secret,lease_g)->>'ok')::boolean THEN RAISE EXCEPTION 'stale/foreign lease renewed'; END IF;
 IF (public.rb_crown_spectator_action('renew',host,room,1,viewer,secret,lease_h)->>'enabled')::boolean IS DISTINCT FROM true THEN RAISE EXCEPTION 'valid renewal denied'; END IF;
 UPDATE public.rb_crown_spectator_consents SET expires_at=clock_timestamp()-interval '1 second' WHERE room_code=room AND seat=1;
 IF (public.rb_crown_spectator_action('renew',host,room,1,viewer,secret,lease_h)->>'ok')::boolean OR (public.rb_crown_spectator_action('watch',viewer,null,null,viewer,secret,null)->>'ok')::boolean THEN RAISE EXCEPTION 'expired lease still active'; END IF;
 PERFORM public.rb_crown_spectator_action('allow',host,room,1,viewer,secret,lease_h);
 PERFORM public.rb_crown_spectator_action('revoke',guest,room,1,null,null,null);
 IF (public.rb_crown_spectator_action('renew',host,room,1,viewer,secret,lease_h)->>'ok')::boolean OR (public.rb_crown_spectator_action('watch',viewer,null,null,viewer,secret,null)->>'ok')::boolean THEN RAISE EXCEPTION 'revoked lease resurrected'; END IF;
 PERFORM public.rb_crown_spectator_action('allow',host,room,1,viewer,secret,lease_h);PERFORM public.rb_crown_spectator_action('allow',guest,room,1,viewer,secret,lease_g);
 UPDATE public.crown_connect_four_rooms SET state=jsonb_set(state,'{round}','2') WHERE code=room;
 IF (public.rb_crown_spectator_action('watch',viewer,null,null,viewer,secret,null)->>'ok')::boolean OR (public.rb_crown_spectator_action('renew',host,room,1,viewer,secret,lease_h)->>'ok')::boolean THEN RAISE EXCEPTION 'old-round permission carried'; END IF;
 IF (public.rb_crown_spectator_action('allow',host,room,2,viewer,secret,lease_h)->>'shared')::boolean THEN RAISE EXCEPTION 'old partner consent reused'; END IF;
 PERFORM public.rb_crown_spectator_action('revoke',host,room,2,null,null,null);
END $test$;
SELECT 'CROWN_SPECTATOR_SQL_PASS dual independent consent, identity binding, no room disclosure, read-only board, expiry, revoke, rematch, service-only grants';
