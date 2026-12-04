-- REVIEW ONLY. Test-only member revocation. Never touch historical users.
BEGIN;
DO $$DECLARE n integer; BEGIN
 IF to_regnamespace('supabase_migrations') IS NOT NULL OR (SELECT count(*) FROM rb_v1_transport_review.members)<>3 THEN RAISE EXCEPTION 'Unexpected environment'; END IF;
 UPDATE rb_v1_transport_review.members m SET active=false FROM auth.users u WHERE u.id=m.user_id AND lower(u.email)='rbv1t261203-member@example.invalid' AND m.member_role='member' AND m.active;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Unexpected membership state'; END IF;
END$$;
COMMIT;
