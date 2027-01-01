\set ON_ERROR_STOP on
-- Only run in disposable DB, never on hosted DB.
DO $$BEGIN
 IF current_database() <> 'rb_invite_fixture' THEN RAISE EXCEPTION 'Expected disposable invite fixture'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role BYPASSRLS; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role' AND rolbypassrls) THEN RAISE EXCEPTION 'Expected fixture service role'; END IF;
END$$;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
GRANT USAGE ON SCHEMA auth TO anon,authenticated,service_role;
CREATE TABLE profiles(id uuid PRIMARY KEY,username text,display_name text,avatar_url text,rich_level int,rich_points int,rank_title text);
CREATE TABLE games(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),slug text UNIQUE,is_active boolean DEFAULT true,is_playable boolean DEFAULT true,is_featured boolean DEFAULT false,active_players int DEFAULT 0,title text,metadata jsonb);
CREATE TABLE game_rooms(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),room_code text UNIQUE,game_id uuid REFERENCES games,game_key text,host_user_id uuid,status text,max_players int DEFAULT 8,room_type text,board_state jsonb,game_state jsonb,metadata jsonb,created_at timestamptz DEFAULT now(),last_activity_at timestamptz,updated_at timestamptz,ended_at timestamptz);
CREATE TABLE game_room_members(room_id uuid REFERENCES game_rooms,user_id uuid,username text,display_name text,role text,status text,metadata jsonb,updated_at timestamptz,PRIMARY KEY(room_id,user_id));
CREATE TABLE game_moves(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),room_id uuid REFERENCES game_rooms,game_key text,user_id uuid,move_number integer,move_data jsonb,turn text,metadata jsonb);
ALTER TABLE game_rooms ENABLE ROW LEVEL SECURITY; ALTER TABLE game_room_members ENABLE ROW LEVEL SECURITY; ALTER TABLE game_moves ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON game_rooms,game_room_members,game_moves TO anon,authenticated,service_role;
GRANT INSERT,UPDATE,DELETE ON game_rooms,game_room_members,game_moves TO authenticated,service_role;
CREATE POLICY room_read ON game_rooms FOR SELECT USING(game_id IS NOT NULL AND status IN ('open','waiting','active','completed','closed'));
CREATE POLICY room_write ON game_rooms FOR INSERT TO authenticated WITH CHECK(host_user_id=auth.uid());
CREATE POLICY room_update ON game_rooms FOR UPDATE TO authenticated USING(host_user_id=auth.uid()) WITH CHECK(host_user_id=auth.uid());
CREATE POLICY member_read ON game_room_members FOR SELECT USING(EXISTS(SELECT 1 FROM game_rooms r WHERE r.id=game_room_members.room_id AND r.game_id IS NOT NULL));
CREATE POLICY member_insert ON game_room_members FOR INSERT TO authenticated WITH CHECK(user_id=auth.uid());
CREATE POLICY member_update ON game_room_members FOR UPDATE TO authenticated USING(user_id=auth.uid()) WITH CHECK(user_id=auth.uid());
CREATE POLICY moves_read ON game_moves FOR SELECT USING(true);
CREATE POLICY moves_insert ON game_moves FOR INSERT TO authenticated WITH CHECK(user_id=auth.uid() AND EXISTS(SELECT 1 FROM game_room_members m WHERE m.room_id=game_moves.room_id AND m.user_id=auth.uid() AND coalesce(m.status,'active')='active'));
CREATE SCHEMA rb_release_private;
CREATE TABLE rb_release_private.game_clips(id uuid,game_id uuid,is_featured boolean,created_at timestamptz);
CREATE TABLE game_categories(sort_order int,title text,is_active boolean);
CREATE TABLE game_tournaments(game_id uuid,is_featured boolean,starts_at timestamptz,created_at timestamptz,status text,prize_pool_cents int);
CREATE TABLE game_missions(game_id uuid,is_active boolean,created_at timestamptz);
CREATE TABLE game_player_progress(game_id uuid,user_id uuid,last_played_at timestamptz);
CREATE TABLE game_rewards(game_id uuid,user_id uuid,created_at timestamptz);
-- For the exact media RPC, other lanes are empty stub relations (schema shape only).
CREATE TABLE live_streams(id uuid,creator_id uuid,slug text,title text,description text,category text,status text,status_label text,access_type text,price_cents int,currency text,livekit_room_name text,thumbnail_url text,cover_url text,recording_url text,viewer_count int,peak_viewers int,total_chat_messages int,total_reactions int,total_revenue_cents int,is_chat_enabled boolean,is_cohost_enabled boolean,is_vip_enabled boolean,is_featured boolean,started_at timestamptz,ended_at timestamptz,stream_protocol text,latency_mode text,recording_enabled boolean,transcription_enabled boolean,layout_config jsonb,quality_config jsonb,created_at timestamptz);
CREATE TABLE live_recordings(id uuid,stream_id uuid,creator_id uuid,title text,description text,recording_url text,thumbnail_url text,cover_url text,duration_seconds int,status text,visibility text,view_count int,created_at timestamptz);
CREATE TABLE rb_release_private.music_tracks(id uuid,artist_user_id uuid,user_id uuid,username text,display_name text,title text,description text,audio_url text,file_url text,cover_url text,genre text,mood text,duration_seconds int,color_theme text,visualizer_style text,play_count int,like_count int,comment_count int,is_explicit boolean,is_featured boolean,created_at timestamptz,is_published boolean,visibility text);
CREATE TABLE rb_release_private.podcast_episodes(id uuid,show_id uuid,creator_id uuid,user_id uuid,display_name text,title text,description text,audio_url text,file_url text,cover_url text,episode_number int,season_number int,duration_seconds int,play_count int,like_count int,comment_count int,is_explicit boolean,is_featured boolean,created_at timestamptz,is_published boolean,visibility text);
CREATE TABLE podcast_shows(id uuid,title text,category text,subscriber_count int);
CREATE TABLE rb_release_private.radio_stations(id uuid,user_id uuid,display_name text,station_name text,station_tag text,description text,stream_url text,cover_url text,genre text,mood text,is_live boolean,is_featured boolean,listener_count int,peak_listeners int,like_count int,play_count int,color_theme text,visualizer_style text,created_at timestamptz,is_public boolean);
CREATE TABLE playlists(id uuid,user_id uuid,display_name text,title text,description text,cover_url text,visibility text,color_theme text,track_count int,like_count int,play_count int,is_featured boolean,created_at timestamptz);
CREATE TABLE watch_progress(user_id uuid,last_watched_at timestamptz);
CREATE TABLE watch_likes(user_id uuid);
CREATE TABLE watchlist_items(user_id uuid,created_at timestamptz);
-- Exact production functions (only definitions, no user records).
CREATE OR REPLACE FUNCTION public.rb_media_universe_snapshot()
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'auth', 'storage', 'pg_temp'
AS $function$
with me as (select auth.uid() uid),
profile as (select to_jsonb(p.*) j from profiles p,me where p.id=me.uid),
live_rows as (
 select coalesce(jsonb_agg(to_jsonb(x) order by x.is_featured desc,x.started_at desc nulls last,x.created_at desc),'[]'::jsonb) j
 from (select id,creator_id,slug,title,description,category,status,status_label,access_type,price_cents,currency,livekit_room_name,thumbnail_url,cover_url,recording_url,viewer_count,peak_viewers,total_chat_messages,total_reactions,total_revenue_cents,is_chat_enabled,is_cohost_enabled,is_vip_enabled,is_featured,started_at,ended_at,stream_protocol,latency_mode,recording_enabled,transcription_enabled,layout_config,quality_config,created_at from live_streams where lower(coalesce(status,'active')) not in ('deleted','hidden') limit 40) x
),
recordings as (
 select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) j
 from (select id,stream_id,creator_id,title,description,recording_url,thumbnail_url,cover_url,duration_seconds,status,visibility,view_count,created_at from live_recordings where coalesce(visibility,'public')='public' limit 30) x
),
tracks as (
 select coalesce(jsonb_agg(to_jsonb(x) order by x.is_featured desc,x.created_at desc),'[]'::jsonb) j
 from (select id,coalesce(artist_user_id,user_id) creator_id,username,display_name,title,description,coalesce(audio_url,file_url) audio_url,cover_url,genre,mood,duration_seconds,color_theme,visualizer_style,play_count,like_count,comment_count,is_explicit,is_featured,created_at from rb_release_private.music_tracks where coalesce(is_published,true)=true and coalesce(visibility,'public')='public' limit 60) x
),
podcasts as (
 select coalesce(jsonb_agg(to_jsonb(x) order by x.is_featured desc,x.created_at desc),'[]'::jsonb) j
 from (select e.id,e.show_id,coalesce(e.creator_id,e.user_id) creator_id,e.display_name,e.title,e.description,coalesce(e.audio_url,e.file_url) audio_url,e.cover_url,e.episode_number,e.season_number,e.duration_seconds,e.play_count,e.like_count,e.comment_count,e.is_explicit,e.is_featured,e.created_at,s.title show_title,s.category,s.subscriber_count from rb_release_private.podcast_episodes e left join podcast_shows s on s.id=e.show_id where coalesce(e.is_published,true)=true and coalesce(e.visibility,'public')='public' limit 60) x
),
radio as (
 select coalesce(jsonb_agg(to_jsonb(x) order by x.is_featured desc,x.listener_count desc,x.created_at desc),'[]'::jsonb) j
 from (select id,user_id creator_id,display_name,station_name,station_tag,description,stream_url,cover_url,genre,mood,is_live,is_featured,listener_count,peak_listeners,like_count,play_count,color_theme,visualizer_style,created_at from rb_release_private.radio_stations where coalesce(is_public,true)=true limit 40) x
),
playlists_row as (
 select coalesce(jsonb_agg(to_jsonb(x) order by x.is_featured desc,x.created_at desc),'[]'::jsonb) j
 from (select id,user_id,display_name,title,description,cover_url,visibility,color_theme,track_count,like_count,play_count,is_featured,created_at from playlists where coalesce(visibility,'public')='public' limit 30) x
),
watch_state as (
 select jsonb_build_object(
 'progress',coalesce((select jsonb_agg(to_jsonb(w) order by w.last_watched_at desc) from watch_progress w,me where w.user_id=me.uid),'[]'::jsonb),
 'likes',coalesce((select jsonb_agg(to_jsonb(w)) from watch_likes w,me where w.user_id=me.uid),'[]'::jsonb),
 'watchlist',coalesce((select jsonb_agg(to_jsonb(w) order by w.created_at desc) from watchlist_items w,me where w.user_id=me.uid),'[]'::jsonb)
 ) j
),
gaming as (
 select jsonb_build_object(
 'games',coalesce((select jsonb_agg(to_jsonb(g) order by g.is_featured desc,g.active_players desc,g.title) from games g where g.is_active=true),'[]'::jsonb),
 'categories',coalesce((select jsonb_agg(to_jsonb(c) order by c.sort_order,c.title) from game_categories c where c.is_active=true),'[]'::jsonb),
 'clips',coalesce((select jsonb_agg(to_jsonb(c) order by c.is_featured desc,c.created_at desc) from rb_release_private.game_clips c limit 40),'[]'::jsonb),
 'tournaments',coalesce((select jsonb_agg(to_jsonb(t) order by t.is_featured desc,t.starts_at asc nulls last) from game_tournaments t where lower(coalesce(t.status,'active')) not in ('deleted','cancelled') limit 30),'[]'::jsonb),
 'missions',coalesce((select jsonb_agg(to_jsonb(m) order by m.created_at desc) from game_missions m where m.is_active=true limit 30),'[]'::jsonb),
 'progress',coalesce((select jsonb_agg(to_jsonb(p) order by p.last_played_at desc) from game_player_progress p,me where p.user_id=me.uid),'[]'::jsonb),
 'rewards',coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc) from game_rewards r,me where r.user_id=me.uid limit 30),'[]'::jsonb),
 'rooms',coalesce((select jsonb_agg(to_jsonb(r) order by r.updated_at desc) from game_rooms r where lower(coalesce(r.status,'open')) in ('open','waiting','active') limit 30),'[]'::jsonb)
 ) j
)
select jsonb_build_object(
 'profile',coalesce((select j from profile),'{}'::jsonb),
 'live',coalesce((select j from live_rows),'[]'::jsonb),
 'recordings',coalesce((select j from recordings),'[]'::jsonb),
 'tracks',coalesce((select j from tracks),'[]'::jsonb),
 'podcasts',coalesce((select j from podcasts),'[]'::jsonb),
 'radio',coalesce((select j from radio),'[]'::jsonb),
 'playlists',coalesce((select j from playlists_row),'[]'::jsonb),
 'watch_state',coalesce((select j from watch_state),'{}'::jsonb),
 'gaming',coalesce((select j from gaming),'{}'::jsonb),
 'generated_at',now()
);
$function$
;

