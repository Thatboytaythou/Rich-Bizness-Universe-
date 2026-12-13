create unique index if not exists games_slug_unique on public.games(slug);

alter table public.game_sessions add column if not exists session_key uuid default gen_random_uuid();
create unique index if not exists game_sessions_session_key_unique on public.game_sessions(session_key);
create index if not exists game_sessions_user_game_started_idx on public.game_sessions(user_id,game_id,started_at desc);
create index if not exists game_scores_game_score_idx on public.game_scores(game_id,score desc,created_at desc);
create index if not exists game_player_progress_user_played_idx on public.game_player_progress(user_id,last_played_at desc);

update public.games
set metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object(
  'cover_strategy','procedural-first',
  'catalog_order',x.ord,
  'catalog_total',28,
  'visual_identity',jsonb_build_object(
    'symbol',case game_type when 'strategy' then '♛' when 'fighting' then '⚔' when 'sports' then '🏆' when 'rpg' then '◆' when 'party' then '♣' else '◈' end,
    'tone_a',case (x.ord%5) when 0 then '#31ff63' when 1 then '#f7c948' when 2 then '#57d7ff' when 3 then '#ff5d8f' else '#b879ff' end,
    'tone_b',case (x.ord%4) when 0 then '#061008' when 1 then '#161006' when 2 then '#07101a' else '#120718' end
  )
)
from (select id,row_number() over(order by created_at,id) ord from public.games where is_active=true) x
where public.games.id=x.id;

create or replace function public.rb_gaming_snapshot()
returns jsonb
language plpgsql
stable
security definer
set search_path=public
as $$
declare v_user uuid:=auth.uid(); v_result jsonb;
begin
  select jsonb_build_object(
    'profile',(select to_jsonb(p) from (select id,username,display_name,avatar_url,rich_level,rich_points,rank_title from public.profiles where id=v_user) p),
    'games',coalesce((select jsonb_agg(to_jsonb(g) order by coalesce((g.metadata->>'catalog_order')::int,999),g.title) from public.games g where g.is_active=true),'[]'::jsonb),
    'tournaments',coalesce((select jsonb_agg(to_jsonb(t) order by t.is_featured desc,t.starts_at nulls last,t.created_at desc) from public.game_tournaments t where t.status not in ('deleted','cancelled')),'[]'::jsonb),
    'missions',coalesce((select jsonb_agg(to_jsonb(m) order by m.created_at desc) from public.game_missions m where m.is_active=true),'[]'::jsonb),
    'clips',coalesce((select jsonb_agg(to_jsonb(c) order by c.is_featured desc,c.created_at desc) from public.game_clips c limit 100),'[]'::jsonb),
    'progress',case when v_user is null then '[]'::jsonb else coalesce((select jsonb_agg(to_jsonb(p) order by p.last_played_at desc nulls last) from public.game_player_progress p where p.user_id=v_user),'[]'::jsonb) end,
    'rewards',case when v_user is null then '[]'::jsonb else coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc) from public.game_rewards r where r.user_id=v_user limit 80),'[]'::jsonb) end,
    'rooms',coalesce((select jsonb_agg(to_jsonb(r) order by r.updated_at desc) from public.game_rooms r where r.status in ('open','waiting','active') limit 100),'[]'::jsonb),
    'metrics',jsonb_build_object(
      'catalog_total',(select count(*) from public.games where is_active=true),
      'playable_total',(select count(*) from public.games where is_active=true and is_playable=true),
      'active_players',(select coalesce(sum(active_players),0) from public.games where is_active=true),
      'open_rooms',(select count(*) from public.game_rooms where status in ('open','waiting','active')),
      'prize_pool_cents',(select coalesce(sum(prize_pool_cents),0) from public.game_tournaments where status in ('open','upcoming','active'))
    )
  ) into v_result;
  return v_result;
end;$$;

create or replace function public.rb_game_action(p_action text,p_game_slug text,p_payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  v_user uuid:=auth.uid(); v_game public.games%rowtype; v_profile public.profiles%rowtype;
  v_session uuid; v_score int:=greatest(coalesce((p_payload->>'score')::int,0),0);
  v_duration int:=greatest(coalesce((p_payload->>'duration_seconds')::int,0),0);
  v_result text:=left(coalesce(p_payload->>'result','completed'),80);
  v_xp int:=greatest(0,least(coalesce((p_payload->>'xp')::int,0),5000));
  v_progress public.game_player_progress%rowtype;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select * into v_game from public.games where slug=p_game_slug and is_active=true and is_playable=true;
  if not found then raise exception 'Game unavailable'; end if;
  select * into v_profile from public.profiles where id=v_user;

  if p_action='start_session' then
    insert into public.game_sessions(game_id,game_slug,user_id,username,display_name,started_at,platform_type,device_info,metadata)
    values(v_game.id,v_game.slug,v_user,v_profile.username,v_profile.display_name,now(),coalesce(p_payload->>'platform_type','web'),coalesce(p_payload->'device_info','{}'::jsonb),coalesce(p_payload->'metadata','{}'::jsonb))
    returning session_key into v_session;
    update public.games set total_plays=coalesce(total_plays,0)+1,active_players=coalesce(active_players,0)+1,updated_at=now() where id=v_game.id;
    return jsonb_build_object('ok',true,'session_key',v_session,'game_id',v_game.id);
  elsif p_action='finish_session' then
    v_session:=nullif(p_payload->>'session_key','')::uuid;
    update public.game_sessions set ended_at=now(),duration_seconds=v_duration,result=v_result,score=v_score,metadata=coalesce(metadata,'{}'::jsonb)||coalesce(p_payload->'metadata','{}'::jsonb)
    where session_key=v_session and user_id=v_user and game_id=v_game.id and ended_at is null;
    insert into public.game_scores(game_id,game_slug,user_id,username,display_name,score,mode,platform_type,is_verified,anti_cheat_status,metadata)
    values(v_game.id,v_game.slug,v_user,v_profile.username,v_profile.display_name,v_score,coalesce(p_payload->>'mode','standard'),coalesce(p_payload->>'platform_type','web'),true,'server_recorded',coalesce(p_payload->'metadata','{}'::jsonb));
    select * into v_progress from public.game_player_progress where game_id=v_game.id and user_id=v_user for update;
    if found then
      update public.game_player_progress set xp=coalesce(xp,0)+v_xp,current_level=greatest(1,((coalesce(xp,0)+v_xp)/500)+1),best_score=greatest(coalesce(best_score,0),v_score),total_play_seconds=coalesce(total_play_seconds,0)+v_duration,last_played_at=now(),updated_at=now(),progress=coalesce(progress,'{}'::jsonb)||jsonb_build_object('last_result',v_result,'games',coalesce((progress->>'games')::int,0)+1) where id=v_progress.id;
    else
      insert into public.game_player_progress(game_id,user_id,current_level,xp,best_score,progress,total_play_seconds,last_played_at)
      values(v_game.id,v_user,greatest(1,(v_xp/500)+1),v_xp,v_score,jsonb_build_object('last_result',v_result,'games',1),v_duration,now());
    end if;
    update public.games set active_players=greatest(coalesce(active_players,0)-1,0),high_score=greatest(coalesce(high_score,0),v_score),updated_at=now() where id=v_game.id;
    return jsonb_build_object('ok',true,'score',v_score,'xp',v_xp);
  else
    raise exception 'Unsupported game action';
  end if;
end;$$;

grant execute on function public.rb_gaming_snapshot() to anon,authenticated;
grant execute on function public.rb_game_action(text,text,jsonb) to authenticated;