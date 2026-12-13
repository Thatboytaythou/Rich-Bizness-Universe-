do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='game_missions') then alter publication supabase_realtime add table public.game_missions; end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='game_player_progress') then alter publication supabase_realtime add table public.game_player_progress; end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='game_runtime_manifests') then alter publication supabase_realtime add table public.game_runtime_manifests; end if;
end $$;

create index if not exists idx_games_catalog_order on public.games (((metadata->>'catalog_order')::integer), title);
create index if not exists idx_game_player_progress_user_updated on public.game_player_progress (user_id, updated_at desc);
create index if not exists idx_game_sessions_user_game_active on public.game_sessions (user_id, game_id, started_at desc) where ended_at is null;
create index if not exists idx_game_scores_game_score on public.game_scores (game_id, score desc, created_at desc);
create index if not exists idx_game_rooms_game_status on public.game_rooms (game_id, status, updated_at desc);
create index if not exists idx_game_comments_game_created on public.game_comments (game_id, created_at desc);
create index if not exists idx_game_likes_game_created on public.game_likes (game_id, created_at desc);
create index if not exists idx_game_runtime_manifests_active on public.game_runtime_manifests (game_id, is_active, updated_at desc);