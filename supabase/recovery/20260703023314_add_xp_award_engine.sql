create or replace function public.rb_rank_for_level(p_level integer)
returns text
language sql
stable
as $$
  select case
    when coalesce(p_level,1) >= 50 then 'Rich Bizness Legend'
    when coalesce(p_level,1) >= 35 then 'Empire Boss'
    when coalesce(p_level,1) >= 25 then 'Universe Elite'
    when coalesce(p_level,1) >= 15 then 'Smoke Cloud Star'
    when coalesce(p_level,1) >= 8 then 'Creator Pro'
    when coalesce(p_level,1) >= 4 then 'Rising Builder'
    else 'Rookie Builder'
  end;
$$;

create or replace function public.rb_award_xp(
  p_event_key text,
  p_section text default 'global',
  p_source_table text default null,
  p_source_id uuid default null,
  p_amount integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_user uuid := auth.uid();
  v_event public.xp_events%rowtype;
  v_xp integer := 0;
  v_points integer := 0;
  v_total integer := 0;
  v_level integer := 1;
  v_current integer := 0;
  v_next integer := 1000;
  v_rank text := 'Rookie Builder';
begin
  if v_user is null then
    return jsonb_build_object('ok', false, 'reason', 'not_signed_in');
  end if;

  select * into v_event
  from public.xp_events
  where event_key = p_event_key and coalesce(is_active, true) = true
  limit 1;

  if not found then
    v_xp := greatest(coalesce(p_amount, 0), 0);
    v_points := v_xp;
  else
    v_xp := greatest(coalesce(p_amount, v_event.xp_amount, v_event.rich_points_amount, 0), 0);
    v_points := greatest(coalesce(v_event.rich_points_amount, v_xp, 0), 0);
  end if;

  if v_xp <= 0 then
    return jsonb_build_object('ok', false, 'reason', 'no_xp');
  end if;

  insert into public.user_xp_ledger(user_id, event_key, section, xp_amount, rich_points_amount, source_table, source_id, metadata)
  values (v_user, p_event_key, coalesce(p_section, 'global'), v_xp, v_points, p_source_table, p_source_id, jsonb_build_object('source', 'rb_award_xp'));

  insert into public.user_levels(user_id, level, xp_total, xp_current, xp_next, rich_points, rank_title)
  values (v_user, 1, 0, 0, 1000, 0, 'Rookie Builder')
  on conflict (user_id) do nothing;

  update public.user_levels
  set xp_total = coalesce(xp_total,0) + v_xp,
      rich_points = coalesce(rich_points,0) + v_points,
      updated_at = now()
  where user_id = v_user
  returning xp_total into v_total;

  v_level := greatest(1, floor(v_total / 1000)::integer + 1);
  v_current := mod(v_total, 1000);
  v_next := v_level * 1000;
  v_rank := public.rb_rank_for_level(v_level);

  update public.user_levels
  set level = v_level,
      xp_current = v_current,
      xp_next = v_next,
      rank_title = v_rank,
      updated_at = now()
  where user_id = v_user;

  update public.profiles
  set rich_points = coalesce(rich_points,0) + v_points,
      rich_level = v_level,
      rank_title = v_rank,
      online_status = 'online',
      last_seen_at = now(),
      updated_at = now()
  where id = v_user;

  update public.meta_avatars
  set xp = coalesce(xp,0) + v_xp,
      level = v_level,
      rank = v_rank,
      updated_at = now()
  where user_id = v_user;

  return jsonb_build_object('ok', true, 'xp', v_xp, 'points', v_points, 'total', v_total, 'level', v_level, 'rank', v_rank, 'current', v_current, 'next', v_next);
end;
$$;

grant execute on function public.rb_award_xp(text,text,text,uuid,integer) to authenticated;
grant execute on function public.rb_rank_for_level(integer) to authenticated;

insert into public.xp_events(event_key, title, section, xp_amount, rich_points_amount, cooldown_seconds, daily_limit, is_active, metadata)
values
  ('daily_tap_in', 'Daily Tap In', 'auth', 25, 25, 43200, 1, true, '{"kind":"daily"}'::jsonb),
  ('profile_view', 'Profile View', 'profile', 5, 5, 300, 20, true, '{"kind":"view"}'::jsonb),
  ('avatar_save', 'Avatar Save', 'avatar', 75, 75, 300, 10, true, '{"kind":"identity"}'::jsonb),
  ('section_visit', 'Section Visit', 'global', 8, 8, 120, 80, true, '{"kind":"navigation"}'::jsonb),
  ('feed_post', 'Feed Post', 'feed', 50, 50, 60, 40, true, '{"kind":"content"}'::jsonb),
  ('upload_drop', 'Upload Drop', 'upload', 80, 80, 60, 30, true, '{"kind":"upload"}'::jsonb),
  ('music_drop', 'Music Drop', 'music', 100, 100, 60, 25, true, '{"kind":"music"}'::jsonb),
  ('live_start', 'Live Start', 'live', 125, 125, 300, 10, true, '{"kind":"live"}'::jsonb),
  ('store_list', 'Store Listing', 'store', 100, 100, 120, 25, true, '{"kind":"store"}'::jsonb),
  ('game_play', 'Game Play', 'gaming', 35, 35, 60, 50, true, '{"kind":"gaming"}'::jsonb),
  ('sports_pick', 'Sports Pick', 'sports', 40, 40, 60, 50, true, '{"kind":"sports"}'::jsonb),
  ('meta_enter', 'Meta Enter', 'meta', 35, 35, 60, 50, true, '{"kind":"meta"}'::jsonb),
  ('message_send', 'Message Send', 'messages', 15, 15, 30, 100, true, '{"kind":"social"}'::jsonb),
  ('creator_open', 'Creator Open', 'creator', 25, 25, 300, 20, true, '{"kind":"creator"}'::jsonb)
on conflict (event_key) do update
set title = excluded.title,
    section = excluded.section,
    xp_amount = excluded.xp_amount,
    rich_points_amount = excluded.rich_points_amount,
    cooldown_seconds = excluded.cooldown_seconds,
    daily_limit = excluded.daily_limit,
    is_active = true,
    metadata = excluded.metadata,
    updated_at = now();