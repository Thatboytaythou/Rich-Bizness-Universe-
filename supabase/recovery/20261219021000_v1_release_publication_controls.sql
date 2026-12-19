-- Apply deliberately after approval; no existing uploads or objects are modified.
begin;
set local lock_timeout = '5s';

create schema if not exists rb_release_private;
revoke all on schema rb_release_private from public, anon, authenticated;
grant usage on schema rb_release_private to authenticated;

-- Every direct catalog reader (including signed-in owners and the share-preview
-- worker) sees the same visibility. A private schema keeps the views out of REST.
do $$
declare v_table text;
begin
 foreach v_table in array array['game_clips','music_tracks','podcast_episodes','radio_stations']
 loop
  if not exists (select 1 from pg_catalog.pg_class where
    oid=to_regclass(format('public.%I',v_table)) and relrowsecurity)
  then raise exception 'Release catalog RLS is not enabled: %',v_table; end if;
  execute format($ddl$create view rb_release_private.%1$I with (security_invoker=true, security_barrier=true)
   as select * from public.%1$I where metadata->'rb_unpublished_v1' is distinct from 'true'::jsonb$ddl$,v_table);
  execute format('revoke all on rb_release_private.%I from public, anon, authenticated, service_role',v_table);
  execute format('grant select on rb_release_private.%I to authenticated',v_table);
  execute format($ddl$create policy rb_release_published_only on public.%I as restrictive for select to anon, authenticated
    using (metadata->'rb_unpublished_v1' is distinct from 'true'::jsonb)$ddl$,v_table);
 end loop;
end $$;

-- These legacy readers are SECURITY DEFINER (or used inside one), so table
-- RLS alone does not protect them. Fail transactionally on unexpected drift.
-- Only FROM/JOIN source names change: keep signatures, privileges and behavior.
do $$
declare v record; v_oid oid; v_body text; v_def text;
 v_pattern constant text := '\m(from|join)(\s+)(public\.)?(music_tracks|podcast_episodes|radio_stations|game_clips)\M';
begin
 for v in select * from (values
   ('rb_shared_profile_private.playable_feature(uuid, uuid)','f82388bcfb38f9838583533966c4a385',4),
   ('public.rb_portal_elite_snapshot()','c8c09b7eec0ccedb031f09865db23108',3),
   ('public.rb_gaming_snapshot()','2a3cb41f1a9154bde137c29cb9be3c75',1),
   ('public.rb_radio_snapshot(uuid, integer)','1027992e2536d3661df9b9de74a92aeb',6),
   ('public.rb_search_snapshot(text, text, integer)','0fa52d0293cb4b1b27d7a53c718c8446',7),
   ('public.rb_gaming_snapshot(uuid, integer, uuid)','7257a6d2c3b2e9919aea2ae5a2e6b261',1),
   ('public.rb_profile_universe_snapshot(uuid)','183611a90f5af9cd9ea59cf7149ad219',4),
   ('public.rb_portal_universe_snapshot()','0a58bc378b3d80398de6946b93f34f88',3),
   ('public.rb_media_universe_snapshot()','2c4a123a0c0e0c22013c658ff1c87029',4),
   ('public.rb_live_watch_podcast_snapshot()','f31862dd79062a7060c2caf7e02e1166',2),
   ('public.rb_music_action(text, jsonb)','994e97dcaf80197dae2fdea466923f0c',1),
   ('public.rb_podcast_action(text, jsonb)','2e82a8f4fa39c32367a7491d3d875820',1),
   ('public.rb_radio_action(text, jsonb)','e746e4b53129cb51e106007638bcc81e',1),
   ('public.rb_music_snapshot(uuid, integer)','016f15352d74e357f4b8d1f263ab36eb',4),
   ('public.rb_global_search(text, integer)','7b9a05cb0addf7b486c809bb87cb2083',3),
   ('public.rb_watch_feed(integer)','3ab72e0e164d9a76bbca11dc8406d09c',2),
   ('public.rb_podcast_snapshot(uuid, integer)','ed8aa19f1aebb247644b746222757f4f',6),
   ('rb_shared_profile_private.record_release_playback(text, uuid, text, text)','43ec6442cc07f41b0a0d9a0f2df50603',4)
 ) as exact(signature,body_checksum,reference_count)
 loop
  v_oid := to_regprocedure(v.signature);
  select prosrc into v_body from pg_catalog.pg_proc where oid=v_oid;
  if md5(v_body) is distinct from v.body_checksum
   or (select count(*) from regexp_matches(v_body,v_pattern,'gi')) <> v.reference_count
  then raise exception 'Release visibility reader drift: %',v.signature; end if;
  v_def := pg_get_functiondef(v_oid);
  execute replace(v_def,v_body,regexp_replace(v_body,v_pattern,'\1\2rb_release_private.\4','gi'));
 end loop;
