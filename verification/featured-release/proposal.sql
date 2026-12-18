-- Reviewed proposal only. No existing profiles or uploads are changed at install.
begin;
set local lock_timeout = '5s';

create table rb_shared_profile_private.featured_release (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  upload_id uuid not null references public.uploads(id) on delete cascade
);
create index on rb_shared_profile_private.featured_release(upload_id);
alter table rb_shared_profile_private.featured_release enable row level security;
revoke all on rb_shared_profile_private.featured_release from public, anon, authenticated, service_role;

-- Use the current catalog, not a historical receipt or a client-provided title/link.
create function rb_shared_profile_private.playable_feature(p_owner uuid,p_upload uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('id', q.id, 'table', q.catalog, 'status', 'published',
    'title', left(coalesce(nullif(trim(q.title),''),'Untitled release'),120))
  from public.uploads u
  cross join lateral (
    select t.id,'music_tracks' as catalog,t.title
    from public.music_tracks t
    where u.route_key in ('music','music-audio') and u.published_record->>'table'='music_tracks'
      and t.id=case when u.published_record->>'id' ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then (u.published_record->>'id')::uuid end
      and t.user_id=u.user_id and t.metadata->>'upload_id'=u.id::text
      and t.is_published is true and t.visibility='public'
      and coalesce(nullif(trim(t.audio_url),''),nullif(trim(t.file_url),'')) is not null
    union all
    select t.id,'podcast_episodes',t.title
    from public.podcast_episodes t
    where u.route_key in ('podcast','podcast-audio') and u.published_record->>'table'='podcast_episodes'
      and t.id=case when u.published_record->>'id' ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then (u.published_record->>'id')::uuid end
      and t.user_id=u.user_id and t.metadata->>'upload_id'=u.id::text
      and t.is_published is true and t.visibility='public'
      and coalesce(nullif(trim(t.audio_url),''),nullif(trim(t.video_url),''),nullif(trim(t.file_url),'')) is not null
    union all
    select t.id,'radio_stations',t.station_name
    from public.radio_stations t
    where u.route_key='radio-audio' and u.published_record->>'table'='radio_stations'
      and t.id=case when u.published_record->>'id' ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then (u.published_record->>'id')::uuid end
      and t.user_id=u.user_id and t.metadata->>'upload_id'=u.id::text
      and t.is_public is true and t.is_live is false and t.metadata->'recorded_show'='true'::jsonb
      and nullif(trim(t.stream_url),'') is not null
    union all
    select t.id,'game_clips',t.title
    from public.game_clips t
    where u.route_key='game-clips' and u.published_record->>'table'='game_clips'
      and t.id=case when u.published_record->>'id' ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then (u.published_record->>'id')::uuid end
      and t.user_id=u.user_id and t.metadata->>'upload_id'=u.id::text
      and nullif(trim(t.clip_url),'') is not null
  ) q
  where u.id=p_upload and u.user_id=p_owner and u.visibility='public'
    and u.metadata->>'publisher'='creator-media-v1' and u.published_record->>'status'='published'
$$;

create function rb_shared_profile_private.public_feature(p_profile_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select rb_shared_profile_private.playable_feature(f.user_id,f.upload_id)
  from rb_shared_profile_private.featured_release f
  where f.user_id=p_profile_id and rb_shared_profile_private.card(p_profile_id) is not null
$$;

create function rb_shared_profile_private.my_feature()
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is not null then jsonb_build_object('upload_id',(
    select f.upload_id from rb_shared_profile_private.featured_release f where f.user_id=auth.uid()
  )) end
$$;

create function rb_shared_profile_private.set_feature(p_upload_id uuid,p_expected_upload_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid:=auth.uid();
  v_existing uuid;
begin
  if v_owner is null then raise exception using errcode='42501',message='Rich ID required'; end if;
  perform pg_advisory_xact_lock(hashtextextended('rb:feature-release:'||v_owner::text,0));
  select f.upload_id into v_existing from rb_shared_profile_private.featured_release f where f.user_id=v_owner;
  if p_upload_id is not null and rb_shared_profile_private.playable_feature(v_owner,p_upload_id) is null then
    raise exception using errcode='42501',message='Only your published public releases can be featured';
  end if;
  if v_existing is distinct from p_upload_id then
    if v_existing is distinct from p_expected_upload_id then
      raise exception using errcode='40001',message='Featured release changed';
    end if;
    if p_upload_id is null then
      delete from rb_shared_profile_private.featured_release where user_id=v_owner;
    else
      insert into rb_shared_profile_private.featured_release(user_id,upload_id) values(v_owner,p_upload_id)
      on conflict(user_id) do update set upload_id=excluded.upload_id;
    end if;
  end if;
  return jsonb_build_object('upload_id',p_upload_id);
end
$$;

create function public.rb_profile_featured_release(p_profile_id uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select rb_shared_profile_private.public_feature(p_profile_id)
$$;
create function public.rb_my_featured_release()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select rb_shared_profile_private.my_feature()
$$;
create function public.rb_set_featured_release(p_upload_id uuid,p_expected_upload_id uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select rb_shared_profile_private.set_feature(p_upload_id,p_expected_upload_id)
$$;

revoke all on function rb_shared_profile_private.playable_feature(uuid,uuid),
 rb_shared_profile_private.public_feature(uuid),rb_shared_profile_private.my_feature(),
 rb_shared_profile_private.set_feature(uuid,uuid),public.rb_profile_featured_release(uuid),
 public.rb_my_featured_release(),public.rb_set_featured_release(uuid,uuid)
 from public,anon,authenticated,service_role;
grant execute on function rb_shared_profile_private.public_feature(uuid),public.rb_profile_featured_release(uuid) to anon,authenticated;
grant execute on function rb_shared_profile_private.my_feature(),rb_shared_profile_private.set_feature(uuid,uuid),
 public.rb_my_featured_release(),public.rb_set_featured_release(uuid,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
