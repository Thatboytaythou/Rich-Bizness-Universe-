\set ON_ERROR_STOP on
BEGIN;
DO $guard$ BEGIN
 IF current_database() <> 'rb_recovery_fixture' OR current_user <> 'postgres' OR EXISTS(SELECT 1 FROM pg_tables WHERE schemaname='public') THEN RAISE EXCEPTION 'Fresh disposable fixture required'; END IF;
END $guard$;
-- anon, authenticated and service_role already exist in the isolated CI cluster.
CREATE ROLE rb_fixture_schema_owner NOLOGIN;
CREATE TEMP TABLE grant_inventory(table_name text primary key, bits text not null check(length(bits)=24));
INSERT INTO grant_inventory VALUES
('admin_audit_logs','111111111111111111111111'),
('admin_roles','111111111111111111111111'),
('api_jobs','111111111111111111111111'),
('api_request_logs','111111111111111111111111'),
('api_webhook_events','100000011000000111111111'),
('app_env_contract','111111111111111111111111'),
('app_runtime_modules','111111111111111111111111'),
('audio_listening_history','111111111111111111111111'),
('avatar_animation_clips','111111111111111111111111'),
('avatar_character_presets','111111111111111111111111'),
('avatar_controller_profiles','111111111111111111111111'),
('avatar_inventory','111111111111111111111111'),
('avatar_items','111111111111111111111111'),
('avatar_models','111111111111111111111111'),
('avatar_motion_state','111111111111111111111111'),
('background_presets','111111111111111111111111'),
('badges','111111111111111111111111'),
('brand_assets','111111111111111111111111'),
('content_review_queue','111111111111111111111111'),
('creator_alert_subscriptions','111111111111111111111111'),
('creator_available_balances','100000011000000111111111'),
('creator_dimension_access','000011110000111111111111'),
('creator_page_settings','111111111111111111111111'),
('dm_call_participants','111111111111111111111111'),
('dm_call_sessions','111111111111111111111111'),
('dm_message_attachments','111111111111111111111111'),
('dm_message_reactions','111111111111111111111111'),
('dm_message_reads','111111111111111111111111'),
('dm_messages','111111111111111111111111'),
('dm_thread_members','111111111111111111111111'),
('dm_threads','111111111111111111111111'),
('dm_typing_status','111111111111111111111111'),
('elite_creator_designs','000000001111000011111111'),
('elite_listing_requests','000000001111000011111111'),
('feature_flags','111111111111111111111111'),
('feed_comments','111111111111111111111111'),
('feed_post_likes','111111111111111111111111'),
('feed_post_saves','000000001101111111111111'),
('feed_post_views','111111111111111111111111'),
('feed_posts','111111111111111111111111'),
('feed_reposts','000000001101111111111111'),
('followers','111111111111111111111111'),
('gallery_saves','000011110000111111111111'),
('game_alert_subscriptions','111111111111111111111111'),
('game_categories','111111111111111111111111'),
('game_challenges','111111111111111111111111'),
('game_clips','111111111111111111111111'),
('game_comments','111111111111111111111111'),
('game_levels','111111111111111111111111'),
('game_likes','111111111111111111111111'),
('game_missions','111111111111111111111111'),
('game_moves','111111111111111111111111'),
('game_platform_accounts','111111111111111111111111'),
('game_player_progress','111111111111111111111111'),
('game_rewards','111111111111111111111111'),
('game_room_members','111111111111111111111111'),
('game_rooms','111111111111111111111111'),
('game_runtime_manifests','111111111111111111111111'),
('game_save_history','000011110000111111111111'),
('game_scores','111111111111111111111111'),
('game_sessions','111111111111111111111111'),
('game_stream_links','111111111111111111111111'),
('game_tournaments','111111111111111111111111'),
('gamer_profiles','111111111111111111111111'),
('games','111111111111111111111111'),
('gaming_uploads','111111111111111111111111'),
('layout_presets','111111111111111111111111'),
('live_alert_subscriptions','111111111111111111111111'),
('live_categories','000011111000111111111111'),
('live_chat_messages','111111111111111111111111'),
('live_member_activity','000011111000111111111111'),
('live_reactions','111111111111111111111111'),
('live_recordings','111111111111111111111111'),
('live_stream_bans','111111111111111111111111'),
('live_stream_cards','111111111111111111111111'),
('live_stream_members','111111111111111111111111'),
('live_stream_purchases','100000011000000111111111'),
('live_streams','111111111111111111111111'),
('live_tips','100000011000000111111111'),
('live_view_sessions','111111111111111111111111'),
('livekit_room_events','111111111111111111111111'),
('meta_avatars','111111111111111111111111'),
('meta_chat_messages','111111111111111111111111'),
('meta_inventory','111111111111111111111111'),
('meta_items','111111111111111111111111'),
('meta_portals','111111111111111111111111'),
('meta_room_members','111111111111111111111111'),
('meta_rooms','111111111111111111111111'),
('meta_stream_links','111111111111111111111111'),
('meta_visits','111111111111111111111111'),
('meta_world_likes','111111111111111111111111'),
('meta_worlds','111111111111111111111111'),
('moderation_reports','111111111111111111111111'),
('music_comments','111111111111111111111111'),
('music_likes','111111111111111111111111'),
('music_play_events','111111111111111111111111'),
('music_tracks','111111111111111111111111'),
('notification_groups','111111111111111111111111'),
('notification_reads','111111111111111111111111'),
('platform_analytics_events','111111111111111111111111'),
('platform_announcements','111111111111111111111111'),
('playlist_tracks','111111111111111111111111'),
('playlists','111111111111111111111111'),
('podcast_comments','111111111111111111111111'),
('podcast_episodes','111111111111111111111111'),
('podcast_likes','111111111111111111111111'),
('podcast_shows','111111111111111111111111'),
('product_likes','111111111111111111111111'),
('product_views','111111111111111111111111'),
('products','111111111111111111111111'),
('profile_theme_settings','111111111111111111111111'),
('profile_view_events','000011110000111111111111'),
('profiles','111111111111111111111111'),
('public_profile_cards','111111111111111111111111'),
('push_devices','111111111111111111111111'),
('radio_comments','000011110000111111111111'),
('radio_likes','111111111111111111111111'),
('radio_sessions','111111111111111111111111'),
('radio_stations','111111111111111111111111'),
('rank_rules','111111111111111111111111'),
('rb_elite_progress','000000001110000011111111'),
('rb_personality_settings','111111111111111111111111'),
('rb_residence_settings','000000001110000011111111'),
('rb_secret_rooms','111111111111111111111111'),
('rb_stripe_refund_review','000000000000000011111111'),
('rb_world_presence','000000001111000011111111'),
('rich_notifications','111111111111111111111111'),
('route_access_rules','111111111111111111111111'),
('route_registry','111111111111111111111111'),
('search_clicks','111111111111111111111111'),
('search_queries','111111111111111111111111'),
('section_theme_settings','111111111111111111111111'),
('sports_alert_subscriptions','111111111111111111111111'),
('sports_brackets','111111111111111111111111'),
('sports_broadcasts','111111111111111111111111'),
('sports_comments','111111111111111111111111'),
('sports_leagues','111111111111111111111111'),
('sports_pick_results','111111111111111111111111'),
('sports_picks','111111111111111111111111'),
('sports_posts','111111111111111111111111'),
('sports_profiles','111111111111111111111111'),
('sports_reactions','111111111111111111111111'),
('sports_teams','111111111111111111111111'),
('sports_uploads','111111111111111111111111'),
('storage_bucket_routes','111111111111111111111111'),
('store_cart_items','111111111111111111111111'),
('store_comments','111111111111111111111111'),
('store_notifications','111111111111111111111111'),
('store_orders','100000011000000111111111'),
('store_seller_profiles','111111111111111111111111'),
('stripe_sync_events','111111111111111111111111'),
('system_health_checks','111111111111111111111111'),
('tournament_players','111111111111111111111111'),
('tracks','111111111111111111111111'),
('trust_events','111111111111111111111111'),
('upload_processing_queue','111111111111111111111111'),
('uploads','111111111111111111111111'),
('user_avatar_loadouts','111111111111111111111111'),
('user_badges','111111111111111111111111'),
('user_custom_screens','111111111111111111111111'),
('user_levels','100000011000000111111111'),
('user_product_unlocks','111111111111111111111111'),
('user_sessions','111111111111111111111111'),
('user_settings','111111111111111111111111'),
('user_xp_ledger','100000011000000111111111'),
('vip_live_access','111111111111111111111111'),
('watch_comments','000011111000111111111111'),
('watch_likes','000011111000111111111111'),
('watch_progress','000011111000111111111111'),
('watch_sessions','000011111000111111111111'),
('watchlist_items','000011111000111111111111'),
('xp_event_queue','100001111000011111111111'),
('xp_events','100000011000000111111111'),
('xp_rule_bindings','100001111000011111111111'),
('xp_section_progress','111111111111111111111111');
DO $build$ DECLARE t record; i integer; j integer; roles text[]:=ARRAY['anon','authenticated','service_role']; perms text[]:=ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']; BEGIN
 FOR t IN SELECT * FROM grant_inventory LOOP
  EXECUTE format('CREATE TABLE public.%I (id integer PRIMARY KEY, owner_id integer NOT NULL)',t.table_name);
  EXECUTE format('INSERT INTO public.%I VALUES (1,1),(2,2)',t.table_name);
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t.table_name);
  FOR i IN 1..3 LOOP
   FOR j IN 1..8 LOOP
    IF substr(t.bits,(i-1)*8+j,1)='1' THEN EXECUTE format('GRANT %s ON public.%I TO %I',perms[j],t.table_name,roles[i]); END IF;
   END LOOP;
  END LOOP;
 END LOOP;
 IF (SELECT count(*) FROM grant_inventory)<>175 OR (SELECT count(*) FROM grant_inventory WHERE substr(bits,5,1)='1' OR substr(bits,13,1)='1')<>159 OR (SELECT count(*) FROM grant_inventory WHERE substr(bits,8,1)='1' OR substr(bits,16,1)='1')<>169 THEN RAISE EXCEPTION 'Inventory drift';END IF;
