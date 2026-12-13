insert into public.xp_events(event_key, title, section, xp_amount, coins_amount, rich_points_amount, cooldown_seconds, daily_limit, is_active, metadata)
values
  ('music_play', 'Music Play', 'music', 15, 0, 15, 60, 80, true, '{}'::jsonb),
  ('podcast_play', 'Podcast Play', 'podcast', 15, 0, 15, 60, 80, true, '{}'::jsonb),
  ('radio_listen', 'Radio Listen', 'radio', 12, 0, 12, 60, 100, true, '{}'::jsonb),
  ('live_watch', 'Live Watch', 'live', 20, 0, 20, 60, 120, true, '{}'::jsonb),
  ('store_action', 'Store Action', 'store', 25, 0, 25, 120, 50, true, '{}'::jsonb),
  ('game_room_join', 'Game Room Join', 'gaming', 20, 0, 20, 60, 80, true, '{}'::jsonb),
  ('game_move', 'Game Move', 'gaming', 5, 0, 5, 15, 200, true, '{}'::jsonb),
  ('game_score_submit', 'Game Score Submit', 'gaming', 50, 0, 50, 60, 50, true, '{}'::jsonb),
  ('live_chat', 'Live Chat', 'live', 8, 0, 8, 15, 150, true, '{}'::jsonb)
on conflict (event_key) do update
set title = excluded.title,
    section = excluded.section,
    xp_amount = excluded.xp_amount,
    coins_amount = excluded.coins_amount,
    rich_points_amount = excluded.rich_points_amount,
    cooldown_seconds = excluded.cooldown_seconds,
    daily_limit = excluded.daily_limit,
    is_active = true,
    updated_at = now();

update public.xp_events
set is_active = false,
    updated_at = now()
where event_key in ('profile_view', 'avatar_save', 'section_visit');