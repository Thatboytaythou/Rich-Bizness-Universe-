create or replace function public.rb_gaming_snapshot(p_game_id uuid default null::uuid, p_limit integer default 100, p_user_id uuid default null::uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public','extensions','auth','storage','pg_temp'
as $function$
declare
  v_user uuid := auth.uid();
  v_limit integer := greatest(1, least(coalesce(p_limit, 100), 200));
  v_result jsonb;
begin
  select jsonb_build_object(
    'profile',(
      select to_jsonb(p)
      from (
        select id, username, display_name, avatar_url, rich_level, rich_points, rank_title
        from public.profiles
        where id = v_user
      ) p
    ),
    'games',coalesce((
      select jsonb_agg(to_jsonb(g) order by coalesce((g.metadata->>'catalog_order')::int,999), g.title)
      from public.games g
      where g.is_active = true
        and (p_game_id is null or g.id = p_game_id)
    ), '[]'::jsonb),
    'tournaments',coalesce((
      select jsonb_agg(to_jsonb(t) order by t.is_featured desc, t.starts_at nulls last, t.created_at desc)
      from public.game_tournaments t
      where t.status not in ('deleted','cancelled')
        and (p_game_id is null or t.game_id = p_game_id)
      limit v_limit
    ), '[]'::jsonb),
    'missions',coalesce((
      select jsonb_agg(to_jsonb(m) order by m.created_at desc)
      from public.game_missions m
      where m.is_active = true
        and (p_game_id is null or m.game_id = p_game_id)
      limit v_limit
    ), '[]'::jsonb),
    'clips',coalesce((
      select jsonb_agg(to_jsonb(c) order by c.is_featured desc, c.created_at desc)
      from public.game_clips c
      where p_game_id is null or c.game_id = p_game_id
      limit v_limit
    ), '[]'::jsonb),
    'progress',case when v_user is null then '[]'::jsonb else coalesce((
      select jsonb_agg(to_jsonb(p) order by p.last_played_at desc nulls last)
      from public.game_player_progress p
      where p.user_id = v_user
        and (p_game_id is null or p.game_id = p_game_id)
      limit v_limit
    ), '[]'::jsonb) end,
    'rewards',case when v_user is null then '[]'::jsonb else coalesce((
      select jsonb_agg(to_jsonb(r) order by r.created_at desc)
      from public.game_rewards r
      where r.user_id = v_user
        and (p_game_id is null or r.game_id = p_game_id)
      limit least(v_limit, 80)
    ), '[]'::jsonb) end,
    'rooms',coalesce((
      select jsonb_agg(to_jsonb(r) order by r.updated_at desc)
      from public.game_rooms r
      where r.status in ('open','waiting','active')
        and (p_game_id is null or r.game_id = p_game_id)
      limit v_limit
    ), '[]'::jsonb),
    'metrics',jsonb_build_object(
      'catalog_total',(select count(*) from public.games where is_active = true and (p_game_id is null or id = p_game_id)),
      'playable_total',(select count(*) from public.games where is_active = true and is_playable = true and (p_game_id is null or id = p_game_id)),
      'active_players',(select coalesce(sum(active_players),0) from public.games where is_active = true and (p_game_id is null or id = p_game_id)),
      'open_rooms',(select count(*) from public.game_rooms where status in ('open','waiting','active') and (p_game_id is null or game_id = p_game_id)),
      'prize_pool_cents',(select coalesce(sum(prize_pool_cents),0) from public.game_tournaments where status in ('open','upcoming','active') and (p_game_id is null or game_id = p_game_id))
    )
  ) into v_result;
  return v_result;
end;
$function$;
revoke execute on function public.rb_gaming_snapshot(uuid,integer,uuid) from public;
revoke execute on function public.rb_gaming_snapshot(uuid,integer,uuid) from anon;
grant execute on function public.rb_gaming_snapshot(uuid,integer,uuid) to authenticated;
grant execute on function public.rb_gaming_snapshot(uuid,integer,uuid) to service_role;
notify pgrst, 'reload schema';