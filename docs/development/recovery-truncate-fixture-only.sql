-- REVIEW ONLY: disposable recovery database; never run on production.
-- This removes only TRUNCATE from the two browser roles and PUBLIC.
DO $guard$ BEGIN
 IF current_database() <> 'rb_recovery_fixture' OR current_user <> 'postgres' OR to_regclass('pg_temp.grant_inventory') IS NULL THEN
  RAISE EXCEPTION 'Disposable recovery fixture with temporary inventory required';
 END IF;
END $guard$;
DO $repair$ DECLARE t record; r text; BEGIN
 FOR t IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='public' AND c.relkind IN ('r','p') LOOP
  EXECUTE format('REVOKE TRUNCATE ON TABLE public.%I FROM PUBLIC,anon,authenticated',t.relname);
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
   IF has_table_privilege(r,format('public.%I',t.relname),'TRUNCATE') THEN
    RAISE EXCEPTION 'Remaining inherited privilege: % %',r,t.relname;
   END IF;
  END LOOP;
 END LOOP;
END $repair$;
-- Fixture owners model the two confirmed production default ACL sources.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE TRUNCATE ON TABLES FROM PUBLIC,anon,authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE rb_fixture_schema_owner IN SCHEMA public REVOKE TRUNCATE ON TABLES FROM PUBLIC,anon,authenticated;
