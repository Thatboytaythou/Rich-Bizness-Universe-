-- Deliberate, separately approved production change. Does not rewrite existing data.
begin;
set local lock_timeout = '5s';

create schema if not exists rb_release_private;
revoke all on schema rb_release_private from public, anon, authenticated;
grant usage on schema rb_release_private to authenticated;

create or replace function rb_release_private.edit_details_v1(
 p_upload_id uuid, p_release_id uuid, p_expected_title text, p_expected_description text,
 p_title text, p_description text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_user uuid := auth.uid();
 v_upload public.uploads%rowtype;
 v_table text;
 v_old_title text;
 v_old_description text;
 v_title text := pg_catalog.btrim(p_title, E' \t\n\r');
 v_description text := nullif(pg_catalog.btrim(p_description, E' \t\n\r'),'');
begin
 if v_user is null then raise exception using errcode='42501', message='Rich ID required'; end if;
 if p_upload_id is null or p_release_id is null or v_title is null or v_title=''
    or pg_catalog.char_length(v_title)>120 or coalesce(pg_catalog.char_length(v_description),0)>1000
    or coalesce(pg_catalog.char_length(p_expected_title),0)>4096
    or coalesce(pg_catalog.char_length(p_expected_description),0)>8192
 then raise exception using errcode='22023', message='Invalid release details'; end if;

 select * into v_upload from public.uploads
  where id=p_upload_id and user_id=v_user and visibility='public'
    and metadata->>'publisher'='creator-media-v1'
  for update;
 if not found then raise exception using errcode='42501', message='Release is not editable'; end if;
 v_table := case v_upload.route_key
  when 'music' then 'music_tracks' when 'music-audio' then 'music_tracks'
  when 'podcast' then 'podcast_episodes' when 'podcast-audio' then 'podcast_episodes'
  when 'radio-audio' then 'radio_stations' when 'game-clips' then 'game_clips' end;
 if v_table is null or v_upload.published_record->>'table' is distinct from v_table
    or v_upload.published_record->>'id' is distinct from p_release_id::text
    or v_upload.published_record->>'status' is distinct from 'published'
 then raise exception using errcode='42501', message='Release is not editable'; end if;

 -- Static table names, catalog ownership, and a receipt backlink. The locks
 -- protect status and prevent two edit requests from overwriting each other.
 case v_table
  when 'music_tracks' then
   select t.title, t.description into v_old_title, v_old_description from public.music_tracks t
    where t.id=p_release_id and t.user_id=v_user and t.metadata->>'upload_id'=p_upload_id::text and t.is_published is true and t.visibility='public'
    for update;
  when 'podcast_episodes' then
   select t.title, t.description into v_old_title, v_old_description from public.podcast_episodes t
    where t.id=p_release_id and t.user_id=v_user and t.metadata->>'upload_id'=p_upload_id::text and t.is_published is true and t.visibility='public'
    for update;
  when 'radio_stations' then
   select t.station_name, t.description into v_old_title, v_old_description from public.radio_stations t
    where t.id=p_release_id and t.user_id=v_user and t.metadata->>'upload_id'=p_upload_id::text and t.is_public is true and t.is_live is false and t.metadata->'recorded_show'='true'::jsonb
    for update;
  when 'game_clips' then
   select t.title, t.caption into v_old_title, v_old_description from public.game_clips t
    where t.id=p_release_id and t.user_id=v_user and t.metadata->>'upload_id'=p_upload_id::text
    for update;
 end case;
 if not found then raise exception using errcode='42501', message='Release is not editable'; end if;

 -- An identical retry is harmless, including after a lost response.
 if v_old_title is distinct from v_title or v_old_description is distinct from v_description then
  if v_old_title is distinct from p_expected_title or v_old_description is distinct from p_expected_description
  then raise exception using errcode='40001', message='Release details changed'; end if;
  case v_table
   when 'music_tracks' then
    update public.music_tracks set title=v_title, description=v_description where id=p_release_id and user_id=v_user;
   when 'podcast_episodes' then
    update public.podcast_episodes set title=v_title, description=v_description where id=p_release_id and user_id=v_user;
   when 'radio_stations' then
    update public.radio_stations set station_name=v_title, description=v_description where id=p_release_id and user_id=v_user;
   when 'game_clips' then
    update public.game_clips set title=v_title, caption=v_description where id=p_release_id and user_id=v_user;
  end case;
  if not found then raise exception using errcode='42501', message='Release is not editable'; end if;
 end if;
 if v_upload.title is distinct from v_title or v_upload.description is distinct from v_description then
  update public.uploads set title=v_title, description=v_description where id=p_upload_id and user_id=v_user;
  if not found then raise exception using errcode='42501', message='Release is not editable'; end if;
 end if;
 return pg_catalog.jsonb_build_object('upload_id',p_upload_id,'release_id',p_release_id,'title',v_title,'description',v_description);
end
$$;

-- Expose only invoker functions in the Data API schema; the private worker
-- validates the authenticated caller even when reached directly in PostgreSQL.
create or replace function public.rb_edit_release_details_v1(
 p_upload_id uuid, p_release_id uuid, p_expected_title text, p_expected_description text,
 p_title text, p_description text
) returns jsonb language sql security invoker set search_path='' as $$
 select rb_release_private.edit_details_v1($1,$2,$3,$4,$5,$6)
$$;
create or replace function public.rb_release_edit_capability_v1()
 returns boolean language sql stable security invoker set search_path='' as $$
 select auth.uid() is not null
$$;

revoke all on function rb_release_private.edit_details_v1(uuid,uuid,text,text,text,text) from public, anon, authenticated, service_role;
revoke all on function public.rb_edit_release_details_v1(uuid,uuid,text,text,text,text) from public, anon, authenticated, service_role;
revoke all on function public.rb_release_edit_capability_v1() from public, anon, authenticated, service_role;
grant execute on function rb_release_private.edit_details_v1(uuid,uuid,text,text,text,text) to authenticated;
grant execute on function public.rb_edit_release_details_v1(uuid,uuid,text,text,text,text) to authenticated;
grant execute on function public.rb_release_edit_capability_v1() to authenticated;

notify pgrst, 'reload schema';
commit;
