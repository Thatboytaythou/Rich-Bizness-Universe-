\set ON_ERROR_STOP on
SELECT event_key,status,error_message,count(*) FROM public.xp_event_queue WHERE user_id IN ('44444444-4444-4444-8444-444444444444','55555555-5555-4555-8555-555555555555') GROUP BY 1,2,3 ORDER BY 1,2,3;
DO $$DECLARE a uuid:='44444444-4444-4444-8444-444444444444'; b uuid:='55555555-5555-4555-8555-555555555555'; BEGIN
 IF (SELECT count(*) FROM public.user_xp_ledger WHERE user_id=a AND event_key='profile_updated')<>1 OR (SELECT count(*) FROM public.xp_event_queue WHERE user_id=a AND event_key='profile_updated' AND status='rejected')<>1 THEN RAISE EXCEPTION 'Concurrent edit cooldown failure'; END IF;
 IF NOT EXISTS(SELECT 1 FROM rb_profile_xp_private.reward_state WHERE user_id=a AND observed_fields @> ARRAY['website_url','banner_url']) THEN RAISE EXCEPTION 'Concurrent enrichment state lost'; END IF;
 IF (SELECT count(*) FROM public.user_xp_ledger WHERE user_id=b AND event_key='profile_complete')<>1 OR EXISTS(SELECT 1 FROM public.user_xp_ledger WHERE user_id=b AND event_key='profile_updated') THEN RAISE EXCEPTION 'Concurrent completion duplicate'; END IF;
 IF (SELECT count(*) FROM public.user_xp_ledger WHERE user_id=a AND event_key='fixture_concurrent_reward')<>2 THEN RAISE EXCEPTION 'Concurrent distinct canonical rewards lost'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.user_levels WHERE user_id=a AND xp_total=24 AND rich_points=7 AND coins=0) OR NOT EXISTS(SELECT 1 FROM public.user_levels WHERE user_id=b AND xp_total=150 AND rich_points=150 AND coins=10) THEN RAISE EXCEPTION 'Canonical totals diverged'; END IF;
 IF EXISTS(SELECT 1 FROM public.meta_avatars m JOIN public.user_levels l ON l.user_id=m.user_id WHERE m.user_id IN (a,b) AND m.xp IS DISTINCT FROM l.xp_total) OR EXISTS(SELECT 1 FROM public.profiles p JOIN public.user_levels l ON l.user_id=p.id WHERE p.id IN (a,b) AND p.rich_points IS DISTINCT FROM l.rich_points) THEN RAISE EXCEPTION 'Concurrent projection mismatch'; END IF;
 RAISE NOTICE 'PROFILE_XP_CONCURRENCY_PASS: simultaneous edits, completion, distinct canonical events, cooldown, and synchronized totals';
END$$;
