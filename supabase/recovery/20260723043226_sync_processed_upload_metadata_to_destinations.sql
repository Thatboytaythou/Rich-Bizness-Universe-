create or replace function public.rb_sync_processed_upload_destination(p_upload_id uuid, p_result jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path='public'
as $$
declare
  v_upload public.uploads%rowtype;
  v_table text;
  v_id uuid;
  v_meta jsonb;
  v_thumb text;
  v_duration integer;
begin
  if auth.role() <> 'service_role' then raise exception 'Service role required'; end if;
  select * into v_upload from public.uploads where id=p_upload_id;
  if not found then raise exception 'Upload not found'; end if;

  v_table := nullif(v_upload.published_record->>'table','');
  v_id := nullif(v_upload.published_record->>'id','')::uuid;
  v_meta := coalesce(v_upload.metadata,'{}'::jsonb) || jsonb_build_object('processed_media',coalesce(p_result,'{}'::jsonb),'processed_at',now());
  v_thumb := nullif(p_result->>'thumbnail_url','');
  v_duration := nullif(p_result->>'duration_seconds','')::integer;

  update public.uploads
  set metadata=v_meta,
      processing_status='completed',
      processing_progress=100,
      processed_url=coalesce(nullif(p_result->>'processed_url',''),processed_url,public_url),
      thumbnail_url=coalesce(v_thumb,thumbnail_url),
      duration_seconds=coalesce(v_duration,duration_seconds),
      dimensions=coalesce(p_result->'dimensions',dimensions),
      updated_at=now()
  where id=p_upload_id;

  if v_table is null or v_id is null then
    return jsonb_build_object('synced',false,'reason','missing_destination');
  end if;

  case v_table
    when 'feed_posts' then update public.feed_posts set thumbnail_url=coalesce(v_thumb,thumbnail_url),metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('processed_media',p_result),updated_at=now() where id=v_id;
    when 'music_tracks' then update public.music_tracks set duration_seconds=coalesce(v_duration,duration_seconds),metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('processed_media',p_result),updated_at=now() where id=v_id;
    when 'podcast_episodes' then update public.podcast_episodes set thumbnail_url=coalesce(v_thumb,thumbnail_url),duration_seconds=coalesce(v_duration,duration_seconds),metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('processed_media',p_result),updated_at=now() where id=v_id;
    when 'sports_uploads' then update public.sports_uploads set thumbnail_url=coalesce(v_thumb,thumbnail_url),metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('processed_media',p_result),updated_at=now() where id=v_id;
    when 'sports_posts' then update public.sports_posts set thumbnail_url=coalesce(v_thumb,thumbnail_url),metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('processed_media',p_result),updated_at=now() where id=v_id;
    when 'game_clips' then update public.game_clips set thumbnail_url=coalesce(v_thumb,thumbnail_url),metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('processed_media',p_result),updated_at=now() where id=v_id;
    when 'products' then update public.products set metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('processed_media',p_result),updated_at=now() where id=v_id;
    when 'live_streams' then update public.live_streams set thumbnail_url=coalesce(v_thumb,thumbnail_url),metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('processed_media',p_result),updated_at=now() where id=v_id;
    when 'meta_avatars' then update public.meta_avatars set metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('processed_media',p_result),updated_at=now() where id=v_id;
    when 'meta_worlds' then update public.meta_worlds set metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('processed_media',p_result),updated_at=now() where id=v_id;
    else return jsonb_build_object('synced',false,'reason','unsupported_destination','table',v_table);
  end case;

  return jsonb_build_object('synced',true,'table',v_table,'id',v_id);
end;
$$;
revoke all on function public.rb_sync_processed_upload_destination(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.rb_sync_processed_upload_destination(uuid,jsonb) to service_role;