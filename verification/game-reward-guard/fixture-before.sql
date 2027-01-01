CREATE SCHEMA auth;
CREATE SCHEMA extensions;
CREATE SCHEMA storage;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
CREATE TABLE public.games(id uuid primary key DEFAULT gen_random_uuid(),slug text unique,is_active boolean default true,is_playable boolean default true,total_plays int default 0,active_players int default 0,high_score int default 100,updated_at timestamptz);
CREATE TABLE public.profiles(id uuid primary key,username text,display_name text);
CREATE TABLE public.game_sessions(id uuid primary key DEFAULT gen_random_uuid(),session_key uuid unique DEFAULT gen_random_uuid(),game_id uuid,game_slug text,user_id uuid,username text,display_name text,started_at timestamptz,ended_at timestamptz,result text,score int,duration_seconds int,platform_type text,device_info jsonb,metadata jsonb);
CREATE TABLE public.game_scores(id uuid primary key DEFAULT gen_random_uuid(),game_id uuid,game_slug text,user_id uuid,username text,display_name text,score int,mode text,platform_type text,is_verified boolean,anti_cheat_status text,metadata jsonb);
CREATE UNIQUE INDEX fixture_score_session ON public.game_scores((metadata->>'session_key')) WHERE nullif(metadata->>'session_key','') IS NOT NULL;
CREATE TABLE public.game_player_progress(id uuid primary key DEFAULT gen_random_uuid(),game_id uuid,user_id uuid,xp int,current_level int,best_score int,total_play_seconds int,last_played_at timestamptz,updated_at timestamptz,progress jsonb);
CREATE TABLE public.fixture_participation(session_id uuid primary key,user_id uuid,event_key text);
-- Mock existing generic award boundary; actual production award code stays unchanged.
CREATE FUNCTION public.rb_award_xp(p_event_key text,p_section text,p_source_table text,p_source_id uuid,p_amount int)
RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
 IF p_event_key <> 'game_played' OR p_section <> 'gaming' OR p_source_table <> 'game_sessions' OR p_amount IS NOT NULL THEN RAISE EXCEPTION 'unexpected award call'; END IF;
 IF EXISTS(SELECT 1 FROM public.game_sessions WHERE id=p_source_id AND user_id=auth.uid() AND duration_seconds>=5 AND ended_at IS NOT NULL AND result NOT IN ('abandoned','expired') AND metadata->>'contract'='rb_game_action_v2') THEN
 INSERT INTO public.fixture_participation VALUES(p_source_id,auth.uid(),p_event_key) ON CONFLICT DO NOTHING;
 RETURN jsonb_build_object('ok',true);
 END IF;
 RETURN jsonb_build_object('ok',false);
END $$;
INSERT INTO public.profiles VALUES('11111111-1111-4111-8111-111111111111','fixture','fixture'),('22222222-2222-4222-8222-222222222222','other','other');
INSERT INTO public.games(slug) VALUES('rich-court-king'),('diamond-bat-flip'),('portal-room-rush'),('dj-radio-run'),('money-road-runner'),('rich-samurais-son-ninja'),('portal-dash'),('hero-villain-showdown');
SELECT set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
INSERT INTO public.game_player_progress(game_id,user_id,xp,best_score,current_level,progress,total_play_seconds)
SELECT id,auth.uid(),30,80,1,'{"games":1}',30 FROM public.games;
INSERT INTO public.game_scores(game_id,game_slug,user_id,score,mode,is_verified,anti_cheat_status,metadata)
SELECT id,slug,auth.uid(),80,'solo',false,'pending','{}' FROM public.games;