end $$;

create or replace function rb_release_private.set_publication_v1(
 p_upload_id uuid, p_release_id uuid, p_publish boolean
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_user uuid := auth.uid();
 v_upload public.uploads%rowtype;
 v_table text;
 v_meta jsonb;
 v_count integer;
 v_was_hidden boolean;
begin
 if v_user is null or p_upload_id is null or p_release_id is null or p_publish is null
 then raise exception using errcode='42501', message='Release is not manageable'; end if;
 select * into v_upload from public.uploads where id=p_upload_id and user_id=v_user
  and metadata->>'publisher'='creator-media-v1' for update;
 if not found then raise exception using errcode='42501', message='Release is not manageable'; end if;
 v_table := case v_upload.route_key
  when 'music' then 'music_tracks' when 'music-audio' then 'music_tracks'
  when 'podcast' then 'podcast_episodes' when 'podcast-audio' then 'podcast_episodes'
  when 'radio-audio' then 'radio_stations' when 'game-clips' then 'game_clips' end;
 if v_table is null or v_upload.published_record->>'table' is distinct from v_table
  or v_upload.published_record->>'id' is distinct from p_release_id::text
  or v_upload.published_record->>'status' is distinct from 'published'
 then raise exception using errcode='42501', message='Release is not manageable'; end if;

 -- A pre-existing private/moderated upload must never be made public by this control.
 v_was_hidden := coalesce(v_upload.metadata->'rb_unpublished_v1'='true'::jsonb,false);
 if v_upload.visibility is distinct from (case when v_was_hidden then 'private' else 'public' end)
 then raise exception using errcode='42501', message='Release is not manageable'; end if;

 -- Apply only to creator-media receipts with a back-linked, originally public
 -- catalog row. Do not change any existing catalog publication/moderation flags.
 execute format('select metadata from public.%I where id=$1 and user_id=$2
  and metadata->>''upload_id''=$3%s for update',v_table,case v_table
   when 'music_tracks' then ' and visibility=''public'' and is_published is true'
   when 'podcast_episodes' then ' and visibility=''public'' and is_published is true'
   when 'radio_stations' then ' and is_public is true and is_live is false and metadata->''recorded_show''=''true''::jsonb'
   else '' end)
 into v_meta using p_release_id,v_user,p_upload_id::text;
 if v_meta is null or coalesce(v_meta->'rb_unpublished_v1'='true'::jsonb,false) <> v_was_hidden
 then raise exception using errcode='42501', message='Release is not manageable'; end if;

 if p_publish = v_was_hidden then
  execute format('update public.%I set metadata=$3 where id=$1 and user_id=$2',v_table)
   using p_release_id,v_user,case when p_publish then v_meta-'rb_unpublished_v1'
    else v_meta||'{"rb_unpublished_v1":true}'::jsonb end;
  get diagnostics v_count = row_count;
  if v_count <> 1 then raise exception 'Could not update release visibility'; end if;
  update public.uploads set visibility=case when p_publish then 'public' else 'private' end,
   metadata=case when p_publish then metadata-'rb_unpublished_v1'
    else metadata||'{"rb_unpublished_v1":true}'::jsonb end
   where id=p_upload_id and user_id=v_user;
  if not found then raise exception 'Could not update upload visibility'; end if;
 end if;
 return pg_catalog.jsonb_build_object('upload_id',p_upload_id,'release_id',p_release_id,'published',p_publish);
end
$$;

create or replace function public.rb_set_release_publication_v1(p_upload_id uuid,p_release_id uuid,p_publish boolean)
 returns jsonb language sql security invoker set search_path='' as $$
 select rb_release_private.set_publication_v1($1,$2,$3)
$$;
create or replace function public.rb_release_publication_capability_v1()
 returns boolean language sql stable security invoker set search_path='' as $$
 select auth.uid() is not null
$$;
revoke all on function rb_release_private.set_publication_v1(uuid,uuid,boolean) from public, anon, authenticated, service_role;
revoke all on function public.rb_set_release_publication_v1(uuid,uuid,boolean) from public, anon, authenticated, service_role;
revoke all on function public.rb_release_publication_capability_v1() from public, anon, authenticated, service_role;
grant execute on function rb_release_private.set_publication_v1(uuid,uuid,boolean) to authenticated;
grant execute on function public.rb_set_release_publication_v1(uuid,uuid,boolean) to authenticated;
grant execute on function public.rb_release_publication_capability_v1() to authenticated;

notify pgrst,'reload schema';
commit;

