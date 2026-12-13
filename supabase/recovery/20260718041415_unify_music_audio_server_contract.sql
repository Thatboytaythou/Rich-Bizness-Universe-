create index if not exists music_tracks_public_featured_idx on public.music_tracks (is_published, visibility, is_featured desc, created_at desc);
create index if not exists playlists_user_created_idx on public.playlists (user_id, created_at desc);

create or replace function public.rb_music_snapshot(p_track_id uuid default null, p_limit integer default 100)
returns jsonb
language plpgsql
security definer
set search_path=public,auth,pg_temp
as $$
declare
  v_user uuid:=auth.uid();
  v_limit integer:=least(greatest(coalesce(p_limit,100),1),150);
  v_rotation uuid;
begin
  if v_user is not null then
    select id into v_rotation from public.playlists where user_id=v_user and title='My Rotation' order by created_at limit 1;
  end if;
  return jsonb_build_object(
    'tracks',coalesce((select jsonb_agg(to_jsonb(t) order by t.is_featured desc,t.created_at desc) from (select * from public.music_tracks where coalesce(is_published,true)=true and coalesce(visibility,'public')='public' order by is_featured desc,created_at desc limit v_limit) t),'[]'::jsonb),
    'playlists',case when v_user is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'title',p.title,'track_count',p.track_count,'visibility',p.visibility,'cover_url',p.cover_url) order by p.created_at desc) from public.playlists p where p.user_id=v_user limit 30),'[]'::jsonb) end,
    'active_state',case when v_user is null or p_track_id is null then jsonb_build_object('liked',false,'in_rotation',false) else jsonb_build_object('liked',exists(select 1 from public.music_likes where user_id=v_user and track_id=p_track_id),'in_rotation',v_rotation is not null and exists(select 1 from public.playlist_tracks where playlist_id=v_rotation and track_id=p_track_id)) end,
    'comments',case when p_track_id is null then '[]'::jsonb else coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at desc) from (select id,track_id,user_id,username,display_name,comment,created_at from public.music_comments where track_id=p_track_id order by created_at desc limit 100)c),'[]'::jsonb) end,
    'metrics',jsonb_build_object('tracks',(select count(*) from public.music_tracks where coalesce(is_published,true)=true and coalesce(visibility,'public')='public'),'total_plays',(select coalesce(sum(play_count),0) from public.music_tracks where coalesce(is_published,true)=true and coalesce(visibility,'public')='public'),'likes',(select coalesce(sum(like_count),0) from public.music_tracks where coalesce(is_published,true)=true and coalesce(visibility,'public')='public'))
  );
end$$;

create or replace function public.rb_music_action(p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path=public,auth,pg_temp
as $$
declare
 v_user uuid:=auth.uid(); v_track uuid; v_playlist uuid; v_comment text; v_progress integer; v_completed boolean; v_profile record; v_added boolean:=false;
begin
 if v_user is null then raise exception 'Tap In required'; end if;
 v_track:=nullif(p_payload->>'track_id','')::uuid;
 if v_track is null or not exists(select 1 from public.music_tracks where id=v_track and coalesce(is_published,true)=true and coalesce(visibility,'public')='public') then raise exception 'Track unavailable'; end if;
 if p_action='toggle_like' then
   if exists(select 1 from public.music_likes where track_id=v_track and user_id=v_user) then delete from public.music_likes where track_id=v_track and user_id=v_user; else insert into public.music_likes(track_id,user_id) values(v_track,v_user); v_added:=true; end if;
   update public.music_tracks set like_count=(select count(*) from public.music_likes where track_id=v_track),updated_at=now() where id=v_track;
   return jsonb_build_object('ok',true,'liked',v_added);
 elsif p_action='toggle_rotation' then
   select id into v_playlist from public.playlists where user_id=v_user and title='My Rotation' order by created_at limit 1;
   if v_playlist is null then
     select username,display_name into v_profile from public.profiles where id=v_user;
     insert into public.playlists(user_id,username,display_name,title,description,visibility,track_count,like_count,play_count,is_featured,metadata) values(v_user,coalesce(v_profile.username,'member'),coalesce(v_profile.display_name,'Rich Bizness Member'),'My Rotation','Saved from Rich Sound','private',0,0,0,false,jsonb_build_object('source','music-universe')) returning id into v_playlist;
   end if;
   if exists(select 1 from public.playlist_tracks where playlist_id=v_playlist and track_id=v_track) then delete from public.playlist_tracks where playlist_id=v_playlist and track_id=v_track; else insert into public.playlist_tracks(playlist_id,track_id,position) values(v_playlist,v_track,coalesce((select max(position)+1 from public.playlist_tracks where playlist_id=v_playlist),0)); v_added:=true; end if;
   update public.playlists set track_count=(select count(*) from public.playlist_tracks where playlist_id=v_playlist),updated_at=now() where id=v_playlist;
   return jsonb_build_object('ok',true,'in_rotation',v_added,'playlist_id',v_playlist);
 elsif p_action='comment' then
   v_comment:=btrim(coalesce(p_payload->>'comment','')); if length(v_comment)<1 or length(v_comment)>2000 then raise exception 'Comment must be 1 to 2000 characters'; end if;
   select username,display_name into v_profile from public.profiles where id=v_user;
   insert into public.music_comments(track_id,user_id,username,display_name,comment) values(v_track,v_user,v_profile.username,v_profile.display_name,v_comment);
   update public.music_tracks set comment_count=(select count(*) from public.music_comments where track_id=v_track),updated_at=now() where id=v_track;
   return jsonb_build_object('ok',true);
 elsif p_action='history' then
   v_progress:=greatest(coalesce((p_payload->>'progress_seconds')::integer,0),0); v_completed:=coalesce((p_payload->>'completed')::boolean,false);
   insert into public.audio_listening_history(user_id,source_type,source_id,progress_seconds,completed,metadata,last_played_at) values(v_user,'track',v_track,v_progress,v_completed,jsonb_build_object('title',p_payload->>'title'),now()) on conflict(user_id,source_type,source_id) do update set progress_seconds=excluded.progress_seconds,completed=excluded.completed,metadata=excluded.metadata,last_played_at=now();
   if coalesce((p_payload->>'count_play')::boolean,false) then update public.music_tracks set play_count=coalesce(play_count,0)+1,updated_at=now() where id=v_track; end if;
   return jsonb_build_object('ok',true);
 else raise exception 'Unsupported music action'; end if;
end$$;

grant execute on function public.rb_music_snapshot(uuid,integer) to anon,authenticated;
grant execute on function public.rb_music_action(text,jsonb) to authenticated;