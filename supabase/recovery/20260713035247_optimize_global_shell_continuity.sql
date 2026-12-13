create index if not exists profiles_last_route_idx on public.profiles(last_route) where last_route is not null;
create index if not exists dm_threads_last_message_at_idx on public.dm_threads(last_message_at desc) where last_message_at is not null;
create index if not exists dm_thread_members_user_status_read_idx on public.dm_thread_members(user_id,status,last_read_at);
create index if not exists rich_notifications_user_unread_created_idx on public.rich_notifications(user_id,created_at desc) where is_read=false;