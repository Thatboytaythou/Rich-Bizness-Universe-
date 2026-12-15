-- Review and apply deliberately; this is not an automatic web deployment migration.
begin;
set local lock_timeout = '5s';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('radio-audio','radio-audio',true,314572800,
        array['audio/mpeg','audio/mp4','audio/wav','audio/ogg','audio/flac'])
on conflict (id) do nothing;

-- Never reuse an incompatible bucket in an existing installation.
do $$
begin
 if not exists (
   select 1 from storage.buckets where id='radio-audio' and public
     and file_size_limit=314572800
     and allowed_mime_types @> array['audio/mpeg','audio/mp4','audio/wav','audio/ogg','audio/flac']::text[]
     and allowed_mime_types <@ array['audio/mpeg','audio/mp4','audio/wav','audio/ogg','audio/flac']::text[]
 ) then raise exception 'Radio audio bucket configuration does not match'; end if;
 if not exists (
   select 1 from public.storage_bucket_routes where route_key='podcast-audio'
     and section='podcast' and bucket='podcast-audio' and is_public
 ) then raise exception 'Podcast audio route configuration does not match'; end if;
end
$$;

drop policy if exists rb_radio_audio_owner_insert on storage.objects;
create policy rb_radio_audio_owner_insert on storage.objects for insert to authenticated
 with check (
   bucket_id='radio-audio'
   and (storage.foldername(name))[1]=(select auth.uid())::text
   and (storage.foldername(name))[2]='radio-audio'
   and name ~ '^[0-9a-f-]{36}/radio-audio/[0-9a-f-]{36}\.(mp3|m4a|wav|ogg|flac)$'
 );

update public.storage_bucket_routes set is_active=true where route_key='podcast-audio' and bucket='podcast-audio';
insert into public.storage_bucket_routes
  (route_key,bucket,section,media_type,target_table,target_column,processing_type,max_file_size_mb,
   requires_auth,is_active,is_public,sort_order,accepted_extensions,allowed_mime_types,metadata)
values ('radio-audio','radio-audio','radio','audio','radio_stations','stream_url','metadata',300,
   true,true,true,50,array['mp3','m4a','wav','ogg','flac'],
   array['audio/mpeg','audio/mp4','audio/wav','audio/ogg','audio/flac'],
   '{"recorded_only":true}'::jsonb)
on conflict (route_key) do nothing;

