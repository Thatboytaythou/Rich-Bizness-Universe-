create index if not exists dm_thread_members_user_status_idx on public.dm_thread_members(user_id,status,joined_at desc);
create index if not exists dm_messages_thread_created_idx on public.dm_messages(thread_id,created_at);
create index if not exists dm_typing_status_thread_updated_idx on public.dm_typing_status(thread_id,updated_at desc);
create index if not exists rich_notifications_user_read_created_idx on public.rich_notifications(user_id,is_read,created_at desc);
create index if not exists search_queries_user_created_idx on public.search_queries(user_id,created_at desc);
create index if not exists search_clicks_user_created_idx on public.search_clicks(user_id,created_at desc);