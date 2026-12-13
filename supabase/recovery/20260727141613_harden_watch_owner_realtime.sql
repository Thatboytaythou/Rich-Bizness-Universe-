grant select on public.watch_comments, public.watch_likes, public.watch_progress, public.watch_sessions, public.watchlist_items to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='watch_likes') then alter publication supabase_realtime add table public.watch_likes; end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='watch_progress') then alter publication supabase_realtime add table public.watch_progress; end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='watch_sessions') then alter publication supabase_realtime add table public.watch_sessions; end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='watchlist_items') then alter publication supabase_realtime add table public.watchlist_items; end if;
end $$;

create index if not exists watch_progress_user_last_watched_idx on public.watch_progress(user_id,last_watched_at desc);
create index if not exists watch_sessions_user_active_idx on public.watch_sessions(user_id,last_activity_at desc) where ended_at is null;
create index if not exists watch_comments_source_created_idx on public.watch_comments(source_type,source_id,created_at);
create index if not exists watch_likes_user_source_idx on public.watch_likes(user_id,source_type,source_id);
create index if not exists watchlist_items_user_created_idx on public.watchlist_items(user_id,created_at desc);