drop policy if exists feed_post_saves_owner_all on public.feed_post_saves;
drop policy if exists feed_reposts_owner_delete on public.feed_reposts;
drop policy if exists feed_reposts_owner_insert on public.feed_reposts;
drop policy if exists feed_reposts_read on public.feed_reposts;
drop index if exists public.idx_game_scores_game_score;
drop index if exists public.watch_progress_user_recent_idx;
drop index if exists public.watchlist_user_recent_idx;