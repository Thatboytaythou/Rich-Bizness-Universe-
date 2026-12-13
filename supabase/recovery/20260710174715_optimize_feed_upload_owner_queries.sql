create index if not exists idx_feed_posts_user_created_at on public.feed_posts (user_id, created_at desc);
create index if not exists idx_uploads_user_created_at on public.uploads (user_id, created_at desc);
create index if not exists idx_uploads_user_status_created_at on public.uploads (user_id, processing_status, created_at desc);