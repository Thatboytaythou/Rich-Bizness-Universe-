update public.games set play_url = '/games/' || slug || '/' where slug is not null;
create unique index if not exists game_likes_game_user_unique on public.game_likes(game_id,user_id) where clip_id is null and game_id is not null;
create unique index if not exists game_likes_clip_user_unique on public.game_likes(clip_id,user_id) where clip_id is not null;
create index if not exists game_scores_game_score_idx on public.game_scores(game_id,score desc);
create index if not exists game_rooms_game_status_idx on public.game_rooms(game_key,status,created_at desc);