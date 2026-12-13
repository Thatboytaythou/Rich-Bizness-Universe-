alter table public.podcast_episodes add column if not exists video_url text;
alter table public.podcast_episodes add column if not exists media_type text not null default 'video';
alter table public.podcast_episodes add column if not exists live_stream_id uuid references public.live_streams(id) on delete set null;
alter table public.podcast_episodes add column if not exists thumbnail_url text;

create index if not exists podcast_episodes_public_featured_idx on public.podcast_episodes (is_published, visibility, is_featured desc, created_at desc);
create index if not exists podcast_episodes_live_stream_idx on public.podcast_episodes (live_stream_id) where live_stream_id is not null;
create index if not exists podcast_comments_episode_created_idx on public.podcast_comments (episode_id, created_at desc);
create unique index if not exists podcast_likes_episode_user_uidx on public.podcast_likes (episode_id,user_id);

create or replace function public.rb_podcast_snapshot(p_episode_id uuid default null, p_limit integer default 100)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid(); v_episode uuid; v_result jsonb;
begin
 select coalesce(p_episode_id,(select id from public.podcast_episodes where coalesce(is_published,true)=true and coalesce(visibility,'public')='public' order by coalesce(is_featured,false) desc,created_at desc limit 1)) into v_episode;
 select jsonb_build_object(
  'shows',coalesce((select jsonb_agg(to_jsonb(s) order by s.is_featured desc,s.created_at desc) from (select * from public.podcast_shows where coalesce(is_published,true)=true order by coalesce(is_featured,false) desc,created_at desc limit greatest(1,least(p_limit,100))) s),'[]'::jsonb),
  'episodes',coalesce((select jsonb_agg(to_jsonb(e) order by e.is_featured desc,e.created_at desc) from (select pe.*,ps.title show_title,ps.category show_category,ps.cover_url show_cover_url,ls.status live_status,ls.viewer_count live_viewers,ls.thumbnail_url live_thumbnail_url from public.podcast_episodes pe left join public.podcast_shows ps on ps.id=pe.show_id left join public.live_streams ls on ls.id=pe.live_stream_id where coalesce(pe.is_published,true)=true and coalesce(pe.visibility,'public')='public' order by coalesce(pe.is_featured,false) desc,pe.created_at desc limit greatest(1,least(p_limit,100))) e),'[]'::jsonb),
  'liked',case when v_user is null then false else exists(select 1 from public.podcast_likes where user_id=v_user and episode_id=v_episode) end,
  'comments',coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at asc) from (select id,episode_id,user_id,username,display_name,body,created_at from public.podcast_comments where episode_id=v_episode order by created_at asc limit 160)c),'[]'::jsonb),
  'metrics',jsonb_build_object('shows',(select count(*) from public.podcast_shows where coalesce(is_published,true)=true),'episodes',(select count(*) from public.podcast_episodes where coalesce(is_published,true)=true and coalesce(visibility,'public')='public'),'video_episodes',(select count(*) from public.podcast_episodes where coalesce(is_published,true)=true and coalesce(visibility,'public')='public' and coalesce(media_type,'video')='video'),'live_now',(select count(*) from public.podcast_episodes pe join public.live_streams ls on ls.id=pe.live_stream_id where ls.status='live'))
 ) into v_result;
 return v_result;
end$$;

create or replace function public.rb_podcast_action(p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid(); v_episode uuid; v_body text; v_profile record; v_liked boolean; v_progress integer; v_completed boolean;
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 v_episode:=(p_payload->>'episode_id')::uuid;
 if not exists(select 1 from public.podcast_episodes where id=v_episode and coalesce(is_published,true)=true and coalesce(visibility,'public')='public') then raise exception 'Podcast episode unavailable'; end if;
 if p_action='toggle_like' then
  if exists(select 1 from public.podcast_likes where user_id=v_user and episode_id=v_episode) then delete from public.podcast_likes where user_id=v_user and episode_id=v_episode; v_liked:=false; else insert into public.podcast_likes(user_id,episode_id) values(v_user,v_episode) on conflict do nothing; v_liked:=true; end if;
  update public.podcast_episodes set like_count=(select count(*) from public.podcast_likes where episode_id=v_episode),updated_at=now() where id=v_episode;
  return jsonb_build_object('liked',v_liked);
 elsif p_action='comment' then
  v_body:=btrim(coalesce(p_payload->>'body','')); if length(v_body)<1 or length(v_body)>2000 then raise exception 'Comment must be 1-2000 characters'; end if;
  select username,display_name into v_profile from public.profiles where id=v_user;
  insert into public.podcast_comments(episode_id,user_id,username,display_name,body) values(v_episode,v_user,v_profile.username,v_profile.display_name,v_body);
  update public.podcast_episodes set comment_count=(select count(*) from public.podcast_comments where episode_id=v_episode),updated_at=now() where id=v_episode;
  return jsonb_build_object('ok',true);
 elsif p_action='history' then
  v_progress:=greatest(0,least(coalesce((p_payload->>'progress_seconds')::integer,0),86400)); v_completed:=coalesce((p_payload->>'completed')::boolean,false);
  insert into public.audio_listening_history(user_id,source_type,source_id,progress_seconds,completed,metadata,last_played_at) values(v_user,'podcast',v_episode,v_progress,v_completed,jsonb_build_object('media_type',coalesce(p_payload->>'media_type','video')),now()) on conflict(user_id,source_type,source_id) do update set progress_seconds=excluded.progress_seconds,completed=excluded.completed,metadata=excluded.metadata,last_played_at=now();
  if coalesce((p_payload->>'started')::boolean,false) then update public.podcast_episodes set play_count=coalesce(play_count,0)+1,updated_at=now() where id=v_episode; end if;
  return jsonb_build_object('ok',true);
 else raise exception 'Unsupported podcast action'; end if;
end$$;

grant execute on function public.rb_podcast_snapshot(uuid,integer) to anon,authenticated;
grant execute on function public.rb_podcast_action(text,jsonb) to authenticated;