CREATE SCHEMA rb_v1_transport_review;
REVOKE ALL ON SCHEMA rb_v1_transport_review FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE rb_v1_transport_review.members (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
 member_role text NOT NULL UNIQUE CHECK(member_role IN ('owner','member','outsider')),
 active boolean NOT NULL DEFAULT true
);
ALTER TABLE rb_v1_transport_review.members ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON rb_v1_transport_review.members FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION rb_v1_transport_review.allowed(p_action text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT COALESCE(auth.jwt()->>'is_anonymous','false')='false' AND EXISTS(
 SELECT 1 FROM rb_v1_transport_review.members m WHERE m.user_id=auth.uid() AND m.active
 AND ((p_action='read' AND m.member_role IN ('owner','member')) OR (p_action='upload' AND m.member_role='owner')))
$$;
REVOKE ALL ON FUNCTION rb_v1_transport_review.allowed(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA rb_v1_transport_review TO authenticated;
GRANT EXECUTE ON FUNCTION rb_v1_transport_review.allowed(text) TO authenticated;
-- Exact new bucket/path only. Other bucket policy outcomes remain unchanged.
CREATE POLICY rb_v1_transport_review_read ON storage.objects FOR SELECT TO authenticated USING (
 bucket_id='rb-v1-transport-review-20261203' AND name='probe.png' AND rb_v1_transport_review.allowed('read'));
CREATE POLICY rb_v1_transport_review_upload ON storage.objects FOR INSERT TO authenticated WITH CHECK (
 bucket_id='rb-v1-transport-review-20261203' AND name='probe.png' AND owner_id=auth.uid()::text AND rb_v1_transport_review.allowed('upload'));
CREATE POLICY rb_v1_transport_review_read_guard ON storage.objects AS RESTRICTIVE FOR SELECT TO authenticated USING (
 bucket_id<>'rb-v1-transport-review-20261203' OR (name='probe.png' AND rb_v1_transport_review.allowed('read')));
CREATE POLICY rb_v1_transport_review_upload_guard ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (
 bucket_id<>'rb-v1-transport-review-20261203' OR (name='probe.png' AND owner_id=auth.uid()::text AND rb_v1_transport_review.allowed('upload')));
CREATE POLICY rb_v1_transport_review_anon_guard ON storage.objects AS RESTRICTIVE FOR ALL TO anon
 USING (bucket_id<>'rb-v1-transport-review-20261203') WITH CHECK (bucket_id<>'rb-v1-transport-review-20261203');
CREATE POLICY rb_v1_transport_review_update_guard ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated
 USING (bucket_id<>'rb-v1-transport-review-20261203') WITH CHECK (bucket_id<>'rb-v1-transport-review-20261203');
CREATE POLICY rb_v1_transport_review_delete_guard ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
 USING (bucket_id<>'rb-v1-transport-review-20261203');
COMMIT;