END $build$;
GRANT USAGE,CREATE ON SCHEMA public TO rb_fixture_schema_owner;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT,TRUNCATE,MAINTAIN ON TABLES TO anon,authenticated,service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE rb_fixture_schema_owner IN SCHEMA public GRANT SELECT,TRUNCATE,MAINTAIN ON TABLES TO anon,authenticated,service_role;
-- Confirm the baseline effective privileges exactly match observed catalog.
DO $before$ DECLARE t record; i integer;j integer; roles text[]:=ARRAY['anon','authenticated','service_role']; perms text[]:=ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']; BEGIN
 FOR t IN SELECT * FROM grant_inventory LOOP
  FOR i IN 1..3 LOOP FOR j IN 1..8 LOOP
   IF has_table_privilege(roles[i],format('public.%I',t.table_name),perms[j]) IS DISTINCT FROM (substr(t.bits,(i-1)*8+j,1)='1') THEN RAISE EXCEPTION 'Baseline mismatch % % %',t.table_name,roles[i],perms[j];END IF;
  END LOOP;END LOOP;
 END LOOP;
END $before$;
\ir ../docs/development/recovery-truncate-fixture-only.sql
DO $after$ DECLARE t record; i integer;j integer; n bigint; roles text[]:=ARRAY['anon','authenticated','service_role']; perms text[]:=ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']; expected boolean; BEGIN
 FOR t IN SELECT * FROM grant_inventory LOOP
  EXECUTE format('SELECT count(*) FROM public.%I',t.table_name) INTO n;
  IF n<>2 THEN RAISE EXCEPTION 'Fixture records lost';END IF;
  FOR i IN 1..3 LOOP FOR j IN 1..8 LOOP
   expected:=CASE WHEN i<3 AND j=5 THEN false ELSE substr(t.bits,(i-1)*8+j,1)='1' END;
   IF has_table_privilege(roles[i],format('public.%I',t.table_name),perms[j]) IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Grant mismatch % % %',t.table_name,roles[i],perms[j]; END IF;
  END LOOP;END LOOP;
 END LOOP;
