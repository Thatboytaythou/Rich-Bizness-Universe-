insert into public.live_recordings(stream_id, creator_id, user_id, title, description, thumbnail_url, cover_url, duration_seconds, status, visibility, metadata, created_at, updated_at)
select s.id, s.creator_id, s.creator_id, s.title, s.description, s.thumbnail_url, s.cover_url, 0, 'processing', 'public', jsonb_build_object('source','live_end_handoff','recording_enabled',s.recording_enabled), coalesce(s.ended_at,s.created_at,now()), now()
from public.live_streams s
where s.status='ended'
  and coalesce(s.recording_enabled,false)=true
  and not exists (select 1 from public.live_recordings r where r.stream_id=s.id);

create or replace function public.rb_end_live_stream(p_stream_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public','extensions','auth','storage','pg_temp'
as $function$
declare
  v_uid uuid:=auth.uid();
  v_stream public.live_streams%rowtype;
  v_recording public.live_recordings%rowtype;
begin
  if v_uid is null then raise exception 'Tap in first.' using errcode='28000'; end if;
  update public.live_streams set
    status='ended',status_label='PARTY’S OVER',ended_at=coalesce(ended_at,now()),
    last_activity_at=now(),viewer_count=0,updated_at=now()
  where id=p_stream_id and creator_id=v_uid and status in ('live','ready','scheduled','upcoming','draft')
  returning * into v_stream;
  if not found then raise exception 'That live room is not yours or it already ended.'; end if;

  if coalesce(v_stream.recording_enabled,false) then
    insert into public.live_recordings(stream_id,creator_id,user_id,title,description,thumbnail_url,cover_url,duration_seconds,status,visibility,metadata,created_at,updated_at)
    values(v_stream.id,v_uid,v_uid,v_stream.title,v_stream.description,v_stream.thumbnail_url,v_stream.cover_url,0,'processing','public',jsonb_build_object('source','live_end_handoff','recording_enabled',true),now(),now())
    on conflict do nothing
    returning * into v_recording;
    if v_recording.id is null then
      select * into v_recording from public.live_recordings where stream_id=v_stream.id order by created_at desc limit 1;
    end if;
  end if;

  update public.live_stream_members set status='left',left_at=coalesce(left_at,now()),updated_at=now()
  where stream_id=p_stream_id and status='active';
  update public.live_view_sessions set
    left_at=coalesce(left_at,now()),
    watch_seconds=greatest(coalesce(watch_seconds,0),extract(epoch from (coalesce(left_at,now())-joined_at))::integer)
  where stream_id=p_stream_id and left_at is null;
  insert into public.live_member_activity(stream_id,user_id,activity_type,metadata)
  values(p_stream_id,v_uid,'end',jsonb_build_object('viewer_count',v_stream.viewer_count,'peak_viewers',v_stream.peak_viewers));
  update public.profiles set online_status='online',updated_at=now() where id=v_uid;
  return jsonb_build_object('ok',true,'message','PARTY’S OVER — replay gettin’ right.','stream',to_jsonb(v_stream),'recording',case when v_recording.id is null then null else to_jsonb(v_recording) end);
end;
$function$;

notify pgrst, 'reload schema';