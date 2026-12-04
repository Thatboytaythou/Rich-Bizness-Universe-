\set ON_ERROR_STOP on
DO $$BEGIN IF current_database()<>'rb_transport_fixture' OR current_user<>'postgres' OR inet_server_addr() IS NOT NULL OR current_setting('server_version') NOT LIKE '17.6%' THEN RAISE EXCEPTION 'Disposable PostgreSQL 17.6 socket fixture required'; END IF; END$$;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE SCHEMA storage;
CREATE TABLE auth.users(id uuid PRIMARY KEY,email text UNIQUE,email_confirmed_at timestamptz);
CREATE TABLE auth.identities(id uuid PRIMARY KEY);
CREATE TABLE auth.sessions(id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}')$$;
GRANT USAGE ON SCHEMA auth,storage TO anon,authenticated;
CREATE TABLE public.profiles(id uuid PRIMARY KEY REFERENCES auth.users ON DELETE CASCADE, username text);
CREATE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $$BEGIN INSERT INTO profiles(id,username) VALUES(new.id,split_part(new.email,'@',1)); RETURN new; END$$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
CREATE TABLE storage.buckets(id text PRIMARY KEY,public boolean,file_size_limit bigint,allowed_mime_types text[]);
CREATE TABLE storage.objects(id uuid DEFAULT gen_random_uuid() PRIMARY KEY,bucket_id text NOT NULL REFERENCES storage.buckets,name text NOT NULL,owner_id text,metadata jsonb,UNIQUE(bucket_id,name));
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,UPDATE,DELETE ON storage.objects TO anon,authenticated;
-- Deliberately broad old permissive policy: stronger adversarial test than owner-folder-only grants.
CREATE POLICY fixture_old_broad ON storage.objects FOR ALL TO PUBLIC USING(true) WITH CHECK(true);
DO $$BEGIN FOR i IN 1..47 LOOP EXECUTE format('CREATE POLICY old_storage_%s ON storage.objects FOR SELECT TO PUBLIC USING(true)',i); END LOOP; END$$;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DO $$BEGIN FOR i IN 1..59 LOOP EXECUTE format('CREATE TABLE public.fixture_old_%s (id int PRIMARY KEY, contents text)',i); EXECUTE format('ALTER TABLE public.fixture_old_%s ENABLE ROW LEVEL SECURITY',i); EXECUTE format('CREATE POLICY old_public_%s ON public.fixture_old_%s FOR SELECT TO authenticated USING(true)',i,i); END LOOP; FOR i IN 1..119 LOOP EXECUTE format('CREATE POLICY old_profile_%s ON public.profiles FOR SELECT TO authenticated USING(true)',i); END LOOP; END$$;
INSERT INTO auth.users VALUES('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','historical-one@example.invalid',now()),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','historical-two@example.invalid',now());
INSERT INTO storage.buckets SELECT 'legacy-'||i,true,null,null FROM generate_series(1,21) g(i);
INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) SELECT 'legacy-1','historical-'||i||'.png','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','{}' FROM generate_series(1,7) g(i);
INSERT INTO public.fixture_old_1 SELECT i,'synthetic historical row' FROM generate_series(1,47) g(i);
CREATE TEMP TABLE old_profiles AS SELECT * FROM public.profiles;
CREATE TEMP TABLE old_accounts AS SELECT * FROM auth.users;
CREATE TEMP TABLE old_storage AS SELECT * FROM storage.objects;
CREATE TEMP TABLE old_buckets AS SELECT * FROM storage.buckets;
CREATE TEMP TABLE old_rows AS SELECT * FROM public.fixture_old_1;
CREATE TEMP TABLE old_policies AS SELECT * FROM pg_policies WHERE schemaname IN ('public','storage');
-- Original catalog guard shape; real row digests deliberately excluded from public repository.
CREATE FUNCTION pg_temp.catalog_guard() RETURNS void LANGUAGE plpgsql AS $$BEGIN
 IF current_setting('server_version') NOT LIKE '17.6%' OR to_regnamespace('supabase_migrations') IS NOT NULL
 OR (SELECT count(*) FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind IN ('r','p'))<>60
 OR (SELECT count(*) FROM pg_policies WHERE schemaname='public')<>178
 OR (SELECT count(*) FROM pg_policies WHERE schemaname='storage' AND tablename='objects')<>48
 OR to_regnamespace('rb_v1_transport_review') IS NOT NULL
 OR EXISTS(SELECT 1 FROM storage.buckets WHERE id='rb-v1-transport-review-20261203')
 OR EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname LIKE 'rb_v1_transport_review_%')
 OR EXISTS(SELECT 1 FROM auth.users WHERE lower(email) IN ('rbv1t261203-owner@example.invalid','rbv1t261203-member@example.invalid','rbv1t261203-outsider@example.invalid'))
 THEN RAISE EXCEPTION 'Wrong project, collision, or catalog drift'; END IF;
