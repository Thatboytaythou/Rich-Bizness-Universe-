\set ON_ERROR_STOP on
DO $$BEGIN IF current_database()<>'rb_profile_fixture' OR current_user<>'postgres' OR inet_server_addr() IS NOT NULL THEN RAISE EXCEPTION 'Disposable socket fixture required'; END IF; END$$;
INSERT INTO auth.users VALUES ('44444444-4444-4444-8444-444444444444'),('55555555-5555-4555-8555-555555555555');
INSERT INTO public.profiles(id,username,display_name,has_profile_identity,onboarding_state) VALUES
('44444444-4444-4444-8444-444444444444','fixture_race','Race',true,'complete'),
('55555555-5555-4555-8555-555555555555','fixture_complete','Completion',false,'pending');
INSERT INTO public.meta_avatars(user_id,metadata) VALUES ('44444444-4444-4444-8444-444444444444','{}'),('55555555-5555-4555-8555-555555555555','{}');
INSERT INTO public.xp_events(event_key,title,section,xp_amount,coins_amount,rich_points_amount,is_active,cooldown_seconds,daily_limit) VALUES('fixture_concurrent_reward','Synthetic only','profile',7,0,2,true,0,0);