CREATE OR REPLACE FUNCTION public.rb_gaming_snapshot()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'auth', 'storage', 'pg_temp'
AS $function$
declare v_user uuid:=auth.uid(); v_result jsonb;
begin
  select jsonb_build_object(
    'profile',(select to_jsonb(p) from (select id,username,display_name,avatar_url,rich_level,rich_points,rank_title from public.profiles where id=v_user) p),
    'games',coalesce((select jsonb_agg(to_jsonb(g) order by coalesce((g.metadata->>'catalog_order')::int,999),g.title) from public.games g where g.is_active=true),'[]'::jsonb),
    'tournaments',coalesce((select jsonb_agg(to_jsonb(t) order by t.is_featured desc,t.starts_at nulls last,t.created_at desc) from public.game_tournaments t where t.status not in ('deleted','cancelled')),'[]'::jsonb),
    'missions',coalesce((select jsonb_agg(to_jsonb(m) order by m.created_at desc) from public.game_missions m where m.is_active=true),'[]'::jsonb),
    'clips',coalesce((select jsonb_agg(to_jsonb(c) order by c.is_featured desc,c.created_at desc) from rb_release_private.game_clips c limit 100),'[]'::jsonb),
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
end;$function$
;

CREATE OR REPLACE FUNCTION public.rb_game_room_action(p_action text, p_game_slug text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'auth', 'storage', 'pg_temp'
AS $function$
declare u uuid:=auth.uid(); g public.games%rowtype; p public.profiles%rowtype; r public.game_rooms%rowtype; code text; count_members int; room_state jsonb; scores jsonb; points integer;
begin
 if u is null then raise exception 'Authentication required'; end if;
 select * into g from public.games where slug=p_game_slug and is_active=true and is_playable=true; if not found then raise exception 'Game unavailable'; end if;
 select * into p from public.profiles where id=u;
 if p_action='create' then
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('rb-room-create:'||u::text||':'||g.id::text,0));
   select * into r from public.game_rooms where host_user_id=u and (game_id=g.id or (g.slug='money-road-runner' and game_id is null and game_key=g.slug)) and status in ('open','waiting','active') order by created_at desc limit 1 for update;
   if found then
     insert into public.game_room_members(room_id,user_id,username,display_name,role,status,metadata) values(r.id,u,p.username,p.display_name,'host','active',jsonb_build_object('contract','rb-game-room-v2')) on conflict(room_id,user_id) do update set status='active',role='host',updated_at=now();
     return jsonb_build_object('ok',true,'room',to_jsonb(r),'reused',true); end if;
   code:=upper(coalesce(nullif(p_payload->>'room_code',''),'RB'||substr(replace(gen_random_uuid()::text,'-',''),1,6)));
   insert into public.game_rooms(room_code,game_id,game_key,host_user_id,status,max_players,room_type,board_state,game_state,metadata)
   values(code,g.id,g.slug,u,'waiting',greatest(2,least(coalesce((p_payload->>'max_players')::int,8),64)),coalesce(p_payload->>'room_type','realtime'),p_payload->'board_state',case when g.slug='money-road-runner' then jsonb_build_object('scores',jsonb_build_object(u::text,0)) when g.slug='market-flip' then (case when jsonb_typeof(p_payload->'game_state')='object' then (p_payload->'game_state')-'scores' else '{}'::jsonb end) || jsonb_build_object('scores',jsonb_build_object(u::text,0)) else coalesce(p_payload->'game_state','{}'::jsonb) end,coalesce(p_payload->'metadata','{}'::jsonb)) returning * into r;
   insert into public.game_room_members(room_id,user_id,username,display_name,role,status,metadata) values(r.id,u,p.username,p.display_name,'host','active',jsonb_build_object('contract','rb-game-room-v2')) on conflict(room_id,user_id) do update set status='active',role='host',updated_at=now();
   return jsonb_build_object('ok',true,'room',to_jsonb(r),'reused',false);
 elsif p_action='join' then
   select * into r from public.game_rooms where room_code=upper(p_payload->>'room_code') and (game_id=g.id or (g.slug='money-road-runner' and game_id is null and game_key=g.slug)) and status in ('open','waiting','active') for update; if not found then raise exception 'Room unavailable'; end if;
   select count(*) into count_members from public.game_room_members where room_id=r.id and user_id<>u and status in ('active','ready'); if g.slug='money-road-runner' and r.host_user_id is not null and r.host_user_id<>u
      and not exists(select 1 from public.game_room_members where room_id=r.id and user_id=r.host_user_id and status in ('active','ready')) then
     count_members:=count_members+1;
   end if;
   if count_members>=r.max_players then raise exception 'Room full'; end if;
   insert into public.game_room_members(room_id,user_id,username,display_name,role,status,metadata) values(r.id,u,p.username,p.display_name,case when r.host_user_id=u then 'host' when p_payload->>'role'='spectator' then 'spectator' else 'player' end,'active',coalesce(p_payload->'metadata','{}'::jsonb)) on conflict(room_id,user_id) do update set status='active',updated_at=now();
   update public.game_rooms set status=case when status='waiting' then 'active' else status end,last_activity_at=now(),updated_at=now() where id=r.id returning * into r;
   return jsonb_build_object('ok',true,'room',to_jsonb(r));
 elsif g.slug in ('money-road-runner','market-flip') and p_action in ('snapshot','score') then
   -- Serialize writers on the existing room row. A waiting writer sees the committed score map.
   select * into r from public.game_rooms
    where id=(p_payload->>'room_id')::uuid and game_key=g.slug and (game_id=g.id or (g.slug='money-road-runner' and game_id is null))
      and status in ('open','waiting','active') for update;
   if not found then raise exception 'Room unavailable'; end if;
   perform 1 from public.game_room_members
    where room_id=r.id and user_id=u and status in ('active','ready')
      and (p_action='snapshot' or role in ('host','player')) for share;
   if not found then raise exception 'Active room membership required'; end if;
   if p_action='snapshot' then return jsonb_build_object('ok',true,'room',to_jsonb(r)); end if;

   if (p_payload - array['room_id','score']) <> '{}'::jsonb
      or jsonb_typeof(p_payload->'score') is distinct from 'number'
      or (p_payload->>'score') !~ '^[0-9]{1,10}$' then raise exception 'Invalid race score'; end if;
   if (p_payload->>'score')::bigint>2147483647 then raise exception 'Invalid race score'; end if;
   points:=(p_payload->>'score')::integer;
   room_state:=coalesce(nullif(r.game_state,'null'::jsonb),'{}'::jsonb);
   scores:=coalesce(nullif(room_state->'scores','null'::jsonb),'{}'::jsonb);
   if jsonb_typeof(room_state)<>'object' or jsonb_typeof(scores)<>'object' then
     raise exception 'Invalid existing race state';
   end if;
   if scores->u::text is distinct from to_jsonb(points) then
     update public.game_rooms
       set game_state=jsonb_set(room_state,'{scores}',scores || jsonb_build_object(u::text,points)),
           last_activity_at=now(),updated_at=now()
       where id=r.id returning * into r;
   end if;
   return jsonb_build_object('ok',true,'room',to_jsonb(r));
 elsif p_action='leave' then
   select * into r from public.game_rooms where id=(p_payload->>'room_id')::uuid and (game_id=g.id or (g.slug='money-road-runner' and game_id is null and game_key=g.slug)) for update;
   if not found then raise exception 'Room unavailable'; end if;
   if r.host_user_id is distinct from u and not exists(select 1 from public.game_room_members m where m.room_id=r.id and m.user_id=u) then raise exception 'Room membership required'; end if;
   update public.game_room_members set status='left',updated_at=now() where room_id=(p_payload->>'room_id')::uuid and user_id=u;
   update public.game_rooms set status=case when host_user_id=u then 'closed' else status end,ended_at=case when host_user_id=u then now() else ended_at end,last_activity_at=now(),updated_at=now() where id=(p_payload->>'room_id')::uuid returning * into r;
   return jsonb_build_object('ok',true,'room',to_jsonb(r));
 else raise exception 'Unsupported room action'; end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.rb_gaming_snapshot(p_game_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 100, p_user_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'auth', 'storage', 'pg_temp'
AS $function$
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
      from rb_release_private.game_clips c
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
$function$
;

REVOKE ALL ON FUNCTION rb_game_room_action(text,text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION rb_game_room_action(text,text,jsonb) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.rb_normalize_game_room_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'auth', 'storage', 'pg_temp'
AS $function$
declare g public.games%rowtype;
begin
  if new.host_user_id is null then new.host_user_id:=auth.uid(); end if;
  if auth.uid() is not null and new.host_user_id<>auth.uid() then raise exception 'Room owner mismatch'; end if;
  select * into g from public.games where (id=new.game_id or slug=new.game_key) and is_active=true and is_playable=true order by case when id=new.game_id then 0 else 1 end limit 1;
  if not found then raise exception 'Unknown or unavailable game'; end if;
  new.game_id:=g.id; new.game_key:=g.slug;
  new.room_code:=upper(regexp_replace(coalesce(new.room_code,''),'[^A-Z0-9]','','g'));
  if length(new.room_code)<6 then raise exception 'Invalid room code'; end if;
  new.status:=case lower(coalesce(new.status,'waiting')) when 'open' then 'open' when 'waiting' then 'waiting' when 'active' then 'active' when 'completed' then 'completed' when 'closed' then 'closed' when 'cancelled' then 'cancelled' else 'waiting' end;
  new.max_players:=greatest(2,least(coalesce(new.max_players,8),64));
  new.room_type:=left(coalesce(nullif(new.room_type,''),'realtime'),40);
  new.game_state:=coalesce(new.game_state,'{}'::jsonb); new.metadata:=coalesce(new.metadata,'{}'::jsonb)||jsonb_build_object('contract','rb-game-room-v2','game_slug',g.slug);
  new.updated_at:=now(); new.last_activity_at:=now();
  if new.status in ('completed','closed','cancelled') then new.ended_at:=coalesce(new.ended_at,now()); end if;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.rb_normalize_game_room_member_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'auth', 'storage', 'pg_temp'
AS $function$
declare p public.profiles%rowtype; r public.game_rooms%rowtype;
begin
  if new.user_id is null then new.user_id:=auth.uid(); end if;
  if auth.uid() is not null and new.user_id<>auth.uid() then raise exception 'Room member owner mismatch'; end if;
  select * into r from public.game_rooms where id=new.room_id;
  if not found or r.status not in ('open','waiting','active') then raise exception 'Room unavailable'; end if;
  select * into p from public.profiles where id=new.user_id;
  new.username:=coalesce(nullif(new.username,''),p.username); new.display_name:=coalesce(nullif(new.display_name,''),p.display_name,p.username);
  new.role:=left(coalesce(nullif(new.role,''),'player'),40);
  new.status:=case lower(coalesce(new.status,'active')) when 'active' then 'active' when 'joined' then 'active' when 'ready' then 'ready' when 'left' then 'left' when 'removed' then 'removed' else 'active' end;
  new.metadata:=coalesce(new.metadata,'{}'::jsonb)||jsonb_build_object('contract','rb-game-room-v2'); new.updated_at:=now();
  update public.game_rooms set last_activity_at=now(),updated_at=now() where id=new.room_id;
  return new;
end $function$
;

CREATE TRIGGER trg_rb_normalize_game_room_write BEFORE INSERT OR UPDATE ON public.game_rooms FOR EACH ROW EXECUTE FUNCTION public.rb_normalize_game_room_write();
CREATE TRIGGER trg_rb_normalize_game_room_member_write BEFORE INSERT OR UPDATE ON public.game_room_members FOR EACH ROW EXECUTE FUNCTION public.rb_normalize_game_room_member_write();
-- Prove exact old trigger defects before running separate guarded repair.
BEGIN;
INSERT INTO games(slug,title) VALUES('vault-unlock','Vault');
INSERT INTO profiles(id,username) VALUES('11111111-1111-4111-8111-111111111111','host'),('22222222-2222-4222-8222-222222222222','guest');
SET ROLE authenticated;
SET request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
DO $$DECLARE r jsonb;BEGIN
 r:=rb_game_room_action('create','vault-unlock','{"room_code":"BROKEN1","room_type":"private","metadata":{"contract":"vault-eclipse-practice-v1"}}');
 IF r#>>'{room,metadata,contract}'<>'rb-game-room-v2' THEN RAISE EXCEPTION 'Expected original contract overwrite'; END IF;
END$$;
SET request.jwt.claim.sub='22222222-2222-4222-8222-222222222222';
DO $$BEGIN
 BEGIN
  PERFORM rb_game_room_action('join','vault-unlock','{"room_code":"BROKEN1"}');
  RAISE EXCEPTION USING ERRCODE='22000',MESSAGE='Expected original guest join failure';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM<>'Room owner mismatch' THEN RAISE; END IF;
 END;
END$$;
RESET ROLE;
ROLLBACK;
\ir ../supabase/migrations/20270101000300_v1_canonical_room_normalization_repair.sql


-- schema policies from repo (requires working directory repo or wrapper staging copy)
\ir ../supabase/migrations/20261227231500_v1_vault_eclipse_room_privacy.sql
\ir ../supabase/migrations/20261228004400_v1_portal_rift_room_privacy.sql
\ir ../supabase/migrations/20261228015500_v1_avatar_living_room_privacy.sql
INSERT INTO games(slug,title) VALUES('aura-shinobi-clash','Aura'),('rich-chess','Chess'),('diamond-bat-flip','Diamond'),('vault-unlock','Vault'),('portal-room-rush','Rift'),('avatar-free-roam','Avatar'),('studio-showdown','Studio'),('smoke-room-cards','Smoke Cards'),('smoke-city-hustle','Smoke City'),('portal-dash','Portal'),('money-road-runner','Runner'),('market-flip','Market');
INSERT INTO profiles(id,username) VALUES('11111111-1111-4111-8111-111111111111','host'),('22222222-2222-4222-8222-222222222222','player'),('33333333-3333-4333-8333-333333333333','outsider');
SET ROLE authenticated;
SET request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
SELECT rb_game_room_action('create','aura-shinobi-clash','{"room_code":"AURA001","room_type":"private","max_players":2}')#>>'{room,id}' AS aura \gset
SELECT rb_game_room_action('create','diamond-bat-flip','{"room_code":"DIA0001","room_type":"diamond_score_challenge","max_players":2}')#>>'{room,id}' AS diamond \gset
SELECT rb_game_room_action('create','vault-unlock','{"room_code":"VAULT01","room_type":"private","metadata":{"contract":"vault-eclipse-practice-v1"}}')#>>'{room,id}' AS vault \gset
SELECT rb_game_room_action('create','rich-chess','{"room_code":"PUBLIC1","room_type":"board"}')#>>'{room,id}' AS public_board \gset
INSERT INTO game_moves(room_id,game_key,user_id,move_number) VALUES(:'aura','aura-shinobi-clash',auth.uid(),1),(:'diamond','diamond-bat-flip',auth.uid(),1),(:'vault','vault-unlock',auth.uid(),1),(:'public_board','rich-chess',auth.uid(),1);
RESET ROLE;
CREATE TEMP TABLE rooms_before AS SELECT * FROM game_rooms;
CREATE TEMP TABLE members_before AS SELECT * FROM game_room_members;
CREATE TEMP TABLE moves_before AS SELECT * FROM game_moves;
\ir ../supabase/migrations/20270101000400_v1_legacy_invite_room_privacy.sql
DO $$BEGIN
 IF EXISTS(SELECT * FROM rooms_before EXCEPT SELECT * FROM game_rooms) OR EXISTS(SELECT * FROM members_before EXCEPT SELECT * FROM game_room_members) OR EXISTS(SELECT * FROM moves_before EXCEPT SELECT * FROM game_moves) THEN RAISE EXCEPTION 'Migration changed data'; END IF;
END$$;
SELECT set_config('test.aura',:'aura',false),set_config('test.diamond',:'diamond',false),set_config('test.vault',:'vault',false),set_config('test.public_board',:'public_board',false);
-- The exact snapshot overload has defaults; call zero-arg version via explicit OID name resolution
-- as PostgREST would do for an empty request, using the alternate overload with all arguments too.
SET ROLE anon;
SET request.jwt.claim.sub='';
DO $$BEGIN
 IF (SELECT count(*) FROM game_rooms)<>1 OR (SELECT count(*) FROM game_room_members)<>1 OR (SELECT count(*) FROM game_moves)<>1 THEN RAISE EXCEPTION 'Anon sees invite records or cannot see public board'; END IF;
END$$;
SET ROLE authenticated;
SET request.jwt.claim.sub='33333333-3333-4333-8333-333333333333';
DO $$DECLARE v uuid:=current_setting('test.aura')::uuid; j jsonb;BEGIN
 IF (SELECT count(*) FROM game_rooms)<>1 OR (SELECT count(*) FROM game_room_members)<>1 OR (SELECT count(*) FROM game_moves)<>1 THEN RAISE EXCEPTION 'Outsider sees invite data'; END IF;
 SELECT rb_gaming_snapshot(NULL,100,NULL) INTO j;
 IF jsonb_array_length(j->'rooms')<>1 OR (j->'rooms'->0->>'room_code')<>'PUBLIC1' THEN RAISE EXCEPTION 'Scoped snapshot leaked invite'; END IF;
 SELECT rb_media_universe_snapshot() INTO j;
 IF jsonb_array_length(j->'gaming'->'rooms')<>1 THEN RAISE EXCEPTION 'Media snapshot leaked invite'; END IF;
 BEGIN INSERT INTO game_room_members(room_id,user_id,role,status) VALUES(v,auth.uid(),'player','active'); RAISE EXCEPTION 'Direct admission bypass'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO game_moves(room_id,game_key,user_id,move_number) VALUES(v,'aura-shinobi-clash',auth.uid(),1); RAISE EXCEPTION 'Outsider injected move'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM rb_game_room_action('join','aura-shinobi-clash','{"room_code":"WRONG99"}'); RAISE EXCEPTION USING ERRCODE='22000',MESSAGE='Wrong code joined'; EXCEPTION WHEN raise_exception THEN NULL; END;
END$$;
SET request.jwt.claim.sub='22222222-2222-4222-8222-222222222222';
DO $$DECLARE v uuid:=current_setting('test.aura')::uuid; j jsonb;BEGIN
 PERFORM rb_game_room_action('join','aura-shinobi-clash','{"room_code":"AURA001"}');
 IF (SELECT count(*) FROM game_room_members WHERE room_id=v)<>2 OR (SELECT count(*) FROM game_moves WHERE room_id=v)<>1 THEN RAISE EXCEPTION 'Admitted player cannot read'; END IF;
 INSERT INTO game_moves(room_id,game_key,user_id,move_number) VALUES(v,'aura-shinobi-clash',auth.uid(),2);
 UPDATE game_room_members SET role='host' WHERE room_id=v AND user_id=auth.uid();
 IF FOUND THEN RAISE EXCEPTION 'Role escalation'; END IF;
 PERFORM rb_game_room_action('leave','aura-shinobi-clash',jsonb_build_object('room_id',v));
 IF EXISTS(SELECT 1 FROM game_rooms WHERE id=v) OR EXISTS(SELECT 1 FROM game_room_members WHERE room_id=v) OR EXISTS(SELECT 1 FROM game_moves WHERE room_id=v) THEN RAISE EXCEPTION 'Departed player still sees invite'; END IF;
 BEGIN PERFORM rb_game_room_action('leave','aura-shinobi-clash',jsonb_build_object('room_id',v)); RAISE EXCEPTION USING ERRCODE='22000',MESSAGE='Repeated leave leaked state'; EXCEPTION WHEN raise_exception THEN NULL; END;
END$$;
SET request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
DO $$DECLARE v uuid:=current_setting('test.aura')::uuid;BEGIN
 IF (SELECT count(*) FROM game_moves WHERE room_id=v)<>2 THEN RAISE EXCEPTION 'Host lost match data'; END IF;
 UPDATE game_rooms SET room_type='board',metadata='{}' WHERE id=v;
 IF FOUND THEN RAISE EXCEPTION 'Host stripped invite privacy'; END IF;
END$$;
RESET ROLE;
SET ROLE service_role;
SET request.jwt.claim.sub='';
DO $$BEGIN IF (SELECT count(*) FROM game_rooms)<>4 THEN RAISE EXCEPTION 'Service lost access'; END IF; END$$;
RESET ROLE;
\echo INVITE_PRIVACY_FIXTURE_PASS


-- Check zero-argument overloaded RPC by temporarily renaming only the other overload in fixture.
ALTER FUNCTION rb_gaming_snapshot(uuid,integer,uuid) RENAME TO fixture_snapshot_with_args;
SET ROLE authenticated;
SET request.jwt.claim.sub='33333333-3333-4333-8333-333333333333';
DO $$DECLARE j jsonb;BEGIN
 SELECT rb_gaming_snapshot() INTO j;
 IF jsonb_array_length(j->'rooms')<>1 OR (j->'rooms'->0->>'room_code')<>'PUBLIC1' THEN RAISE EXCEPTION 'Zero-argument snapshot leaked invite'; END IF;
END$$;
RESET ROLE;
ALTER FUNCTION fixture_snapshot_with_args(uuid,integer,uuid) RENAME TO rb_gaming_snapshot;
-- All named private types reviewed in canonical game registry, including future staged relay builds.
DO $$BEGIN
 IF NOT rb_invite_security.is_invite('studio-showdown','studio_score_relay','{}')
 OR NOT rb_invite_security.is_invite('smoke-room-cards','smoke_cards_share','{}')
 OR NOT rb_invite_security.is_invite('smoke-city-hustle','smoke_city_crew_presence','{}')
 OR NOT rb_invite_security.is_invite('portal-dash','portal_dash_score_relay','{}')
 OR NOT rb_invite_security.is_invite('portal-room-rush','realtime','{"contract":"portal-rift-expedition-v1"}')
 OR NOT rb_invite_security.is_invite('avatar-free-roam','realtime','{"contract":"avatar-living-universe-practice-v1"}')
 OR rb_invite_security.is_invite('rich-chess','board','{}')
 OR rb_invite_security.is_invite('money-road-runner','score_race','{}')
 OR rb_invite_security.is_invite('hero-villain-showdown','ranked','{}')
 THEN RAISE EXCEPTION 'Room classification mismatch'; END IF;
END$$;

\echo INVITE_PRIVACY_FIXTURE_PASS

-- Exact trigger + canonical operations for every versioned combination; tests executed after
-- privacy gate. All synthetic rooms use a fresh host, so no preexisting live rows are involved.
INSERT INTO games(slug,title) VALUES('dj-radio-run','DJ'),('cash-rain-catcher','Cash'),('treehouse-ride','Treehouse'),('rich-court-king','Court'),('empire-builder','Empire');
INSERT INTO profiles(id,username) VALUES('44444444-4444-4444-8444-444444444444','fixture host');
SET ROLE authenticated;
DO $$DECLARE t record;r jsonb;v_room uuid;host uuid:='44444444-4444-4444-8444-444444444444';guest uuid:='22222222-2222-4222-8222-222222222222';BEGIN
 FOR t IN SELECT * FROM (VALUES
 ('vault-unlock','private','vault-eclipse-practice-v1','TESTV01'),
 ('portal-room-rush','private','portal-rift-expedition-v1','TESTP01'),
 ('avatar-free-roam','private','avatar-living-universe-practice-v1','TESTA01'),
 ('empire-builder','private','empire-v2-practice','TESTE01'),
 ('dj-radio-run','private','dj-score-relay-v1','TESTD01'),
 ('cash-rain-catcher','private','cash-rain-score-relay-v1','TESTC01'),
 ('treehouse-ride','private','treehouse-score-relay-v1','TESTT01'),
 ('rich-court-king','private','court-score-relay-v1','TESTR01'),
 ('smoke-city-hustle','smoke_city_crew_presence','smoke-city-crew-presence-v1','TESTS01'),
 ('smoke-room-cards','smoke_cards_share','smoke-cards-share-v1','TESTS02'),
 ('studio-showdown','studio_score_relay','studio-score-relay-v1','TESTS03'),
 ('diamond-bat-flip','diamond_score_challenge','diamond-score-challenge-v1','TESTD02'),
 ('portal-dash','portal_dash_score_relay','portal-dash-score-relay-v1','TESTP02')
 ) v(slug,typ,contract,code) LOOP
 PERFORM set_config('request.jwt.claim.sub',host::text,true);
 r:=rb_game_room_action('create',t.slug,jsonb_build_object('room_code',t.code,'room_type',t.typ,'metadata',jsonb_build_object('contract',t.contract,'game_slug','forged')));
 v_room:=(r#>>'{room,id}')::uuid;
 IF r#>>'{room,metadata,contract}'<>t.contract OR r#>>'{room,metadata,game_slug}'<>t.slug THEN RAISE EXCEPTION 'Contract/identity changed for %',t.slug; END IF;
 PERFORM set_config('request.jwt.claim.sub',guest::text,true);
 r:=rb_game_room_action('join',t.slug,jsonb_build_object('room_code',t.code));
 IF r#>>'{room,metadata,contract}'<>t.contract OR r#>>'{room,status}'<>'active' THEN RAISE EXCEPTION 'Guest join failed for %',t.slug; END IF;
 IF (SELECT count(*) FROM game_room_members m WHERE m.room_id=v_room AND m.status='active')<>2 THEN RAISE EXCEPTION 'Guest membership missing %',t.slug; END IF;
 UPDATE game_rooms SET game_state='{"forged":true}' WHERE id=v_room;
 IF FOUND THEN RAISE EXCEPTION 'Guest direct room mutation accepted %',t.slug; END IF;
 PERFORM rb_game_room_action('leave',t.slug,jsonb_build_object('room_id',v_room));
 IF EXISTS(SELECT 1 FROM game_rooms WHERE id=v_room) THEN RAISE EXCEPTION 'Guest still sees room %',t.slug; END IF;
 PERFORM set_config('request.jwt.claim.sub',host::text,true);
 PERFORM rb_game_room_action('leave',t.slug,jsonb_build_object('room_id',v_room));
 END LOOP;
 -- Forged contract from a different game must not be preserved; game identity generated by catalog.
 PERFORM set_config('request.jwt.claim.sub',host::text,true);
 r:=rb_game_room_action('create','rich-chess','{"room_code":"CROSS01","room_type":"board","metadata":{"contract":"vault-eclipse-practice-v1","game_slug":"vault-unlock"}}');
 IF r#>>'{room,metadata,contract}'<>'rb-game-room-v2' OR r#>>'{room,metadata,game_slug}'<>'rich-chess' THEN RAISE EXCEPTION 'Cross-game contract override'; END IF;
END$$;
RESET ROLE;

\echo ALL_CONTRACTS_ADMISSION_PASS
