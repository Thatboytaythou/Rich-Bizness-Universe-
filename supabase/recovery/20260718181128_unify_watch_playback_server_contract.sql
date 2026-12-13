create table if not exists public.watch_sessions (id uuid primary key default gen_random_uuid(),user_id uuid references public.profiles(id) on delete cascade,session_id text not null,source_type text not null,source_id uuid not null,started_at timestamptz not null default now(),last_activity_at timestamptz not null default now(),ended_at timestamptz,position_seconds integer not null default 0,duration_seconds integer not null default 0,completed boolean not null default false,device_type text,metadata jsonb not null default '{}'::jsonb);
create index if not exists watch_sessions_user_recent_idx on public.watch_sessions(user_id,last_activity_at desc);
create index if not exists watch_sessions_source_recent_idx on public.watch_sessions(source_type,source_id,last_activity_at desc);
create unique index if not exists watch_sessions_open_uidx on public.watch_sessions(user_id,session_id,source_type,source_id) where ended_at is null and user_id is not null;
alter table public.watch_sessions enable row level security;
drop policy if exists watch_sessions_own_select on public.watch_sessions;
create policy watch_sessions_own_select on public.watch_sessions for select using (auth.uid()=user_id);

drop function if exists public.rb_watch_feed(integer);
create function public.rb_watch_feed(p_limit integer default 120)
returns table(source_type text, source_id uuid, creator_id uuid, creator_name text, title text, description text, media_url text, thumbnail_url text, duration_seconds integer, view_count integer, created_at timestamptz, section text)
language sql stable set search_path=public as $$
 select * from (
   select 'live_recording'::text,r.id,coalesce(r.creator_id,r.user_id),coalesce(p.display_name,p.username,'Rich Creator'),coalesce(r.title,'Live Replay'),coalesce(r.description,''),r.recording_url,coalesce(r.thumbnail_url,r.cover_url),coalesce(r.duration_seconds,0),coalesce(r.view_count,0),r.created_at,'live'::text
   from public.live_recordings r left join public.profiles p on p.id=coalesce(r.creator_id,r.user_id)
   where r.recording_url is not null and coalesce(r.visibility,'public')='public' and coalesce(r.status,'ready') not in ('failed','deleted')
   union all
   select 'podcast_episode',e.id,e.user_id,coalesce(p.display_name,p.username,'Rich Podcast'),coalesce(e.title,'Rich Podcast'),coalesce(e.description,''),coalesce(e.video_url,e.audio_url),coalesce(e.thumbnail_url,e.cover_url),coalesce(e.duration_seconds,0),coalesce(e.play_count,0),e.created_at,'podcast'::text
   from public.podcast_episodes e left join public.profiles p on p.id=e.user_id
   where coalesce(e.video_url,e.audio_url) is not null and coalesce(e.is_published,true)=true and coalesce(e.visibility,'public')='public'
   union all
   select 'feed_video',f.id,f.user_id,coalesce(f.display_name,f.username,'Rich Creator'),coalesce(f.title,'Rich Video'),coalesce(f.body,''),coalesce(f.media_url,f.file_url),coalesce(f.thumbnail_url,f.cover_url),0,coalesce(f.view_count,0),f.created_at,coalesce(f.section,'feed')
   from public.feed_posts f where coalesce(f.media_url,f.file_url) is not null and (coalesce(f.media_type,'') like 'video%' or f.post_type='video') and coalesce(f.visibility,'public')='public' and coalesce(f.moderation_state,'approved')<>'blocked'
   union all
   select 'game_clip',g.id,g.user_id,coalesce(g.display_name,g.username,'Rich Gamer'),coalesce(g.title,'Game Clip'),coalesce(g.caption,''),g.clip_url,g.thumbnail_url,0,coalesce(g.view_count,0),g.created_at,'gaming'
   from public.game_clips g where g.clip_url is not null
   union all
   select 'sports_clip',s.id,s.user_id,coalesce(s.display_name,s.username,'Rich Sports'),coalesce(s.title,'Sports Highlight'),coalesce(s.caption,''),s.file_url,s.thumbnail_url,0,coalesce(s.views,0),s.created_at,'sports'
   from public.sports_uploads s where s.file_url is not null
   union all
   select 'sports_replay',b.id,b.user_id,coalesce(b.display_name,b.username,'Rich Sports'),b.title,coalesce(b.description,''),coalesce(b.replay_url,b.stream_url),b.cover_url,0,coalesce(b.viewer_count,0),b.created_at,'sports'
   from public.sports_broadcasts b where coalesce(b.replay_url,b.stream_url) is not null and b.status in ('live','ended')
 ) q order by created_at desc limit greatest(1,least(coalesce(p_limit,120),200));
$$;