END$$;
SELECT pg_temp.catalog_guard();
CREATE SCHEMA supabase_migrations;
DO $$BEGIN BEGIN PERFORM pg_temp.catalog_guard(); RAISE EXCEPTION 'Guard admitted forbidden ledger'; EXCEPTION WHEN raise_exception THEN IF sqlerrm<>'Wrong project, collision, or catalog drift' THEN RAISE; END IF; END; END$$;
DROP SCHEMA supabase_migrations;
INSERT INTO storage.buckets VALUES('rb-v1-transport-review-20261203',false,4096,ARRAY['image/png']);
DO $$BEGIN BEGIN PERFORM pg_temp.catalog_guard(); RAISE EXCEPTION 'Guard admitted collision'; EXCEPTION WHEN raise_exception THEN IF sqlerrm<>'Wrong project, collision, or catalog drift' THEN RAISE; END IF; END; END$$;
DELETE FROM storage.buckets WHERE id='rb-v1-transport-review-20261203';
SELECT pg_temp.catalog_guard();
BEGIN;
\ir policy-body.sql
-- The body commits. No live guards or private digests are included here.
INSERT INTO auth.users VALUES('11111111-1111-4111-8111-111111111111','rbv1t261203-owner@example.invalid',now()),('22222222-2222-4222-8222-222222222222','rbv1t261203-member@example.invalid',now()),('33333333-3333-4333-8333-333333333333','rbv1t261203-outsider@example.invalid',now());
INSERT INTO storage.buckets VALUES('rb-v1-transport-review-20261203',false,4096,ARRAY['image/png']);
\ir enrollment.sql
DO $$BEGIN
 IF has_table_privilege('authenticated','rb_v1_transport_review.members','SELECT,INSERT,UPDATE,DELETE') OR has_schema_privilege('anon','rb_v1_transport_review','USAGE') OR has_function_privilege('anon','rb_v1_transport_review.allowed(text)','EXECUTE') THEN RAISE EXCEPTION 'Membership boundary failed'; END IF;
 IF (SELECT count(*) FROM public.profiles)<>5 OR (SELECT count(*) FROM rb_v1_transport_review.members)<>3 THEN RAISE EXCEPTION 'Synthetic account trigger/enrollment failed'; END IF;
END$$;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',false);
DO $$BEGIN
 BEGIN INSERT INTO storage.objects(bucket_id,name,owner_id) VALUES('rb-v1-transport-review-20261203','probe.png',auth.uid()::text); RAISE EXCEPTION 'Outsider upload accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF (SELECT count(*) FROM storage.objects WHERE bucket_id='legacy-1')<>7 THEN RAISE EXCEPTION 'Legacy policy behavior changed'; END IF;
END$$;
SELECT set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
DO $$BEGIN BEGIN INSERT INTO storage.objects(bucket_id,name,owner_id) VALUES('rb-v1-transport-review-20261203','probe.png',auth.uid()::text); RAISE EXCEPTION 'Member upload accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END$$;
SELECT set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
DO $$BEGIN
 BEGIN INSERT INTO storage.objects(bucket_id,name,owner_id) VALUES('rb-v1-transport-review-20261203','wrong.png',auth.uid()::text); RAISE EXCEPTION 'Wrong path accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO storage.objects(bucket_id,name,owner_id) VALUES('rb-v1-transport-review-20261203','probe.png','22222222-2222-4222-8222-222222222222'); RAISE EXCEPTION 'Owner spoof accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END$$;
INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES('rb-v1-transport-review-20261203','probe.png',auth.uid()::text,'{"fixture":true}');
DO $$BEGIN
 IF (SELECT count(*) FROM storage.objects WHERE bucket_id='rb-v1-transport-review-20261203')<>1 THEN RAISE EXCEPTION 'Owner read failed'; END IF;
 UPDATE storage.objects SET metadata='{"replaced":true}' WHERE bucket_id='rb-v1-transport-review-20261203'; IF found THEN RAISE EXCEPTION 'Owner replace accepted'; END IF;
 DELETE FROM storage.objects WHERE bucket_id='rb-v1-transport-review-20261203'; IF found THEN RAISE EXCEPTION 'Owner delete accepted'; END IF;
 BEGIN INSERT INTO storage.objects(bucket_id,name,owner_id) VALUES('rb-v1-transport-review-20261203','probe.png',auth.uid()::text) ON CONFLICT(bucket_id,name) DO UPDATE SET metadata='{}'; RAISE EXCEPTION 'Upsert accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END$$;
SELECT set_config('request.jwt.claims','{"is_anonymous":true}',false);
DO $$BEGIN IF EXISTS(SELECT FROM storage.objects WHERE bucket_id='rb-v1-transport-review-20261203') THEN RAISE EXCEPTION 'Anonymous authenticated identity read accepted'; END IF; END$$;
SELECT set_config('request.jwt.claims','{}',false);
SELECT set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
DO $$BEGIN IF (SELECT count(*) FROM storage.objects WHERE bucket_id='rb-v1-transport-review-20261203')<>1 THEN RAISE EXCEPTION 'Member read failed'; END IF; END$$;
SELECT set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',false);
DO $$BEGIN IF EXISTS(SELECT FROM storage.objects WHERE bucket_id='rb-v1-transport-review-20261203') THEN RAISE EXCEPTION 'Outsider read accepted'; END IF; END$$;
RESET ROLE;
SET ROLE anon;
DO $$BEGIN
 IF EXISTS(SELECT FROM storage.objects WHERE bucket_id='rb-v1-transport-review-20261203') THEN RAISE EXCEPTION 'Anon read accepted'; END IF;
 BEGIN INSERT INTO storage.objects(bucket_id,name,owner_id) VALUES('rb-v1-transport-review-20261203','other.png',null); RAISE EXCEPTION 'Anon insert accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF (SELECT count(*) FROM storage.objects WHERE bucket_id='legacy-1')<>7 THEN RAISE EXCEPTION 'Legacy anon changed'; END IF;
END$$;
RESET ROLE;
\ir revoke.sql
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
DO $$BEGIN IF EXISTS(SELECT FROM storage.objects WHERE bucket_id='rb-v1-transport-review-20261203') THEN RAISE EXCEPTION 'Revoked member read accepted'; END IF; END$$;
SELECT set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
DO $$BEGIN IF (SELECT count(*) FROM storage.objects WHERE bucket_id='rb-v1-transport-review-20261203')<>1 THEN RAISE EXCEPTION 'Owner lost access'; END IF; END$$;
RESET ROLE;
DO $$BEGIN
 IF EXISTS(SELECT * FROM old_profiles EXCEPT SELECT * FROM public.profiles) OR EXISTS(SELECT * FROM old_accounts EXCEPT SELECT * FROM auth.users) OR EXISTS(SELECT * FROM old_storage EXCEPT SELECT * FROM storage.objects) OR EXISTS(SELECT * FROM old_buckets EXCEPT SELECT * FROM storage.buckets) OR EXISTS(SELECT * FROM old_rows EXCEPT SELECT * FROM public.fixture_old_1) OR EXISTS(SELECT * FROM old_policies EXCEPT SELECT * FROM pg_policies) THEN RAISE EXCEPTION 'Historical fixture data or policy drift'; END IF;
 IF (SELECT count(*) FROM storage.objects)<>8 OR (SELECT count(*) FROM storage.buckets)<>22 OR (SELECT count(*) FROM public.profiles)<>5 OR (SELECT count(*) FROM public.fixture_old_1)<>47 THEN RAISE EXCEPTION 'Unexpected row changes'; END IF;
END$$;
\echo MANAGED_TRANSPORT_SQL_REHEARSAL_PASS
