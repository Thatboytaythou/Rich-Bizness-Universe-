insert into public.xp_events (event_key,title,section,xp_amount,coins_amount,rich_points_amount,cooldown_seconds,daily_limit,is_active,metadata)
values ('avatar_saved','Avatar identity synced','avatar',12,0,4,30,20,true,jsonb_build_object('source','avatar-studio','scope','universal-character'))
on conflict (event_key) do update set
title=excluded.title,
section=excluded.section,
xp_amount=excluded.xp_amount,
coins_amount=excluded.coins_amount,
rich_points_amount=excluded.rich_points_amount,
cooldown_seconds=excluded.cooldown_seconds,
daily_limit=excluded.daily_limit,
is_active=true,
metadata=excluded.metadata,
updated_at=now();