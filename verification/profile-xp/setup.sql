\set ON_ERROR_STOP on
DO $$BEGIN IF current_database()<>'rb_profile_fixture' OR current_user<>'postgres' OR inet_server_addr() IS NOT NULL THEN RAISE EXCEPTION 'Disposable socket fixture required'; END IF; END$$;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA auth;
CREATE SCHEMA extensions;
CREATE SCHEMA storage;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
GRANT USAGE ON SCHEMA auth TO authenticated,anon;
INSERT INTO auth.users VALUES ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222'),('33333333-3333-4333-8333-333333333333');
\ir ../../scripts/test-academy-xp-fixture.sql
ALTER TABLE public.profiles ADD COLUMN username text, ADD COLUMN has_profile_identity boolean DEFAULT false, ADD COLUMN onboarding_state text DEFAULT 'pending', ADD COLUMN bio text, ADD COLUMN avatar_url text, ADD COLUMN banner_url text, ADD COLUMN website_url text, ADD COLUMN instagram_url text, ADD COLUMN youtube_url text, ADD COLUMN tiktok_url text, ADD COLUMN facebook_url text, ADD COLUMN snapchat_url text;
ALTER TABLE public.xp_events ADD COLUMN title text NOT NULL DEFAULT 'Fixture title';
UPDATE public.xp_events SET xp_amount=10,rich_points_amount=3,coins_amount=0,cooldown_seconds=60,daily_limit=10 WHERE event_key='profile_updated';
INSERT INTO public.xp_events(event_key,section,xp_amount,coins_amount,rich_points_amount,is_active,cooldown_seconds,daily_limit) VALUES ('profile_complete','profile',150,10,150,true,0,1),('profile_completed','profile',100,10,10,false,0,1);
CREATE TABLE public.xp_rule_bindings(source_table text,event_key text,is_active boolean);
ALTER TABLE public.profiles DISABLE TRIGGER trg_profiles_xp_update_queue;
UPDATE public.profiles SET username='fixture_existing',display_name='Existing',has_profile_identity=true,onboarding_state='complete',bio='A previously completed profile biography' WHERE id='22222222-2222-4222-8222-222222222222';
ALTER TABLE public.profiles ENABLE TRIGGER trg_profiles_xp_update_queue;
CREATE FUNCTION public.rb_award_profile_completion() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $$BEGIN IF NOT coalesce(OLD.has_profile_identity,false) AND coalesce(NEW.has_profile_identity,false) THEN INSERT INTO public.xp_event_queue(user_id,event_key,section,source_table,source_id,status,payload) VALUES(NEW.id,'profile_complete','profile','profiles',NEW.id,'pending',jsonb_build_object('trigger','profile_completion')); END IF; RETURN NEW; END$$;
CREATE TRIGGER trg_profiles_xp_completion AFTER UPDATE OF has_profile_identity ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.rb_award_profile_completion();
INSERT INTO public.user_xp_ledger(user_id,event_key,section,xp_amount,coins_amount,rich_points_amount,source_table,source_id,metadata) VALUES('22222222-2222-4222-8222-222222222222','profile_updated','profile',10,0,3,'profiles','22222222-2222-4222-8222-222222222222','{"historical":true}');
CREATE TEMP TABLE historical_ledger AS SELECT * FROM public.user_xp_ledger;
\ir proposal.sql
DO $$BEGIN IF EXISTS(SELECT * FROM historical_ledger EXCEPT SELECT * FROM public.user_xp_ledger) OR (SELECT count(*) FROM public.user_xp_ledger)<>(SELECT count(*) FROM historical_ledger) OR EXISTS(SELECT 1 FROM rb_profile_xp_private.reward_state) THEN RAISE EXCEPTION 'Installation changed historical data'; END IF; END$$;
