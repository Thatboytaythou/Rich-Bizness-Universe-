-- Isolated fixture ONLY. Apply supabase/recovery/20261215042800_creator_media_publication.sql between the two sections.
create role anon;
create role authenticated;
create schema auth;
create schema storage;
create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('fixture.user_id',true),'')::uuid
$$;
create function storage.foldername(text) returns text[] language sql immutable as $$
 select string_to_array($1,'/')
$$;
grant usage on schema auth,storage to authenticated;
create table storage.buckets (id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects (bucket_id text,name text,owner_id text,metadata jsonb,archived_at timestamptz,is_delete_marker boolean,primary key(bucket_id,name));
alter table storage.objects enable row level security;
grant insert on storage.objects to authenticated;
create table public.storage_bucket_routes (
 id uuid primary key default gen_random_uuid(), route_key text unique not null,bucket text,section text,media_type text,
 target_table text,target_column text,processing_type text,max_file_size_mb int,requires_auth boolean,is_active boolean,is_public boolean,
 sort_order int,accepted_extensions text[],allowed_mime_types text[],metadata jsonb
);
insert into public.storage_bucket_routes (route_key,bucket,section,media_type,target_table,max_file_size_mb,is_active,is_public) values
 ('music','music-audio','music','audio','music_tracks',300,true,true),
 ('music-audio','music-audio','music','audio','music_tracks',300,true,true),
 ('podcast','podcast-video','podcast','video','podcast_episodes',1024,true,true),
 ('podcast-audio','podcast-audio','podcast','audio','podcast_episodes',300,false,true),
 ('game-clips','game-clips','gaming','video','game_clips',300,true,true);
create table public.profiles(id uuid primary key,username text,display_name text);
create table public.uploads (
 id uuid primary key default gen_random_uuid(),user_id uuid,route_key text,category text,section text,title text,description text,bucket text,
 file_path text,public_url text,mime_type text,file_size bigint,media_type text,visibility text,processing_status text,processing_progress int,
 metadata jsonb,published_record jsonb,unique(bucket,file_path)
);
create table public.music_tracks (
 id uuid primary key default gen_random_uuid(),user_id uuid,artist_user_id uuid,username text,display_name text,title text,description text,
 audio_url text,file_url text,visibility text,is_published boolean,metadata jsonb
);
create table public.podcast_episodes (
 id uuid primary key default gen_random_uuid(),user_id uuid,creator_id uuid,username text,display_name text,title text,description text,
 audio_url text not null,video_url text,file_url text,media_type text not null,visibility text,is_published boolean,metadata jsonb
);
create table public.radio_stations (
 id uuid primary key default gen_random_uuid(),user_id uuid,username text,display_name text,station_name text,station_tag text,description text,
 stream_url text,is_live boolean,is_public boolean,metadata jsonb
);
create table public.game_clips (
 id uuid primary key default gen_random_uuid(),user_id uuid,username text,display_name text,title text,caption text,clip_url text,metadata jsonb
);
-- APPLY MIGRATION HERE
insert into public.profiles values ('00000000-0000-0000-0000-000000000001','owner','Owner');
insert into public.radio_stations(user_id,station_name,stream_url,is_live,is_public)
values ('00000000-0000-0000-0000-000000000001','Existing live station','https://example.invalid/existing',true,true);
insert into storage.objects(bucket_id,name,owner_id,metadata)
select bucket,'00000000-0000-0000-0000-000000000001/'||route||'/00000000-0000-0000-0000-000000000099.'||ext,
       '00000000-0000-0000-0000-000000000001',jsonb_build_object('mimetype',mime,'size',100)
from (values
 ('music','music-audio','mp3','audio/mpeg'),('podcast','podcast-video','mov','video/quicktime'),
 ('podcast-audio','podcast-audio','m4a','audio/mp4'),('radio-audio','radio-audio','ogg','audio/ogg'),
 ('game-clips','game-clips','webm','video/webm')
) as media(route,bucket,ext,mime);
do $$
begin
 if has_function_privilege('anon','public.rb_publish_creator_media_v1(text,text,text,text,text,bigint)','execute')
   or has_function_privilege('anon','public.rb_creator_media_capability_v1()','execute')
   then raise exception 'Anonymous role has creator permissions'; end if;
end $$;
set role authenticated;
select set_config('fixture.user_id','00000000-0000-0000-0000-000000000001',false);

do $$
declare
 proof jsonb; again jsonb; candidate record;
 following text:='00000000-0000-0000-0000-000000000001/';
 suffix text:='/00000000-0000-0000-0000-000000000099.';
begin
 if not public.rb_creator_media_capability_v1() then raise exception 'Creator capability absent'; end if;
 for candidate in select * from (values
   ('music','music_tracks','mp3','audio/mpeg'),
   ('podcast','podcast_episodes','mov','video/quicktime'),
   ('podcast-audio','podcast_episodes','m4a','audio/mp4'),
   ('radio-audio','radio_stations','ogg','audio/ogg'),
   ('game-clips','game_clips','webm','video/webm')
 ) as t(route,destination,ext,mime) loop
   proof := public.rb_publish_creator_media_v1(candidate.route,'Title','Description',following||candidate.route||suffix||candidate.ext,candidate.mime,100);
   again := public.rb_publish_creator_media_v1(candidate.route,'Retry','Duplicate',following||candidate.route||suffix||candidate.ext,candidate.mime,100);
   if proof is distinct from again or proof->'published_record'->>'table' is distinct from candidate.destination
      or proof->'published_record'->>'status' is distinct from 'published' then raise exception 'Invalid or duplicate publication'; end if;
 end loop;
 begin
   perform public.rb_publish_creator_media_v1('music','Title','',following||'music'||suffix||'mp3','audio/mpeg',101);
   raise exception 'Unexpected acceptance';
 exception when others then
   if sqlerrm<>'Stored file could not be verified' then raise; end if;
 end;
 begin
   perform public.rb_publish_creator_media_v1('game-assets','Title','',following||'game-assets'||suffix||'zip','application/zip',100);
   raise exception 'Unexpected acceptance';
 exception when others then
   if sqlerrm<>'Unsupported creator destination' then raise; end if;
 end;
end $$;
select set_config('fixture.user_id','00000000-0000-0000-0000-000000000002',false);
do $$
begin
 begin
   perform public.rb_publish_creator_media_v1('music','Title','','00000000-0000-0000-0000-000000000001/music/00000000-0000-0000-0000-000000000099.mp3','audio/mpeg',100);
   raise exception 'Unexpected acceptance';
 exception when others then
   if sqlerrm<>'Invalid media path' then raise; end if;
 end;
end $$;
reset role;
do $$
begin
 if (select count(*) from public.uploads)<>5
 or (select count(*) from public.music_tracks)<>1
 or (select count(*) from public.game_clips)<>1
 or (select count(*) from public.podcast_episodes where media_type='audio' and video_url is null)<>1
 or (select count(*) from public.podcast_episodes where media_type='video' and video_url is not null)<>1
 or not exists (select 1 from public.radio_stations where is_live and stream_url='https://example.invalid/existing')
 or not exists (select 1 from public.radio_stations where station_tag='Recorded show' and not is_live and is_public)
 or not exists (select 1 from public.uploads where section='gaming' and
       public_url like 'https://xfsrqomsiulswbalgknx.supabase.co/storage/v1/object/public/game-clips/%')
 then raise exception 'Destination, host, or existing-station preservation failed'; end if;
end $$;
