drop index if exists public.rich_notifications_user_read_created_idx;
drop index if exists public.search_clicks_user_created_idx;
drop index if exists public.search_queries_user_created_idx;

create index if not exists creator_alert_subscriptions_creator_id_idx on public.creator_alert_subscriptions (creator_id);
create index if not exists content_review_queue_creator_id_idx on public.content_review_queue (creator_id);
create index if not exists content_review_queue_reviewed_by_idx on public.content_review_queue (reviewed_by);
create index if not exists moderation_reports_assigned_admin_id_idx on public.moderation_reports (assigned_admin_id);
create index if not exists user_xp_ledger_user_created_idx on public.user_xp_ledger (user_id, created_at desc);
create index if not exists user_badges_user_unlocked_idx on public.user_badges (user_id, unlocked_at desc);