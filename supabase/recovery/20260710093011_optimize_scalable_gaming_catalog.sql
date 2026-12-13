create index if not exists games_catalog_active_featured_idx on public.games (is_active, is_featured desc, updated_at desc);
create index if not exists games_catalog_type_idx on public.games (game_type, is_active, updated_at desc);
create index if not exists game_scores_leaderboard_idx on public.game_scores (score desc, created_at desc);
update public.games
set play_url = '/games/avatar-free-roam/',
    metadata = coalesce(metadata,'{}'::jsonb) || jsonb_build_object('module_owner','/games/avatar-free-roam/','runtime','canvas-v2','hub_ready',true),
    updated_at = now()
where slug = 'avatar-free-roam';
update public.games
set metadata = coalesce(metadata,'{}'::jsonb) || jsonb_build_object('hub_ready',true,'catalog_version',2),
    updated_at = now()
where slug in ('rich-chess','money-road-runner','smoke-city-hustle','studio-showdown');