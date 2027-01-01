-- The production migration is loaded between fixture-before and fixture-after.
DO $$
DECLARE g record; v_start jsonb; v_end jsonb; v_replay jsonb; v_session uuid; before_scores int; before_awards int; before_progress jsonb;
BEGIN
 SELECT count(*) INTO before_scores FROM public.game_scores;
 FOR g IN SELECT * FROM (VALUES ('rich-court-king','online'),('diamond-bat-flip','ONLINE'),('portal-room-rush',' online '),('dj-radio-run','online'),('money-road-runner','online'),('rich-samurais-son-ninja','match'),('portal-dash','combat-online'),('hero-villain-showdown','ranked')) AS t(slug,mode)
 LOOP
   SELECT count(*) INTO before_awards FROM public.fixture_participation;
   SELECT to_jsonb(p) INTO before_progress FROM public.game_player_progress p JOIN public.games a ON a.id=p.game_id WHERE a.slug=g.slug;
   v_start:=public.rb_game_action('start_session',g.slug,jsonb_build_object('metadata',jsonb_build_object('mode',g.mode)));
   v_session:=(v_start->>'session_key')::uuid;
   -- Simulate actual elapsed activity with isolated test clock row.
   UPDATE public.game_sessions SET started_at=now()-interval '9 seconds' WHERE session_key=v_session;
   v_end:=public.rb_game_action('finish_session',g.slug,jsonb_build_object('session_key',v_session,'mode',g.mode,'score',999999,'result','won','metadata',jsonb_build_object('is_verified',true)));
   IF v_end->>'score_recorded' IS DISTINCT FROM 'false' OR v_end->>'authority' IS DISTINCT FROM 'unverified_online_participation' OR v_end->>'score' IS DISTINCT FROM '0' OR v_end->>'result' IS DISTINCT FROM 'completed' THEN RAISE EXCEPTION 'bad online finish %',g.slug; END IF;
   IF (SELECT count(*) FROM public.game_scores)<>before_scores THEN RAISE EXCEPTION 'forged score inserted'; END IF;
   IF (SELECT high_score FROM public.games WHERE slug=g.slug)<>100 THEN RAISE EXCEPTION 'high score changed'; END IF;
   IF (SELECT to_jsonb(p) FROM public.game_player_progress p JOIN public.games a ON a.id=p.game_id WHERE a.slug=g.slug) IS DISTINCT FROM before_progress THEN RAISE EXCEPTION 'progress changed'; END IF;
   IF (SELECT count(*) FROM public.fixture_participation)<>before_awards+1 THEN RAISE EXCEPTION 'generic activity lost'; END IF;
   v_replay:=public.rb_game_action('finish_session',g.slug,jsonb_build_object('session_key',v_session,'mode','solo','score',999999,'result','won'));
   IF v_replay->>'idempotent' IS DISTINCT FROM 'true' OR v_replay->>'score_recorded' IS DISTINCT FROM 'false' OR (SELECT count(*) FROM public.fixture_participation)<>before_awards+1 THEN RAISE EXCEPTION 'duplicate online session'; END IF;
 END LOOP;
 -- Start metadata an online claim cannot turn into a solo score at finish.
 v_start:=public.rb_game_action('start_session','dj-radio-run','{"metadata":{"mode":"online"}}');
 v_session:=(v_start->>'session_key')::uuid;
 v_end:=public.rb_game_action('finish_session','dj-radio-run',jsonb_build_object('session_key',v_session,'mode','solo','score',9999,'result','won'));
 IF v_end->>'score_recorded' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'mode downgrade'; END IF;
 -- Cross-user session access still rejected.
 v_start:=public.rb_game_action('start_session','dj-radio-run','{"metadata":{"mode":"online"}}');
 v_session:=(v_start->>'session_key')::uuid;
 PERFORM set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
 BEGIN PERFORM public.rb_game_action('finish_session','dj-radio-run',jsonb_build_object('session_key',v_session,'mode','online','score',100,'result','won')); RAISE EXCEPTION 'cross user accepted'; EXCEPTION WHEN OTHERS THEN IF SQLERRM='cross user accepted' THEN RAISE; END IF; END;
 PERFORM set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
 v_end:=public.rb_game_action('finish_session','dj-radio-run',jsonb_build_object('session_key',v_session,'mode','online','score',100,'result','abandoned'));
 IF v_end->>'result' IS DISTINCT FROM 'abandoned' THEN RAISE EXCEPTION 'abandon not preserved'; END IF;
 -- Existing legitimate solo completion, pending score row, best/high score and participation.
 v_start:=public.rb_game_action('start_session','rich-court-king','{"metadata":{"mode":"solo"}}');
 v_session:=(v_start->>'session_key')::uuid;
 UPDATE public.game_sessions SET started_at=now()-interval '9 seconds' WHERE session_key=v_session;
 v_end:=public.rb_game_action('finish_session','rich-court-king',jsonb_build_object('session_key',v_session,'mode','solo','score',150,'result','won'));
 IF v_end->>'score' IS DISTINCT FROM '150' OR (SELECT high_score FROM public.games WHERE slug='rich-court-king')<>150 OR NOT EXISTS(SELECT 1 FROM public.game_scores WHERE metadata->>'session_key'=v_session::text AND mode='solo' AND score=150 AND NOT is_verified AND anti_cheat_status='pending') THEN RAISE EXCEPTION 'solo regression'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.fixture_participation p JOIN public.game_sessions s ON s.id=p.session_id WHERE s.session_key=v_session) THEN RAISE EXCEPTION 'solo participation absent'; END IF;
 v_replay:=public.rb_game_action('finish_session','rich-court-king',jsonb_build_object('session_key',v_session,'mode','solo','score',99999,'result','won'));
 IF v_replay->>'idempotent' IS DISTINCT FROM 'true' OR (SELECT high_score FROM public.games WHERE slug='rich-court-king')<>150 THEN RAISE EXCEPTION 'solo duplicate'; END IF;
END $$;
SELECT 'CANONICAL_UNVERIFIED_ONLINE_PASS all 8 cases, mode downgrade, cross user, abandon, duplicate, legitimate solo' AS result;
