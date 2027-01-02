\set ON_ERROR_STOP on
DO $$BEGIN
 IF current_database()<>'rb_game_chat_fixture' THEN RAISE EXCEPTION 'Expected disposable chat fixture'; END IF;
 IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
 IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
 IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role; END IF;
END$$;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
GRANT USAGE ON SCHEMA auth TO anon,authenticated;
CREATE TABLE profiles(id uuid PRIMARY KEY,username text,display_name text);
CREATE TABLE games(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),slug text UNIQUE,is_active boolean DEFAULT true,is_playable boolean DEFAULT true);
CREATE TABLE game_rooms(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),room_code text UNIQUE,game_id uuid REFERENCES games,game_key text,host_user_id uuid,status text,max_players int DEFAULT 8,room_type text,board_state jsonb,game_state jsonb,metadata jsonb,created_at timestamptz DEFAULT now(),last_activity_at timestamptz,updated_at timestamptz,ended_at timestamptz);
CREATE TABLE game_room_members(room_id uuid REFERENCES game_rooms,user_id uuid,username text,display_name text,role text,status text,metadata jsonb,updated_at timestamptz,PRIMARY KEY(room_id,user_id));
CREATE TABLE game_moves(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),room_id uuid REFERENCES game_rooms,game_key text,user_id uuid,move_number integer,move_data jsonb,turn text,metadata jsonb);
INSERT INTO games(slug) VALUES('portal-room-rush'),('rich-chess');
\ir ../supabase/migrations/20261202000100_v1_runner_room_scores.sql
\ir ../supabase/migrations/20261228004400_v1_portal_rift_room_privacy.sql
CREATE TABLE public.moderation_reports(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),reporter_id uuid REFERENCES profiles(id),reported_user_id uuid REFERENCES profiles(id),target_table text,target_id uuid,reason text,details text,status text DEFAULT 'open',priority text DEFAULT 'normal',metadata jsonb DEFAULT '{}'::jsonb,created_at timestamptz DEFAULT now());
ALTER TABLE public.moderation_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.moderation_reports FROM PUBLIC,anon,authenticated;
\ir ../supabase/migrations/20270101000500_v1_private_game_quick_chat.sql
SET ROLE authenticated;
SET request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
SELECT set_config('test.room',rb_game_room_action('create','portal-room-rush','{"room_code":"TESTCHAT","room_type":"private","max_players":2,"metadata":{"contract":"portal-rift-expedition-v1"}}')#>>'{room,id}',false);
DO $$DECLARE r uuid:=current_setting('test.room')::uuid; BEGIN
 IF (rb_game_quick_chat('enable',r)->>'paired')::boolean THEN RAISE EXCEPTION 'One-sided admission'; END IF;
 BEGIN PERFORM rb_game_quick_chat('send',r,'{"phrase":"Ready!"}'); RAISE EXCEPTION 'One-sided send'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END$$;
SET request.jwt.claim.sub='33333333-3333-4333-8333-333333333333';
DO $$BEGIN
 BEGIN PERFORM rb_game_quick_chat('snapshot',current_setting('test.room')::uuid); RAISE EXCEPTION 'Outsider access'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM * FROM rb_game_chat.messages; RAISE EXCEPTION 'Direct storage access'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END$$;
SET ROLE anon;
SET request.jwt.claim.sub='';
DO $$BEGIN
 BEGIN PERFORM rb_game_quick_chat('snapshot',current_setting('test.room')::uuid); RAISE EXCEPTION 'Anonymous access'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END$$;
RESET ROLE;
SET ROLE authenticated;
SET request.jwt.claim.sub='22222222-2222-4222-8222-222222222222';
SELECT rb_game_room_action('join','portal-room-rush','{"room_code":"TESTCHAT"}');
DO $$DECLARE r uuid:=current_setting('test.room')::uuid; res jsonb; BEGIN
 IF NOT (rb_game_quick_chat('enable',r)->>'paired')::boolean THEN RAISE EXCEPTION 'Pair not activated'; END IF;
 BEGIN PERFORM rb_game_quick_chat('send',r,'{"phrase":"<script>"}'); RAISE EXCEPTION 'Unexpected accepted unsafe text' USING ERRCODE='22000'; EXCEPTION WHEN raise_exception THEN NULL; END;
 res:=rb_game_quick_chat('send',r,'{"phrase":"Ready!"}');
 IF NOT (res#>>'{messages,0,mine}')::boolean THEN RAISE EXCEPTION 'Incorrect sender'; END IF;
 PERFORM set_config('test.message',res#>>'{messages,0,id}',false);
END$$;
SET request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
DO $$DECLARE r uuid:=current_setting('test.room')::uuid; mid uuid:=current_setting('test.message')::uuid; BEGIN
 IF (rb_game_quick_chat('snapshot',r)#>>'{messages,0,mine}')::boolean THEN RAISE EXCEPTION 'Wrong sender'; END IF;
 PERFORM rb_game_quick_chat('report',r,jsonb_build_object('message_id',mid)); PERFORM rb_game_quick_chat('report',r,jsonb_build_object('message_id',mid));
 IF jsonb_array_length(rb_game_quick_chat('mute',r,'{"muted":true}')->'messages')<>0 THEN RAISE EXCEPTION 'Mute failed'; END IF;
 PERFORM rb_game_quick_chat('mute',r,'{"muted":false}');
 IF (rb_game_quick_chat('block',r)->>'paired')::boolean THEN RAISE EXCEPTION 'Block failed'; END IF;
END$$;
SET request.jwt.claim.sub='22222222-2222-4222-8222-222222222222';
DO $$BEGIN
 BEGIN PERFORM rb_game_quick_chat('send',current_setting('test.room')::uuid,'{"phrase":"Ready!"}'); RAISE EXCEPTION 'Blocked send'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END$$;
SET request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
SELECT rb_game_quick_chat('unblock',current_setting('test.room')::uuid);
SET request.jwt.claim.sub='22222222-2222-4222-8222-222222222222';
DO $$DECLARE r uuid:=current_setting('test.room')::uuid; BEGIN
 PERFORM rb_game_quick_chat('send',r,'{"phrase":"Follow me"}'); PERFORM rb_game_quick_chat('send',r,'{"phrase":"Nice work!"}');
 BEGIN PERFORM rb_game_quick_chat('send',r,'{"phrase":"Great game!"}'); RAISE EXCEPTION 'Rate limit failed' USING ERRCODE='22000'; EXCEPTION WHEN raise_exception THEN NULL; END;
 PERFORM rb_game_quick_chat('disable',r);
 IF (rb_game_quick_chat('heartbeat',r)->>'enabled')::boolean THEN RAISE EXCEPTION 'Heartbeat resurrected consent'; END IF;
 PERFORM rb_game_room_action('leave','portal-room-rush',jsonb_build_object('room_id',r));
 BEGIN PERFORM rb_game_quick_chat('snapshot',r); RAISE EXCEPTION 'Departed reader'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END$$;
RESET ROLE;
DO $$BEGIN
 IF (SELECT count(*) FROM rb_game_chat.reports)<>1 OR (SELECT count(*) FROM rb_game_chat.messages)<>3 THEN RAISE EXCEPTION 'Unexpected report or message count'; END IF;
 IF (SELECT count(*) FROM public.moderation_reports WHERE target_table='rb_game_chat.messages' AND target_id=current_setting('test.message')::uuid AND status='open' AND details='Portal Rift quick-chat phrase: Ready!' AND metadata->>'source'='private_quick_chat')<>1 THEN RAISE EXCEPTION 'Moderation queue exact receipt failed'; END IF;
END$$;
\echo GAME_QUICK_CHAT_DB_PASS
