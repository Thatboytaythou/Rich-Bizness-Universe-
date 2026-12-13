create index if not exists idx_rich_notifications_user_created_at on public.rich_notifications (user_id, created_at desc);
create index if not exists idx_rich_notifications_user_unread_created_at on public.rich_notifications (user_id, is_read, created_at desc);
create index if not exists idx_notification_reads_user_read_at on public.notification_reads (user_id, read_at desc);
create index if not exists idx_push_devices_user_active_seen on public.push_devices (user_id, is_active, last_seen_at desc);