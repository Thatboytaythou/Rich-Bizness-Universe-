\set ON_ERROR_STOP on
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}')$$;
GRANT USAGE ON SCHEMA auth TO authenticated,anon;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
INSERT INTO auth.users VALUES ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222'),('33333333-3333-4333-8333-333333333333'),('44444444-4444-4444-8444-444444444444');
\ir ../../scripts/test-dm-private-storage.sql
-- Expand original fixture to production-observed fields used by legacy RPCs.
ALTER TABLE public.dm_threads ALTER COLUMN id SET DEFAULT gen_random_uuid(), ADD COLUMN title text, ADD COLUMN thread_type text DEFAULT 'direct' CHECK(thread_type IN ('direct','group','session','lounge','smoke_room')), ADD COLUMN created_by uuid;
ALTER TABLE public.dm_thread_members ADD COLUMN role text DEFAULT 'member' CHECK(role IN ('owner','admin','member','guest')), ADD CHECK(status IN ('active','left','removed','blocked'));
ALTER TABLE public.dm_call_sessions ALTER COLUMN id SET DEFAULT gen_random_uuid(), ADD COLUMN call_theme text, ADD COLUMN visual_style text, ADD COLUMN metadata jsonb, ADD UNIQUE(livekit_room_name), ADD CHECK(call_status IN ('ringing','active','ended','missed','declined','cancelled')), ADD CHECK(call_type IN ('audio','video','live_room'));
ALTER TABLE public.dm_call_participants ADD COLUMN role text DEFAULT 'participant' CHECK(role IN ('host','participant','guest')), ADD COLUMN audio_enabled boolean, ADD COLUMN video_enabled boolean, ADD COLUMN joined_at timestamptz, ADD COLUMN metadata jsonb, ADD CHECK(status IN ('invited','joined','left','declined','missed','removed'));
CREATE TABLE public.profiles(id uuid PRIMARY KEY REFERENCES auth.users,display_name text,username text,account_status text DEFAULT 'active',privacy_config jsonb DEFAULT '{}');
INSERT INTO public.profiles(id,display_name) SELECT id,'Synthetic user' FROM auth.users;
CREATE TABLE public.user_settings(user_id uuid PRIMARY KEY REFERENCES public.profiles,dm_privacy text DEFAULT 'followers');
INSERT INTO public.user_settings(user_id,dm_privacy) SELECT id,'followers' FROM auth.users;
CREATE TABLE public.followers(follower_id uuid REFERENCES public.profiles,following_id uuid REFERENCES public.profiles,PRIMARY KEY(follower_id,following_id));
INSERT INTO public.followers VALUES ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222'),('11111111-1111-4111-8111-111111111111','44444444-4444-4444-8444-444444444444'),('44444444-4444-4444-8444-444444444444','11111111-1111-4111-8111-111111111111');
\ir admission.sql
