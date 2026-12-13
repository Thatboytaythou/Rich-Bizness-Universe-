create unique index if not exists uploads_bucket_file_path_uidx on public.uploads(bucket,file_path);

create or replace function public.rb_register_upload(
 p_route_key text,
 p_title text,
 p_description text,
 p_file_path text,
 p_public_url text,
 p_mime_type text,
 p_file_size bigint,
 p_visibility text default 'public',
 p_metadata jsonb default '{}'::jsonb
) returns public.uploads
language plpgsql
security definer
set search_path='public'
as $$
declare
 v_user uuid:=auth.uid();
 v_route public.storage_bucket_routes%rowtype;
 v_upload public.uploads%rowtype;
 v_profile public.profiles%rowtype;
 v_detected text;
 v_expected_prefix text;
 v_ext text;
 v_destination_id uuid;
 v_destination_table text;
 v_slug text;
 v_existing_id uuid;
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 select * into v_route from public.storage_bucket_routes where route_key=p_route_key and is_active=true limit 1;
 if v_route.id is null then raise exception 'Unknown or inactive upload route'; end if;
 if p_file_size is null or p_file_size<=0 or p_file_size>coalesce(v_route.max_file_size_mb,300)*1024*1024 then raise exception 'File size is invalid for this destination'; end if;
 if p_visibility not in ('public','followers','private','unlisted') then raise exception 'Invalid visibility'; end if;
 v_expected_prefix:=v_user::text||'/'||p_route_key||'/';
 if p_file_path is null or p_file_path not like v_expected_prefix||'%' or p_file_path like '%..%' then raise exception 'Invalid upload path'; end if;
 v_ext:=lower(regexp_replace(split_part(p_file_path,'.',array_length(string_to_array(p_file_path,'.'),1)),'[^a-z0-9]','','g'));
 if cardinality(v_route.accepted_extensions)>0 and not(v_ext=any(v_route.accepted_extensions)) then raise exception 'File extension is not accepted by this destination'; end if;
 if cardinality(v_route.allowed_mime_types)>0 and not(lower(coalesce(p_mime_type,''))=any(v_route.allowed_mime_types)) then raise exception 'File type is not accepted by this destination'; end if;
 v_detected:=case when coalesce(p_mime_type,'') like 'image/%' then 'image' when coalesce(p_mime_type,'') like 'video/%' then 'video' when coalesce(p_mime_type,'') like 'audio/%' then 'audio' else 'file' end;
 if v_route.media_type in ('image','video','audio','file') and v_detected<>v_route.media_type then raise exception 'File type does not match upload destination'; end if;
 if coalesce(v_route.is_public,true) then
   if p_public_url is null or p_public_url not like 'http%' then raise exception 'Public upload URL required'; end if;
 else
   if p_public_url<>'private://'||v_route.bucket||'/'||p_file_path then raise exception 'Invalid private upload reference'; end if;
 end if;

 select * into v_upload from public.uploads where bucket=v_route.bucket and file_path=p_file_path limit 1;
 if v_upload.id is not null then
   if v_upload.user_id<>v_user then raise exception 'Upload path already registered'; end if;
   return v_upload;
 end if;

 select * into v_profile from public.profiles where id=v_user;
 insert into public.uploads(user_id,route_key,category,section,title,description,bucket,file_path,public_url,mime_type,file_size,media_type,visibility,processing_status,processing_progress,metadata)
 values(v_user,p_route_key,p_route_key,v_route.section,nullif(trim(p_title),''),nullif(trim(p_description),''),v_route.bucket,p_file_path,p_public_url,lower(p_mime_type),p_file_size,case when v_route.media_type='model' then 'model' else v_detected end,p_visibility,case when coalesce(v_route.processing_type,'metadata')='metadata' then 'completed' else 'queued' end,case when coalesce(v_route.processing_type,'metadata')='metadata' then 100 else 0 end,coalesce(p_metadata,'{}'::jsonb)||jsonb_build_object('route_key',p_route_key,'target_table',v_route.target_table,'target_column',v_route.target_column,'processing_type',v_route.processing_type,'validated',true))
 returning * into v_upload;

 if coalesce(v_route.processing_type,'metadata')<>'metadata' then
   insert into public.upload_processing_queue(upload_id,user_id,bucket,file_path,public_url,processing_type,status,metadata)
   values(v_upload.id,v_user,v_route.bucket,p_file_path,p_public_url,v_route.processing_type,'queued',jsonb_build_object('route_key',p_route_key)) on conflict do nothing;
 end if;

 if p_route_key='profile-avatar' then
   update public.profiles set avatar_url=p_public_url,has_avatar=true,updated_at=now() where id=v_user;
   v_destination_id:=v_user; v_destination_table:='profiles';
 elsif p_route_key='profile-banner' then
   update public.profiles set banner_url=p_public_url,updated_at=now() where id=v_user;
   v_destination_id:=v_user; v_destination_table:='profiles';
 elsif p_route_key in ('feed','gallery') then
   insert into public.feed_posts(user_id,username,display_name,title,body,media_url,file_url,media_type,post_type,section,visibility,metadata,ranking_signals,engagement_config)
   values(v_user,v_profile.username,v_profile.display_name,coalesce(nullif(trim(p_title),''),'New Rich Bizness drop'),nullif(trim(p_description),''),p_public_url,p_public_url,v_detected,v_detected,case when p_route_key='gallery' then 'gallery' else 'feed' end,p_visibility,jsonb_build_object('upload_id',v_upload.id,'route_key',p_route_key,'file_path',p_file_path),jsonb_build_object('source','upload','score',0),jsonb_build_object('comments',true,'likes',true,'shares',true,'saves',true)) returning id into v_destination_id;
   v_destination_table:='feed_posts';
 elsif p_route_key in ('music','music-audio') then
   insert into public.music_tracks(user_id,artist_user_id,username,display_name,title,description,audio_url,file_url,visibility,metadata)
   values(v_user,v_user,v_profile.username,v_profile.display_name,coalesce(nullif(trim(p_title),''),'Untitled Track'),nullif(trim(p_description),''),p_public_url,p_public_url,p_visibility,jsonb_build_object('upload_id',v_upload.id,'route_key',p_route_key,'file_path',p_file_path)) returning id into v_destination_id;
   v_destination_table:='music_tracks';
 elsif p_route_key='music-cover' then
   select id into v_existing_id from public.music_tracks where user_id=v_user and cover_url is null order by created_at desc limit 1;
   if v_existing_id is not null then update public.music_tracks set cover_url=p_public_url,updated_at=now(),metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('cover_upload_id',v_upload.id) where id=v_existing_id; v_destination_id:=v_existing_id; v_destination_table:='music_tracks'; end if;
 elsif p_route_key='podcast' then
   insert into public.podcast_episodes(user_id,creator_id,username,display_name,title,description,audio_url,video_url,file_url,media_type,visibility,metadata)
   values(v_user,v_user,v_profile.username,v_profile.display_name,coalesce(nullif(trim(p_title),''),'Untitled Episode'),nullif(trim(p_description),''),p_public_url,p_public_url,p_public_url,'video',p_visibility,jsonb_build_object('upload_id',v_upload.id,'route_key',p_route_key,'file_path',p_file_path)) returning id into v_destination_id;
   v_destination_table:='podcast_episodes';
 elsif p_route_key='podcast-cover' then
   select id into v_existing_id from public.podcast_episodes where user_id=v_user and cover_url is null order by created_at desc limit 1;
   if v_existing_id is not null then update public.podcast_episodes set cover_url=p_public_url,updated_at=now(),metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('cover_upload_id',v_upload.id) where id=v_existing_id; v_destination_id:=v_existing_id; v_destination_table:='podcast_episodes'; end if;
 elsif p_route_key='radio-cover' then
   select id into v_existing_id from public.radio_stations where user_id=v_user and cover_url is null order by created_at desc limit 1;
   if v_existing_id is not null then update public.radio_stations set cover_url=p_public_url,updated_at=now(),metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('cover_upload_id',v_upload.id) where id=v_existing_id; v_destination_id:=v_existing_id; v_destination_table:='radio_stations'; end if;
 elsif p_route_key in ('sports','sports-clips') then
   insert into public.sports_uploads(user_id,username,display_name,title,caption,file_url,content_type,metadata)
   values(v_user,v_profile.username,v_profile.display_name,coalesce(nullif(trim(p_title),''),'Sports Drop'),nullif(trim(p_description),''),p_public_url,'clip',jsonb_build_object('upload_id',v_upload.id,'route_key',p_route_key,'file_path',p_file_path)) returning id into v_destination_id;
   v_destination_table:='sports_uploads';
 elsif p_route_key='sports-media' then
   insert into public.sports_posts(user_id,username,display_name,title,body,media_url,media_type,metadata)
   values(v_user,v_profile.username,v_profile.display_name,coalesce(nullif(trim(p_title),''),'Sports Drop'),nullif(trim(p_description),''),p_public_url,v_detected,jsonb_build_object('upload_id',v_upload.id,'route_key',p_route_key,'file_path',p_file_path)) returning id into v_destination_id;
   v_destination_table:='sports_posts';
 elsif p_route_key='game-clips' then
   insert into public.game_clips(user_id,username,display_name,title,caption,clip_url,metadata)
   values(v_user,v_profile.username,v_profile.display_name,coalesce(nullif(trim(p_title),''),'Game Clip'),nullif(trim(p_description),''),p_public_url,jsonb_build_object('upload_id',v_upload.id,'route_key',p_route_key,'file_path',p_file_path)) returning id into v_destination_id;
   v_destination_table:='game_clips';
 elsif p_route_key='store-product' then
   insert into public.products(seller_id,title,description,image_url,is_public,status,metadata)
   values(v_user,coalesce(nullif(trim(p_title),''),'Untitled Product'),nullif(trim(p_description),''),p_public_url,p_visibility='public','draft',jsonb_build_object('upload_id',v_upload.id,'route_key',p_route_key,'file_path',p_file_path)) returning id into v_destination_id;
   v_destination_table:='products';
 elsif p_route_key='store-digital' then
   insert into public.products(seller_id,title,description,digital_file_url,product_type,fulfillment_type,is_digital,is_public,status,metadata)
   values(v_user,coalesce(nullif(trim(p_title),''),'Untitled Digital Product'),nullif(trim(p_description),''),p_public_url,'digital','download',true,false,'draft',jsonb_build_object('upload_id',v_upload.id,'route_key',p_route_key,'file_path',p_file_path)) returning id into v_destination_id;
   v_destination_table:='products';
 elsif p_route_key='store-seller' then
   insert into public.store_seller_profiles(user_id,username,display_name,seller_name,avatar_url,banner_url,metadata)
   values(v_user,v_profile.username,v_profile.display_name,coalesce(v_profile.display_name,v_profile.username,'Rich Seller'),v_profile.avatar_url,p_public_url,jsonb_build_object('banner_upload_id',v_upload.id))
   on conflict(user_id) do update set banner_url=excluded.banner_url,updated_at=now(),metadata=coalesce(public.store_seller_profiles.metadata,'{}'::jsonb)||excluded.metadata returning id into v_destination_id;
   v_destination_table:='store_seller_profiles';
 elsif p_route_key in ('live-thumbnail','live-recording') then
   select id into v_existing_id from public.live_streams where creator_id=v_user order by created_at desc limit 1;
   if v_existing_id is null then
     insert into public.live_streams(creator_id,title,description,status,thumbnail_url,recording_url,metadata)
     values(v_user,coalesce(nullif(trim(p_title),''),'Family Bizness'),nullif(trim(p_description),''),'draft',case when p_route_key='live-thumbnail' then p_public_url end,case when p_route_key='live-recording' then p_public_url end,jsonb_build_object('upload_id',v_upload.id,'route_key',p_route_key)) returning id into v_existing_id;
   else
     update public.live_streams set thumbnail_url=case when p_route_key='live-thumbnail' then p_public_url else thumbnail_url end,recording_url=case when p_route_key='live-recording' then p_public_url else recording_url end,updated_at=now(),metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('upload_id',v_upload.id,'route_key',p_route_key) where id=v_existing_id;
   end if;
   v_destination_id:=v_existing_id; v_destination_table:='live_streams';
 elsif p_route_key='meta-avatar' then
   insert into public.meta_avatars(user_id,display_name,model_url,is_realistic_3d,is_controllable,metadata)
   values(v_user,coalesce(v_profile.display_name,v_profile.username,'Rich Avatar'),p_public_url,true,true,jsonb_build_object('upload_id',v_upload.id,'route_key',p_route_key,'file_path',p_file_path))
   on conflict(user_id) do update set model_url=excluded.model_url,is_realistic_3d=true,is_controllable=true,updated_at=now(),metadata=coalesce(public.meta_avatars.metadata,'{}'::jsonb)||excluded.metadata returning id into v_destination_id;
   v_destination_table:='meta_avatars';
 elsif p_route_key='meta-world' then
   v_slug:='world-'||left(replace(v_upload.id::text,'-',''),12);
   insert into public.meta_worlds(owner_id,slug,title,description,world_url,access_type,metadata)
   values(v_user,v_slug,coalesce(nullif(trim(p_title),''),'Rich World'),nullif(trim(p_description),''),p_public_url,case when p_visibility='public' then 'public' else 'private' end,jsonb_build_object('upload_id',v_upload.id,'route_key',p_route_key,'file_path',p_file_path)) returning id into v_destination_id;
   v_destination_table:='meta_worlds';
 end if;

 update public.uploads set published_record=jsonb_strip_nulls(jsonb_build_object('table',v_destination_table,'id',v_destination_id,'status',case when v_destination_id is null then 'awaiting_relation' else 'published' end)),metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('publisher_version',2),updated_at=now() where id=v_upload.id returning * into v_upload;
 return v_upload;
exception when unique_violation then
 select * into v_upload from public.uploads where bucket=v_route.bucket and file_path=p_file_path limit 1;
 if v_upload.id is not null and v_upload.user_id=v_user then return v_upload; end if;
 raise;
end;
$$;

grant execute on function public.rb_register_upload(text,text,text,text,text,text,bigint,text,jsonb) to authenticated;