-- V1: application roles must not have table-wide destructive TRUNCATE access.
-- Preserve all row-level CRUD grants, policies, records and service-role access.
BEGIN;
REVOKE TRUNCATE ON ALL TABLES IN SCHEMA public FROM anon, authenticated, PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE TRUNCATE ON TABLES FROM anon, authenticated, PUBLIC;
-- Managed owners may require separate operator authorization. Fail closed
-- rather than report success while inherited or default grants remain.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r','p')
      AND (has_table_privilege('anon', c.oid, 'TRUNCATE')
        OR has_table_privilege('authenticated', c.oid, 'TRUNCATE'))
  ) THEN
    RAISE EXCEPTION 'V1 public TRUNCATE boundary: effective application grants remain';
  END IF;
END
$$;
COMMIT;