-- Normalizes only newly uploaded creator posts; Feed, Gallery, Store,
-- existing stations, recordings, and saved user media are untouched.
create or replace function public.rb_publish_creator_media_v1(
 p_route_key text, p_title text, p_description text, p_file_path text, p_mime_type text, p_file_size bigint
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 v_user uuid := auth.uid();
 v_route public.storage_bucket_routes%rowtype;
 v_previous public.uploads%rowtype;
 v_identity public.profiles%rowtype;
 v_bucket text;
 v_section text;
 v_table text;
 v_kind text;
 v_ext text;
 v_mime text := lower(btrim(p_mime_type));
 v_storage jsonb;
 v_url text;
 v_id uuid;
 v_upload_id uuid;
 v_receipt jsonb;
 v_title text := left(coalesce(nullif(btrim(p_title),''),'Untitled release'),120);
 v_description text := left(nullif(btrim(p_description),''),1000);
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 case p_route_key
  when 'music' then v_bucket := 'music-audio'; v_section := 'music'; v_table := 'music_tracks'; v_kind := 'audio';
  when 'music-audio' then v_bucket := 'music-audio'; v_section := 'music'; v_table := 'music_tracks'; v_kind := 'audio';
  when 'podcast' then v_bucket := 'podcast-video'; v_section := 'podcast'; v_table := 'podcast_episodes'; v_kind := 'video';
  when 'podcast-audio' then v_bucket := 'podcast-audio'; v_section := 'podcast'; v_table := 'podcast_episodes'; v_kind := 'audio';
  when 'radio-audio' then v_bucket := 'radio-audio'; v_section := 'radio'; v_table := 'radio_stations'; v_kind := 'audio';
  when 'game-clips' then v_bucket := 'game-clips'; v_section := 'gaming'; v_table := 'game_clips'; v_kind := 'video';
  else raise exception 'Unsupported creator destination';
 end case;
 select * into v_route from public.storage_bucket_routes where route_key=p_route_key and is_active and is_public;
 if v_route.id is null or v_route.bucket<>v_bucket or v_route.section<>v_section or v_route.media_type<>v_kind
   or v_route.target_table<>v_table then raise exception 'Creator destination unavailable'; end if;
 if p_file_path is null or p_file_path !~ ('^'||v_user::text||'/'||p_route_key||'/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.[a-z0-9]+$')
   then raise exception 'Invalid media path'; end if;
 if p_file_size is null or p_file_size<=0 or p_file_size>least(coalesce(v_route.max_file_size_mb,300),1024)::bigint*1048576
   then raise exception 'Invalid media size'; end if;
 v_ext := split_part(p_file_path,'.',2);
 if not coalesce(
   (v_kind='audio' and ((v_ext='mp3' and v_mime='audio/mpeg') or (v_ext='m4a' and v_mime='audio/mp4') or
      (v_ext='wav' and v_mime='audio/wav') or (v_ext='ogg' and v_mime='audio/ogg') or (v_ext='flac' and v_mime='audio/flac')))
   or (v_kind='video' and ((v_ext='mp4' and v_mime='video/mp4') or (v_ext='mov' and v_mime='video/quicktime') or
      (v_ext='webm' and v_mime='video/webm'))),false)
   then raise exception 'Unsupported media format'; end if;

 -- Authenticate against the stored object, not a URL supplied by a client.
 select metadata into v_storage from storage.objects
  where bucket_id=v_bucket and name=p_file_path and owner_id=v_user::text and archived_at is null and is_delete_marker is not true;
 if v_storage is null or (v_storage->>'mimetype') is distinct from v_mime
    or (v_storage->>'size') is distinct from p_file_size::text then
   raise exception 'Stored file could not be verified';
 end if;

 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_bucket||'/'||p_file_path,0));
 select * into v_previous from public.uploads where bucket=v_bucket and file_path=p_file_path;
 if v_previous.id is not null then
   if v_previous.user_id is distinct from v_user or v_previous.route_key is distinct from p_route_key
     or (v_previous.published_record->>'table') is distinct from v_table
     or (v_previous.published_record->>'status') is distinct from 'published'
     then raise exception 'File already registered separately'; end if;
   return pg_catalog.jsonb_build_object('user_id',v_user,'bucket',v_bucket,'file_path',p_file_path,
      'route_key',p_route_key,'published_record',v_previous.published_record);
 end if;
 v_url := 'https://xfsrqomsiulswbalgknx.supabase.co/storage/v1/object/public/'||v_bucket||'/'||p_file_path;
 select * into v_identity from public.profiles where id=v_user;
 insert into public.uploads(user_id,route_key,category,section,title,description,bucket,file_path,public_url,
   mime_type,file_size,media_type,visibility,processing_status,processing_progress,metadata)
 values(v_user,p_route_key,p_route_key,v_section,v_title,v_description,v_bucket,p_file_path,v_url,
   v_mime,p_file_size,v_kind,'public','completed',100,'{"publisher":"creator-media-v1"}'::jsonb)
 returning id into v_upload_id;
 case v_table
  when 'music_tracks' then
   insert into public.music_tracks(user_id,artist_user_id,username,display_name,title,description,audio_url,file_url,visibility,is_published,metadata)
   values(v_user,v_user,v_identity.username,v_identity.display_name,v_title,v_description,v_url,v_url,'public',true,
     pg_catalog.jsonb_build_object('upload_id',v_upload_id)) returning id into v_id;
  when 'podcast_episodes' then
   insert into public.podcast_episodes(user_id,creator_id,username,display_name,title,description,audio_url,video_url,file_url,media_type,visibility,is_published,metadata)
   values(v_user,v_user,v_identity.username,v_identity.display_name,v_title,v_description,v_url,
     case when v_kind='video' then v_url end,v_url,v_kind,'public',true,pg_catalog.jsonb_build_object('upload_id',v_upload_id))
     returning id into v_id;
  when 'radio_stations' then
   insert into public.radio_stations(user_id,username,display_name,station_name,station_tag,description,stream_url,is_live,is_public,metadata)
   values(v_user,v_identity.username,v_identity.display_name,v_title,'Recorded show',v_description,v_url,false,true,
     pg_catalog.jsonb_build_object('upload_id',v_upload_id,'recorded_show',true)) returning id into v_id;
  when 'game_clips' then
   insert into public.game_clips(user_id,username,display_name,title,caption,clip_url,metadata)
   values(v_user,v_identity.username,v_identity.display_name,v_title,v_description,v_url,pg_catalog.jsonb_build_object('upload_id',v_upload_id))
     returning id into v_id;
 end case;
 v_receipt := pg_catalog.jsonb_build_object('table',v_table,'id',v_id,'status','published');
 update public.uploads set published_record=v_receipt where id=v_upload_id;
 return pg_catalog.jsonb_build_object('user_id',v_user,'bucket',v_bucket,'file_path',p_file_path,
    'route_key',p_route_key,'published_record',v_receipt);
end
$$;
revoke all on function public.rb_publish_creator_media_v1(text,text,text,text,text,bigint) from public,anon;
grant execute on function public.rb_publish_creator_media_v1(text,text,text,text,text,bigint) to authenticated;

-- A capability marker allows a web build to precede the reviewed migration
-- without calling a missing writer or silently changing how existing uploads work.
create or replace function public.rb_creator_media_capability_v1()
 returns boolean language sql stable security invoker set search_path = '' as $$
 select auth.uid() is not null
$$;
revoke all on function public.rb_creator_media_capability_v1() from public,anon;
grant execute on function public.rb_creator_media_capability_v1() to authenticated;

commit;