create or replace function public.rb_watch_snapshot(p_source_type text default null,p_source_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v_user uuid:=auth.uid(); v_result jsonb;
begin
 select jsonb_build_object('profile',(select to_jsonb(p) from (select id,username,display_name,avatar_url,rank_title,rich_level from public.profiles where id=v_user) p),'items',coalesce((select jsonb_agg(to_jsonb(w)) from public.rb_watch_feed(160) w),'[]'::jsonb),'progress',coalesce((select jsonb_agg(to_jsonb(w) order by w.last_watched_at desc) from public.watch_progress w where w.user_id=v_user),'[]'::jsonb),'likes',coalesce((select jsonb_agg(jsonb_build_object('source_type',source_type,'source_id',source_id)) from public.watch_likes where user_id=v_user),'[]'::jsonb),'watchlist',coalesce((select jsonb_agg(jsonb_build_object('source_type',source_type,'source_id',source_id,'created_at',created_at) order by created_at desc) from public.watchlist_items where user_id=v_user),'[]'::jsonb),'comments',case when p_source_type is null or p_source_id is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'body',c.body,'created_at',c.created_at,'display_name',p.display_name,'username',p.username) order by c.created_at asc) from public.watch_comments c left join public.profiles p on p.id=c.user_id where c.source_type=p_source_type and c.source_id=p_source_id),'[]'::jsonb) end,'metrics',jsonb_build_object('library_count',(select count(*) from public.rb_watch_feed(200)),'continue_count',(select count(*) from public.watch_progress where user_id=v_user and position_seconds>0 and completed=false),'saved_count',(select count(*) from public.watchlist_items where user_id=v_user),'completed_count',(select count(*) from public.watch_progress where user_id=v_user and completed=true))) into v_result;
 return v_result;
end;$$;

create or replace function public.rb_watch_action(p_action text,p_source_type text,p_source_id uuid,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid(); v_exists boolean; v_body text; v_position integer; v_duration integer; v_completed boolean; v_session text;
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 if not exists(select 1 from public.rb_watch_feed(200) w where w.source_type=p_source_type and w.source_id=p_source_id) then raise exception 'Watch item unavailable'; end if;
 if p_action='toggle_like' then select exists(select 1 from public.watch_likes where user_id=v_user and source_type=p_source_type and source_id=p_source_id) into v_exists; if v_exists then delete from public.watch_likes where user_id=v_user and source_type=p_source_type and source_id=p_source_id; else insert into public.watch_likes(user_id,source_type,source_id) values(v_user,p_source_type,p_source_id) on conflict do nothing; end if; return jsonb_build_object('ok',true,'active',not v_exists);
 elsif p_action='toggle_save' then select exists(select 1 from public.watchlist_items where user_id=v_user and source_type=p_source_type and source_id=p_source_id) into v_exists; if v_exists then delete from public.watchlist_items where user_id=v_user and source_type=p_source_type and source_id=p_source_id; else insert into public.watchlist_items(user_id,source_type,source_id) values(v_user,p_source_type,p_source_id) on conflict do nothing; end if; return jsonb_build_object('ok',true,'active',not v_exists);
 elsif p_action='comment' then v_body:=trim(coalesce(p_payload->>'body','')); if char_length(v_body) not between 1 and 2000 then raise exception 'Comment must be 1 to 2000 characters'; end if; insert into public.watch_comments(user_id,source_type,source_id,body) values(v_user,p_source_type,p_source_id,v_body); return jsonb_build_object('ok',true);
 elsif p_action='progress' then v_position:=greatest(coalesce((p_payload->>'position_seconds')::integer,0),0); v_duration:=greatest(coalesce((p_payload->>'duration_seconds')::integer,0),0); v_completed:=coalesce((p_payload->>'completed')::boolean,false); v_session:=left(coalesce(nullif(p_payload->>'session_id',''),gen_random_uuid()::text),120); insert into public.watch_progress(user_id,source_type,source_id,position_seconds,duration_seconds,completed,last_watched_at,metadata) values(v_user,p_source_type,p_source_id,v_position,v_duration,v_completed,now(),jsonb_build_object('session_id',v_session)) on conflict(user_id,source_type,source_id) do update set position_seconds=excluded.position_seconds,duration_seconds=excluded.duration_seconds,completed=excluded.completed,last_watched_at=now(),metadata=coalesce(public.watch_progress.metadata,'{}'::jsonb)||excluded.metadata; insert into public.watch_sessions(user_id,session_id,source_type,source_id,position_seconds,duration_seconds,completed,device_type,metadata) values(v_user,v_session,p_source_type,p_source_id,v_position,v_duration,v_completed,left(coalesce(p_payload->>'device_type','web'),40),'{}') on conflict(user_id,session_id,source_type,source_id) where ended_at is null and user_id is not null do update set position_seconds=excluded.position_seconds,duration_seconds=excluded.duration_seconds,completed=excluded.completed,last_activity_at=now(); return jsonb_build_object('ok',true,'position_seconds',v_position,'duration_seconds',v_duration,'completed',v_completed);
 elsif p_action='end_session' then v_session:=left(coalesce(p_payload->>'session_id',''),120); update public.watch_sessions set ended_at=now(),last_activity_at=now() where user_id=v_user and session_id=v_session and source_type=p_source_type and source_id=p_source_id and ended_at is null; return jsonb_build_object('ok',true);
 else raise exception 'Unsupported watch action'; end if;
end;$$;
grant execute on function public.rb_watch_snapshot(text,uuid) to anon,authenticated;
grant execute on function public.rb_watch_action(text,text,uuid,jsonb) to authenticated;