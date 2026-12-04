\set ON_ERROR_STOP on
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
DO $$BEGIN
 BEGIN PERFORM public.rb_create_direct_thread('22222222-2222-4222-8222-222222222222'); RAISE EXCEPTION 'Historical thread silently trusted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.rb_create_direct_thread('33333333-3333-4333-8333-333333333333'); RAISE EXCEPTION 'Follower privacy bypass'; EXCEPTION WHEN raise_exception THEN IF sqlerrm<>'Follow this member before starting a message' THEN RAISE; END IF; END;
END$$;
SELECT set_config('request.jwt.claims','{"is_anonymous":true}',false);
DO $$BEGIN BEGIN PERFORM public.rb_create_direct_thread('44444444-4444-4444-8444-444444444444'); RAISE EXCEPTION 'Anonymous thread'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END$$;
SELECT set_config('request.jwt.claims','{}',false);
SELECT set_config('fixture.thread',public.rb_create_direct_thread('44444444-4444-4444-8444-444444444444')::text,false);
DO $$DECLARE t uuid:=current_setting('fixture.thread')::uuid; BEGIN
 IF public.rb_create_direct_thread('44444444-4444-4444-8444-444444444444')<>t OR NOT public.rb_dm_private_storage_ready_v2(t) THEN RAISE EXCEPTION 'New thread not trusted/reused'; END IF;
END$$;
RESET ROLE;
UPDATE public.profiles SET privacy_config='{"allow_messages":false}' WHERE id='44444444-4444-4444-8444-444444444444';
SET ROLE authenticated;
DO $$BEGIN BEGIN PERFORM public.rb_dm_start_call(current_setting('fixture.thread')::uuid,'video'); RAISE EXCEPTION 'Opt-out call allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END$$;
RESET ROLE;
UPDATE public.profiles SET privacy_config='{}' WHERE id='44444444-4444-4444-8444-444444444444';
SET ROLE authenticated;
SELECT set_config('fixture.call',public.rb_dm_start_call(current_setting('fixture.thread')::uuid,'video')->>'call_id',false);
DO $$DECLARE c uuid:=current_setting('fixture.call')::uuid; BEGIN
 IF public.rb_dm_authorize_call_v2(c)->>'role' IS DISTINCT FROM 'host' THEN RAISE EXCEPTION 'Fresh host authorization failed'; END IF;
 BEGIN PERFORM public.rb_dm_start_call(current_setting('fixture.thread')::uuid,'video'); RAISE EXCEPTION 'Duplicate call created'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END$$;
SELECT set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',false);
DO $$BEGIN IF public.rb_dm_authorize_call_v2(current_setting('fixture.call')::uuid)->>'role' IS DISTINCT FROM 'participant' THEN RAISE EXCEPTION 'Fresh participant authorization failed'; END IF; END$$;
SELECT set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',false);
DO $$BEGIN IF public.rb_dm_authorize_call_v2(current_setting('fixture.call')::uuid) IS NOT NULL OR public.rb_dm_private_storage_ready_v2(current_setting('fixture.thread')::uuid) THEN RAISE EXCEPTION 'Outsider admitted'; END IF; END$$;
RESET ROLE;
UPDATE public.dm_thread_members SET status='removed' WHERE thread_id=current_setting('fixture.thread')::uuid AND user_id='44444444-4444-4444-8444-444444444444';
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',false);
DO $$BEGIN IF public.rb_dm_authorize_call_v2(current_setting('fixture.call')::uuid) IS NOT NULL THEN RAISE EXCEPTION 'Removed participant admitted'; END IF; END$$;
RESET ROLE;
\echo DM_FRESH_ADMISSION_PASS