END $after$;
CREATE TABLE public.rb_future_postgres (id integer);
SET LOCAL ROLE rb_fixture_schema_owner;
CREATE TABLE public.rb_future_owner (id integer);
RESET ROLE;
DO $future$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['rb_future_postgres','rb_future_owner'] LOOP
  IF has_table_privilege('anon','public.'||t,'TRUNCATE') OR has_table_privilege('authenticated','public.'||t,'TRUNCATE') OR NOT has_table_privilege('service_role','public.'||t,'TRUNCATE') OR NOT has_table_privilege('authenticated','public.'||t,'SELECT') OR NOT has_table_privilege('authenticated','public.'||t,'MAINTAIN') OR NOT has_table_privilege('service_role','public.'||t,'MAINTAIN') THEN RAISE EXCEPTION 'Future ACL drift %',t;END IF;
 END LOOP;
END $future$;
CREATE POLICY fixture_profile_owner ON public.profiles TO authenticated USING(owner_id=1) WITH CHECK(owner_id=1);
SET LOCAL ROLE authenticated;
DO $owner$ BEGIN
 IF (SELECT count(*) FROM public.profiles)<>1 THEN RAISE EXCEPTION 'Fixture RLS lost'; END IF;
 UPDATE public.profiles SET id=3 WHERE id=1;
 IF NOT EXISTS(SELECT FROM public.profiles WHERE id=3) THEN RAISE EXCEPTION 'Legitimate update denied';END IF;
 BEGIN TRUNCATE public.profiles;RAISE EXCEPTION 'TRUNCATE allowed';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END $owner$;
RESET ROLE;
-- A newly inherited grant must be detected, not silently ignored.
CREATE ROLE rb_fixture_inherited NOLOGIN;
GRANT rb_fixture_inherited TO authenticated;
GRANT TRUNCATE ON public.profiles TO rb_fixture_inherited;
DO $inherit$ BEGIN
 IF NOT has_table_privilege('authenticated','public.profiles','TRUNCATE') THEN RAISE EXCEPTION 'Inherited grant fixture ineffective';END IF;
END $inherit$;
REVOKE rb_fixture_inherited FROM authenticated;
ROLLBACK;
\echo Recovery ACL fixture PASS: 175 tables, 159 affected, 4200 effective privilege checks per phase (8400 before/after), including MAINTAIN, 350 synthetic records, two future ACL owners, RLS owner update and inherited-grant detection.
