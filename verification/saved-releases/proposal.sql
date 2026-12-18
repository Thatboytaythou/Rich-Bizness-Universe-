-- Private account bookmarks; only currently playable public releases are returned.
create table rb_shared_profile_private.saved_release (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  upload_id uuid not null references public.uploads(id) on delete cascade,
  creator_id uuid not null references public.profiles(id) on delete cascade,
  catalog text not null check (catalog in ('music_tracks','podcast_episodes','radio_stations','game_clips')),
  release_id uuid not null,
  saved_at timestamptz not null default now(),
  primary key (owner_id,catalog,release_id)
);
alter table rb_shared_profile_private.saved_release enable row level security;
revoke all on rb_shared_profile_private.saved_release from public,anon,authenticated,service_role;
create index on rb_shared_profile_private.saved_release(owner_id,saved_at desc);
create index on rb_shared_profile_private.saved_release(upload_id);
create index on rb_shared_profile_private.saved_release(creator_id);

create function rb_shared_profile_private.saved_releases(p_creator_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare viewer uuid := auth.uid();
begin
  if viewer is null or coalesce(auth.jwt()->>'is_anonymous','false') <> 'false' then
    raise exception 'Sign in to view saved releases' using errcode='42501';
  end if;
  return (
    select coalesce(jsonb_agg(q.release || jsonb_build_object('creator_id',q.creator_id)
      order by q.saved_at desc,q.catalog,q.release_id),'[]'::jsonb)
    from (
      select s.creator_id,s.saved_at,s.catalog,s.release_id,p.release
      from rb_shared_profile_private.saved_release s
      cross join lateral (
        select case when rb_shared_profile_private.card(s.creator_id) is not null
          then rb_shared_profile_private.playable_feature(s.creator_id,s.upload_id) end as release offset 0
      ) p
      where s.owner_id=viewer and (p_creator_id is null or s.creator_id=p_creator_id)
        and p.release->>'id'=s.release_id::text and p.release->>'table'=s.catalog
      order by s.saved_at desc,s.catalog,s.release_id limit 100
    ) q
  );
end
$$;

create function rb_shared_profile_private.set_saved_release(p_creator_id uuid,p_catalog text,p_release_id uuid,p_saved boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  viewer uuid := auth.uid();
  source_upload uuid;
begin
  if viewer is null or coalesce(auth.jwt()->>'is_anonymous','false') <> 'false' then
    raise exception 'Sign in to save releases' using errcode='42501';
  end if;
  if p_creator_id is null or p_release_id is null or p_saved is null or p_catalog is null
    or p_catalog not in ('music_tracks','podcast_episodes','radio_stations','game_clips') then
    raise exception 'Invalid release' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('rb:saved-release:' || viewer::text || ':' || p_catalog || ':' || p_release_id::text,0));
  if not p_saved then
    delete from rb_shared_profile_private.saved_release
      where owner_id=viewer and catalog=p_catalog and release_id=p_release_id and creator_id=p_creator_id;
    return false;
  end if;
  if rb_shared_profile_private.card(p_creator_id) is null then
    raise exception 'This release is no longer public' using errcode='42501';
  end if;
  select u.id into source_upload
  from public.uploads u
  cross join lateral (
    select rb_shared_profile_private.playable_feature(p_creator_id,u.id) as release offset 0
  ) p
  where u.user_id=p_creator_id and u.visibility='public'
    and u.published_record->>'table'=p_catalog and lower(u.published_record->>'id')=p_release_id::text
    and p.release->>'id'=p_release_id::text and p.release->>'table'=p_catalog
  order by u.id limit 1;
  if source_upload is null then
    raise exception 'This release is no longer available' using errcode='42501';
  end if;
  insert into rb_shared_profile_private.saved_release(owner_id,upload_id,creator_id,catalog,release_id)
    values(viewer,source_upload,p_creator_id,p_catalog,p_release_id)
  on conflict(owner_id,catalog,release_id) do update set
    upload_id=excluded.upload_id,creator_id=excluded.creator_id
    where saved_release.upload_id is distinct from excluded.upload_id
       or saved_release.creator_id is distinct from excluded.creator_id;
  return true;
end
$$;

create function public.rb_saved_releases(p_creator_id uuid default null)
returns jsonb language sql stable security invoker set search_path='' as $$
  select rb_shared_profile_private.saved_releases(p_creator_id)
$$;
create function public.rb_set_saved_release(p_creator_id uuid,p_catalog text,p_release_id uuid,p_saved boolean)
returns boolean language sql security invoker set search_path='' as $$
  select rb_shared_profile_private.set_saved_release(p_creator_id,p_catalog,p_release_id,p_saved)
$$;

revoke all on function rb_shared_profile_private.saved_releases(uuid),public.rb_saved_releases(uuid),
 rb_shared_profile_private.set_saved_release(uuid,text,uuid,boolean),public.rb_set_saved_release(uuid,text,uuid,boolean)
 from public,anon,authenticated,service_role;
grant execute on function rb_shared_profile_private.saved_releases(uuid),public.rb_saved_releases(uuid),
 rb_shared_profile_private.set_saved_release(uuid,text,uuid,boolean),public.rb_set_saved_release(uuid,text,uuid,boolean)
 to authenticated;
notify pgrst,'reload schema';
