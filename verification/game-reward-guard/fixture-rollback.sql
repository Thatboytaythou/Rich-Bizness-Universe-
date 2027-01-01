BEGIN;
DO $$
DECLARE s jsonb; k uuid;
BEGIN
 s:=public.rb_game_action('start_session','rich-court-king','{"metadata":{"mode":"online"}}');
 k:=(s->>'session_key')::uuid;
 UPDATE game_sessions SET started_at=now()-interval '9 seconds' WHERE session_key=k;
 PERFORM public.rb_game_action('finish_session','rich-court-king',jsonb_build_object('session_key',k,'mode','online','score',99999,'result','won'));
END $$;
ROLLBACK;
DO $$
BEGIN
 IF (SELECT sessions FROM fixture_snapshot)<>(SELECT count(*) FROM game_sessions)
 OR (SELECT scores FROM fixture_snapshot)<>(SELECT count(*) FROM game_scores)
 OR (SELECT awards FROM fixture_snapshot)<>(SELECT count(*) FROM fixture_participation)
 OR (SELECT best FROM fixture_snapshot)<>(SELECT high_score FROM games WHERE slug='rich-court-king')
 THEN RAISE EXCEPTION 'rollback changed existing synthetic records'; END IF;
END $$;
SELECT 'CANONICAL_UNVERIFIED_ONLINE_ROLLBACK_PASS' AS result;
