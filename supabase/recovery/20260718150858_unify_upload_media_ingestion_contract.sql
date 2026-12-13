alter table public.storage_bucket_routes add column if not exists allowed_mime_types text[] not null default '{}'::text[];
alter table public.storage_bucket_routes add column if not exists accepted_extensions text[] not null default '{}'::text[];
alter table public.storage_bucket_routes add column if not exists is_active boolean not null default true;
alter table public.storage_bucket_routes add column if not exists sort_order integer not null default 100;
alter table public.uploads add column if not exists route_key text;
alter table public.uploads add column if not exists checksum text;
alter table public.uploads add column if not exists processing_progress integer not null default 100;
alter table public.uploads add column if not exists failure_reason text;
alter table public.uploads add column if not exists published_record jsonb not null default '{}'::jsonb;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('podcast-video','podcast-video',true,1073741824,array['video/mp4','video/webm','video/quicktime'])
on conflict(id) do update set public=excluded.public,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

update public.storage_bucket_routes set is_active=false where route_key in ('podcast-audio');
update public.storage_bucket_routes set bucket='podcast-video',target_table='podcast_episodes',target_column='video_url',media_type='video',max_file_size_mb=1024,processing_type='thumbnail',allowed_mime_types=array['video/mp4','video/webm','video/quicktime'],accepted_extensions=array['mp4','webm','mov'],metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('video_first',true,'audio_fallback_route','podcast-audio') where route_key='podcast';
update public.storage_bucket_routes set allowed_mime_types=array['audio/mpeg','audio/mp4','audio/x-m4a','audio/wav','audio/ogg','audio/flac'],accepted_extensions=array['mp3','m4a','wav','ogg','flac'] where media_type='audio';
update public.storage_bucket_routes set allowed_mime_types=array['image/jpeg','image/png','image/webp','image/gif','image/avif'],accepted_extensions=array['jpg','jpeg','png','webp','gif','avif'] where media_type='image';
update public.storage_bucket_routes set allowed_mime_types=array['video/mp4','video/webm','video/quicktime'],accepted_extensions=array['mp4','webm','mov'] where media_type='video' and route_key<>'podcast';
update public.storage_bucket_routes set accepted_extensions=array['glb','gltf'],allowed_mime_types=array['model/gltf-binary','model/gltf+json','application/octet-stream','application/json'] where media_type='model';
update public.storage_bucket_routes set sort_order=case section when 'profile' then 10 when 'feed' then 20 when 'gallery' then 30 when 'music' then 40 when 'radio' then 50 when 'podcast' then 60 when 'sports' then 70 when 'gaming' then 80 when 'store' then 90 when 'live' then 100 when 'meta' then 110 else 999 end;

create index if not exists uploads_user_created_idx on public.uploads(user_id,created_at desc);
create index if not exists uploads_route_status_idx on public.uploads(route_key,processing_status,created_at desc);
create index if not exists storage_bucket_routes_active_sort_idx on public.storage_bucket_routes(is_active,sort_order,section,route_key);

create or replace function public.rb_upload_snapshot(p_limit integer default 20)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v_user uuid:=auth.uid(); v_profile jsonb; v_routes jsonb; v_uploads jsonb; v_total bigint;
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 select to_jsonb(p) - 'email' into v_profile from public.profiles p where p.id=v_user;
 select coalesce(jsonb_agg(to_jsonb(r) order by r.sort_order,r.section,r.route_key),'[]'::jsonb) into v_routes from public.storage_bucket_routes r where r.is_active=true;
 select coalesce(jsonb_agg(to_jsonb(u) order by u.created_at desc),'[]'::jsonb) into v_uploads from (select * from public.uploads where user_id=v_user order by created_at desc limit greatest(1,least(coalesce(p_limit,20),100))) u;
 select count(*) into v_total from public.uploads where user_id=v_user;
 return jsonb_build_object('profile',coalesce(v_profile,'{}'::jsonb),'routes',v_routes,'recent_uploads',v_uploads,'total_uploads',v_total,'queued_uploads',(select count(*) from public.uploads where user_id=v_user and processing_status in ('queued','processing')),'failed_uploads',(select count(*) from public.uploads where user_id=v_user and processing_status='failed'));
end;$$;

create or replace function public.rb_register_upload(p_route_key text,p_title text,p_description text,p_file_path text,p_public_url text,p_mime_type text,p_file_size bigint,p_visibility text default 'public',p_metadata jsonb default '{}'::jsonb)
returns public.uploads language plpgsql security definer set search_path=public as $$
declare v_user uuid:=auth.uid(); v_route public.storage_bucket_routes%rowtype; v_upload public.uploads%rowtype; v_detected text; v_expected_prefix text; v_ext text;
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
 if coalesce(v_route.is_public,true) then if p_public_url is null or p_public_url not like 'http%' then raise exception 'Public upload URL required'; end if; else if p_public_url<>'private://'||v_route.bucket||'/'||p_file_path then raise exception 'Invalid private upload reference'; end if; end if;
 insert into public.uploads(user_id,route_key,category,section,title,description,bucket,file_path,public_url,mime_type,file_size,media_type,visibility,processing_status,processing_progress,metadata)
 values(v_user,p_route_key,p_route_key,v_route.section,nullif(trim(p_title),''),nullif(trim(p_description),''),v_route.bucket,p_file_path,p_public_url,lower(p_mime_type),p_file_size,case when v_route.media_type='model' then 'model' else v_detected end,p_visibility,case when coalesce(v_route.processing_type,'metadata')='metadata' then 'completed' else 'queued' end,case when coalesce(v_route.processing_type,'metadata')='metadata' then 100 else 0 end,coalesce(p_metadata,'{}'::jsonb)||jsonb_build_object('route_key',p_route_key,'target_table',v_route.target_table,'target_column',v_route.target_column,'processing_type',v_route.processing_type,'validated',true)) returning * into v_upload;
 if coalesce(v_route.processing_type,'metadata')<>'metadata' then insert into public.upload_processing_queue(upload_id,user_id,bucket,file_path,public_url,processing_type,status,metadata) values(v_upload.id,v_user,v_route.bucket,p_file_path,p_public_url,v_route.processing_type,'queued',jsonb_build_object('route_key',p_route_key)) on conflict do nothing; end if;
 if p_route_key='profile-avatar' then update public.profiles set avatar_url=p_public_url,has_avatar=true,updated_at=now() where id=v_user; elsif p_route_key='profile-banner' then update public.profiles set banner_url=p_public_url,updated_at=now() where id=v_user; end if;
 return v_upload;
end;$$;

grant execute on function public.rb_upload_snapshot(integer) to authenticated;
grant execute on function public.rb_register_upload(text,text,text,text,text,text,bigint,text,jsonb) to authenticated;

update storage.buckets b set allowed_mime_types=r.allowed_mime_types,file_size_limit=r.max_file_size_mb::bigint*1024*1024 from public.storage_bucket_routes r where r.bucket=b.id and r.is_active=true and cardinality(r.allowed_mime_types)>0;