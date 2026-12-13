create table if not exists public.radio_comments (
  id uuid primary key default gen_random_uuid(),
  station_id uuid not null references public.radio_stations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  username text,
  display_name text,
  comment text not null check (char_length(btrim(comment)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create unique index if not exists radio_likes_station_user_uidx on public.radio_likes(station_id,user_id);
create index if not exists radio_stations_public_featured_idx on public.radio_stations(is_public,is_featured desc,created_at desc);
create index if not exists radio_sessions_station_open_idx on public.radio_sessions(station_id,joined_at desc) where left_at is null;
create index if not exists radio_comments_station_created_idx on public.radio_comments(station_id,created_at desc);

alter table public.radio_comments enable row level security;
drop policy if exists radio_comments_public_read on public.radio_comments;
create policy radio_comments_public_read on public.radio_comments for select using (exists(select 1 from public.radio_stations s where s.id=station_id and s.is_public=true));
drop policy if exists radio_comments_owner_insert on public.radio_comments;
create policy radio_comments_owner_insert on public.radio_comments for insert to authenticated with check (user_id=auth.uid());

create or replace function public.rb_radio_snapshot(p_station_id uuid default null,p_limit int default 100)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_user uuid:=auth.uid(); v_station uuid; begin
  select coalesce(p_station_id,(select id from public.radio_stations where is_public=true order by is_featured desc,created_at desc limit 1)) into v_station;
  return jsonb_build_object(
    'stations',coalesce((select jsonb_agg(to_jsonb(s) order by s.is_featured desc,s.created_at desc) from (select * from public.radio_stations where is_public=true order by is_featured desc,created_at desc limit greatest(1,least(p_limit,150))) s),'[]'::jsonb),
    'active_id',v_station,
    'liked',case when v_user is null or v_station is null then false else exists(select 1 from public.radio_likes where station_id=v_station and user_id=v_user) end,
    'comments',coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at asc) from (select id,station_id,user_id,username,display_name,comment,created_at from public.radio_comments where station_id=v_station order by created_at desc limit 100) c),'[]'::jsonb),
    'metrics',jsonb_build_object(
      'stations',(select count(*) from public.radio_stations where is_public=true),
      'live_now',(select count(*) from public.radio_stations where is_public=true and is_live=true),
      'listeners',(select coalesce(sum(listener_count),0) from public.radio_stations where is_public=true),
      'likes',(select coalesce(sum(like_count),0) from public.radio_stations where is_public=true)
    )
  );
end $$;

create or replace function public.rb_radio_action(p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare
  v_user uuid:=auth.uid(); v_station uuid; v_session uuid; v_comment text; v_anon text; v_seconds int; v_profile public.profiles%rowtype; v_exists boolean;
begin
  v_station:=nullif(p_payload->>'station_id','')::uuid;
  if v_station is null or not exists(select 1 from public.radio_stations where id=v_station and is_public=true) then raise exception 'Station unavailable'; end if;

  if p_action='toggle_like' then
    if v_user is null then raise exception 'Tap In required'; end if;
    select exists(select 1 from public.radio_likes where station_id=v_station and user_id=v_user) into v_exists;
    if v_exists then delete from public.radio_likes where station_id=v_station and user_id=v_user; else insert into public.radio_likes(station_id,user_id) values(v_station,v_user); end if;
    update public.radio_stations s set like_count=(select count(*) from public.radio_likes l where l.station_id=s.id),updated_at=now() where s.id=v_station;
    return jsonb_build_object('ok',true,'liked',not v_exists);
  elsif p_action='comment' then
    if v_user is null then raise exception 'Tap In required'; end if;
    v_comment:=btrim(coalesce(p_payload->>'comment',''));
    if char_length(v_comment)<1 or char_length(v_comment)>2000 then raise exception 'Comment must be 1 to 2000 characters'; end if;
    select * into v_profile from public.profiles where id=v_user;
    insert into public.radio_comments(station_id,user_id,username,display_name,comment) values(v_station,v_user,v_profile.username,v_profile.display_name,v_comment) returning id into v_session;
    return jsonb_build_object('ok',true,'comment_id',v_session);
  elsif p_action='start_session' then
    v_anon:=left(nullif(btrim(p_payload->>'anonymous_id'),''),120);
    if v_user is null and v_anon is null then raise exception 'Anonymous identity required'; end if;
    insert into public.radio_sessions(station_id,user_id,anonymous_id,joined_at,device_info,metadata)
    values(v_station,v_user,case when v_user is null then v_anon else null end,now(),coalesce(p_payload->'device_info','{}'::jsonb),jsonb_build_object('source','radio-universe')) returning id into v_session;
    update public.radio_stations set listener_count=(select count(*) from public.radio_sessions where station_id=v_station and left_at is null),play_count=coalesce(play_count,0)+1,updated_at=now() where id=v_station;
    update public.radio_stations set peak_listeners=greatest(coalesce(peak_listeners,0),coalesce(listener_count,0)) where id=v_station;
    return jsonb_build_object('ok',true,'session_id',v_session);
  elsif p_action='end_session' then
    v_session:=nullif(p_payload->>'session_id','')::uuid; v_seconds:=greatest(0,least(coalesce((p_payload->>'listen_seconds')::int,0),86400)); v_anon:=left(nullif(btrim(p_payload->>'anonymous_id'),''),120);
    update public.radio_sessions set left_at=coalesce(left_at,now()),listen_seconds=greatest(coalesce(listen_seconds,0),v_seconds)
    where id=v_session and station_id=v_station and left_at is null and ((v_user is not null and user_id=v_user) or (v_user is null and user_id is null and anonymous_id=v_anon));
    update public.radio_stations set listener_count=(select count(*) from public.radio_sessions where station_id=v_station and left_at is null),updated_at=now() where id=v_station;
    return jsonb_build_object('ok',true);
  end if;
  raise exception 'Unsupported Radio action';
end $$;

grant execute on function public.rb_radio_snapshot(uuid,int) to anon,authenticated;
grant execute on function public.rb_radio_action(text,jsonb) to anon,authenticated;