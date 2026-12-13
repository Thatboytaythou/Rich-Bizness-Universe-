-- Candidate: remove direct Live financial read/write access while preserving public catalogue and owner content operations.
-- Run the existing isolated Live database verification before applying to production.
-- Explicit known columns prevent newly added columns becoming public by default.
DO $live_column_boundary$
DECLARE
  read_cols text;
  write_cols text;
  all_cols text;
  required_financial_cols text[] := ARRAY['total_revenue_cents','platform_fee_cents','creator_amount_cents'];
  private_cols text[] := ARRAY['total_revenue_cents','platform_fee_cents','creator_amount_cents','metadata','moderation_config'];
  known_cols text[] := ARRAY['id','creator_id','slug','display_slug','title','description','category','status','status_label','access_type','price_cents','currency','livekit_room_name','display_room_name','thumbnail_url','cover_url','recording_url','viewer_count','peak_viewers','total_chat_messages','total_reactions','total_revenue_cents','platform_fee_cents','creator_amount_cents','is_chat_enabled','is_cohost_enabled','is_vip_enabled','is_featured','started_at','ended_at','last_activity_at','metadata','created_at','updated_at','stream_protocol','latency_mode','recording_enabled','transcription_enabled','moderation_config','layout_config','quality_config'];
BEGIN
  IF NOT (SELECT count(*)=3 FROM pg_attribute WHERE attrelid='public.live_streams'::regclass AND attname::text=ANY(required_financial_cols) AND attnum>0 AND NOT attisdropped) THEN
    RAISE EXCEPTION 'Live financial columns absent; review schema before applying';
  END IF;
  SELECT string_agg(quote_ident(attname),', ' ORDER BY attnum),
         string_agg(quote_ident(attname),', ' ORDER BY attnum) FILTER (WHERE attname::text=ANY(known_cols) AND NOT attname::text=ANY(private_cols)),
         string_agg(quote_ident(attname),', ' ORDER BY attnum) FILTER (WHERE attname::text=ANY(known_cols) AND NOT attname::text=ANY(required_financial_cols))
    INTO all_cols,read_cols,write_cols
    FROM pg_attribute WHERE attrelid='public.live_streams'::regclass AND attnum>0 AND NOT attisdropped;
  REVOKE SELECT,INSERT,UPDATE ON TABLE public.live_streams FROM PUBLIC,anon,authenticated;
  EXECUTE format('REVOKE SELECT (%1$s), INSERT (%1$s), UPDATE (%1$s) ON TABLE public.live_streams FROM PUBLIC,anon,authenticated',all_cols);
  EXECUTE format('GRANT SELECT (%s) ON TABLE public.live_streams TO anon,authenticated',read_cols);
  EXECUTE format('GRANT INSERT (%1$s), UPDATE (%1$s) ON TABLE public.live_streams TO authenticated',write_cols);
  IF EXISTS (SELECT 1 FROM unnest(private_cols) AS c(name) JOIN pg_attribute a ON a.attrelid='public.live_streams'::regclass AND a.attname::text=c.name AND a.attnum>0 AND NOT a.attisdropped WHERE has_column_privilege('anon','public.live_streams',c.name,'SELECT') OR has_column_privilege('authenticated','public.live_streams',c.name,'SELECT')) THEN
    RAISE EXCEPTION 'Private Live column remains readable';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(required_financial_cols) AS c(name) WHERE has_column_privilege('anon','public.live_streams',c.name,'INSERT') OR has_column_privilege('authenticated','public.live_streams',c.name,'INSERT') OR has_column_privilege('anon','public.live_streams',c.name,'UPDATE') OR has_column_privilege('authenticated','public.live_streams',c.name,'UPDATE')) THEN
    RAISE EXCEPTION 'Live financial column remains directly writable';
  END IF;
  IF NOT has_column_privilege('service_role','public.live_streams','total_revenue_cents','UPDATE') OR NOT has_column_privilege('service_role','public.live_streams','total_revenue_cents','SELECT') THEN
    RAISE EXCEPTION 'Privileged Live settlement access would be lost';
  END IF;
END
$live_column_boundary$;
