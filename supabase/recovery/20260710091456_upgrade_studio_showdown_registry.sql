insert into public.xp_events (event_key,title,section,xp_amount,coins_amount,rich_points_amount,cooldown_seconds,daily_limit,is_active,metadata)
values ('studio_showdown_session','Studio Showdown Session','gaming',35,15,20,60,20,true,'{"game_slug":"studio-showdown","source":"games/studio-showdown"}'::jsonb)
on conflict (event_key) do update set title=excluded.title,section=excluded.section,xp_amount=excluded.xp_amount,coins_amount=excluded.coins_amount,rich_points_amount=excluded.rich_points_amount,cooldown_seconds=excluded.cooldown_seconds,daily_limit=excluded.daily_limit,is_active=true,metadata=excluded.metadata,updated_at=now();

update public.games
set play_url='/games/studio-showdown/',
    game_type='arcade',
    is_active=true,
    is_featured=true,
    metadata=coalesce(metadata,'{}'::jsonb) || '{"runtime":"rhythm-v2","module_owner":"/games/studio-showdown/","features":["rhythm_battle","missions","leaderboard","verified_scores","xp","music_link","mobile_controls"],"updated_by":"audit/24-games-separation"}'::jsonb,
    updated_at=now()
where slug='studio-showdown';

create index if not exists game_scores_studio_showdown_rank_idx on public.game_scores (score desc, created_at desc) where game_slug='studio-showdown';
create index if not exists game_sessions_studio_showdown_user_idx on public.game_sessions (user_id, created_at desc) where game_slug='studio-showdown';