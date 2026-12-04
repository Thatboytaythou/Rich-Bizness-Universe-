\set ON_ERROR_STOP on
DO $$BEGIN IF current_database()<>'rb_academy_combined_fixture' OR current_user<>'postgres' OR inet_server_addr() IS NOT NULL THEN RAISE EXCEPTION 'Disposable fixture only'; END IF; END$$;
\ir ../../scripts/test-organization-db.sql
-- Original assertions ran unchanged before any revised contract.
ALTER TABLE public.xp_events ADD COLUMN title text NOT NULL DEFAULT 'Synthetic event';
ALTER TABLE public.dm_call_participants ADD COLUMN role text DEFAULT 'participant' CHECK(role IN ('host','participant','guest')), ADD COLUMN audio_enabled boolean, ADD COLUMN video_enabled boolean;
ALTER TABLE public.dm_call_sessions ADD UNIQUE(livekit_room_name);
\ir academy-corrections.sql
CREATE TEMP TABLE historical_ledger AS SELECT * FROM public.user_xp_ledger;
-- Reproduce no-catalog issuance, followed by activation and replay.
UPDATE public.xp_events SET is_active=false WHERE event_key='academy_certificate_verified';
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
INSERT INTO public.rb_learning_projects(user_id,class_id,goal,work,next_step,finished) VALUES(auth.uid(),'cash-calendar','Cash plan','Synthetic dated balance','Test next week',true),(auth.uid(),'audio-story','Story','Synthetic script','Record',true);
INSERT INTO public.rb_learning_review_requests(user_id,class_id,revision,goal,work,next_step) SELECT user_id,class_id,revision,goal,work,next_step FROM public.rb_learning_projects WHERE class_id IN ('cash-calendar','audio-story');
RESET ROLE;
INSERT INTO public.rb_learning_review_assignments(request_id,instructor_id) SELECT id,'22222222-2222-4222-8222-222222222222' FROM public.rb_learning_review_requests WHERE class_id IN ('cash-calendar','audio-story');
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
SELECT public.rb_learning_approve_review(id) FROM public.rb_learning_review_requests WHERE class_id='cash-calendar';
RESET ROLE;
UPDATE public.xp_events SET is_active=true WHERE event_key='academy_certificate_verified';
SET ROLE authenticated;
SELECT public.rb_learning_approve_review(id) FROM public.rb_learning_review_requests WHERE class_id='cash-calendar';
SELECT public.rb_learning_approve_review(id) FROM public.rb_learning_review_requests WHERE class_id='audio-story';
SELECT public.rb_learning_approve_review(id) FROM public.rb_learning_review_requests WHERE class_id='audio-story';
RESET ROLE;
DO $$BEGIN
 IF EXISTS(SELECT FROM public.user_xp_ledger l JOIN public.rb_learning_certificates c ON c.id=l.source_id WHERE c.class_id='cash-calendar') THEN RAISE EXCEPTION 'Retroactive certificate award'; END IF;
 IF (SELECT count(*) FROM public.user_xp_ledger l JOIN public.rb_learning_certificates c ON c.id=l.source_id WHERE c.class_id='audio-story' AND l.event_key='academy_certificate_verified' AND l.xp_amount=25 AND l.coins_amount=0 AND l.rich_points_amount=0)<>1 THEN RAISE EXCEPTION 'New certificate reward failed or duplicated'; END IF;
 IF EXISTS(SELECT * FROM historical_ledger EXCEPT SELECT * FROM public.user_xp_ledger) OR (SELECT count(*) FROM public.user_xp_ledger)<>(SELECT count(*)+1 FROM historical_ledger) THEN RAISE EXCEPTION 'Historical Academy ledger changed'; END IF;
 IF EXISTS(SELECT FROM public.meta_avatars m JOIN public.user_levels l ON l.user_id=m.user_id WHERE m.xp IS DISTINCT FROM l.xp_total) THEN RAISE EXCEPTION 'Canonical Avatar divergence'; END IF;
END$$;
-- Use a fresh review, consent and previously reviewed direct thread.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
SELECT public.rb_learning_mentor_consent(id,true) FROM public.rb_learning_review_requests WHERE class_id='audio-story';
SELECT set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
SELECT public.rb_learning_mentor_consent(id,true) FROM public.rb_learning_review_requests WHERE class_id='audio-story';
RESET ROLE;
SELECT set_config('fixture.new_classroom',(SELECT rb_learning_internal.provision_classroom(id,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')::text FROM public.rb_learning_review_requests WHERE class_id='audio-story'),false);
DO $$DECLARE c uuid:=current_setting('fixture.new_classroom')::uuid;BEGIN
 IF (SELECT count(*) FROM public.dm_call_participants WHERE call_id=c AND status='invited' AND audio_enabled AND video_enabled)<>2 OR NOT EXISTS(SELECT FROM public.dm_call_participants WHERE call_id=c AND role='host' AND user_id='22222222-2222-4222-8222-222222222222') THEN RAISE EXCEPTION 'Classroom participant role defaults incorrect'; END IF;
END$$;
SET ROLE authenticated;
DO $$BEGIN IF public.rb_dm_authorize_call_v2(current_setting('fixture.new_classroom')::uuid)->>'role' IS DISTINCT FROM 'host' THEN RAISE EXCEPTION 'Host denied'; END IF; END$$;
SELECT set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
DO $$BEGIN IF public.rb_dm_authorize_call_v2(current_setting('fixture.new_classroom')::uuid)->>'role' IS DISTINCT FROM 'participant' THEN RAISE EXCEPTION 'Learner denied'; END IF; END$$;
SELECT public.rb_learning_mentor_consent(id,false) FROM public.rb_learning_review_requests WHERE class_id='audio-story';
DO $$BEGIN IF public.rb_dm_authorize_call_v2(current_setting('fixture.new_classroom')::uuid) IS NOT NULL THEN RAISE EXCEPTION 'Revoked classroom remains accessible'; END IF; END$$;
RESET ROLE;
DO $$BEGIN IF NOT EXISTS(SELECT FROM rb_learning_internal.classroom_revocations WHERE call_id=current_setting('fixture.new_classroom')::uuid AND processed_at IS NULL) THEN RAISE EXCEPTION 'Missing durable revocation'; END IF; END$$;
\echo ACADEMY_CLASSROOM_NO_BACKFILL_PASS
