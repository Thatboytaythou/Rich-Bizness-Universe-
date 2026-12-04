-- REVIEW ONLY. After owner approves and creates the three synthetic accounts and new private bucket using managed APIs.
-- External project target must be zsancpcyhdidrlezggrl. Never run on production.
BEGIN;
DO $$BEGIN
 IF to_regclass('rb_v1_transport_review.members') IS NULL OR to_regnamespace('supabase_migrations') IS NOT NULL OR (SELECT count(*) FROM auth.users)<>5 OR (SELECT count(*) FROM public.profiles)<>5 OR (SELECT count(*) FROM rb_v1_transport_review.members)<>0
 OR NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='rb-v1-transport-review-20261203' AND public=false AND file_size_limit BETWEEN 128 AND 4096 AND allowed_mime_types=ARRAY['image/png']::text[])
 OR (SELECT count(*) FROM storage.buckets)<>22 OR EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='rb-v1-transport-review-20261203')
 OR (SELECT count(*) FROM auth.users u JOIN public.profiles p ON p.id=u.id WHERE lower(u.email) IN ('rbv1t261203-owner@example.invalid','rbv1t261203-member@example.invalid','rbv1t261203-outsider@example.invalid') AND u.email_confirmed_at IS NOT NULL)<>3
 THEN RAISE EXCEPTION 'Synthetic setup mismatch'; END IF;
END$$;
INSERT INTO rb_v1_transport_review.members(user_id,member_role)
SELECT id, CASE lower(email) WHEN 'rbv1t261203-owner@example.invalid' THEN 'owner' WHEN 'rbv1t261203-member@example.invalid' THEN 'member' WHEN 'rbv1t261203-outsider@example.invalid' THEN 'outsider' END
FROM auth.users WHERE lower(email) IN ('rbv1t261203-owner@example.invalid','rbv1t261203-member@example.invalid','rbv1t261203-outsider@example.invalid');
COMMIT;
