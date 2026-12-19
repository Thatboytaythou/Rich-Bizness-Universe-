-- Private product analytics. No changes to XP, financial records or public playback counters.
create table rb_shared_profile_private.release_playback_touch (
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  upload_id uuid not null references public.uploads(id) on delete cascade,
  on_day date not null,
  kind text not null check(kind in ('link-open','qualified-play')),
  source text not null check(source in ('following','discover','profile','share','direct')),
  primary key(viewer_id,on_day,upload_id,kind),
  check(viewer_id<>owner_id)
);
create index on rb_shared_profile_private.release_playback_touch(owner_id,on_day,upload_id);
alter table rb_shared_profile_private.release_playback_touch enable row level security;
revoke all on rb_shared_profile_private.release_playback_touch from public,anon,authenticated,service_role;

create function rb_shared_profile_private.record_release_playback(p_catalog text,p_release_id uuid,p_kind text,p_source text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare
  viewer uuid := auth.uid();
  v_owner uuid;
  v_upload uuid;
  v_upload_text text;
  v_valid jsonb;
  day_utc date := (now() at time zone 'UTC')::date;
begin
  if viewer is null or coalesce(auth.jwt()->>'is_anonymous','false') <> 'false' then
    raise exception 'Sign in required' using errcode='42501';
  end if;
  if p_kind is null or p_kind not in ('link-open','qualified-play') or p_source is null
    or p_source not in ('following','discover','profile','share','direct')
    or (p_kind='link-open' and p_source='direct') or p_release_id is null then return false; end if;

  case p_catalog
    when 'music_tracks' then select t.user_id,t.metadata->>'upload_id' into v_owner,v_upload_text from public.music_tracks t where t.id=p_release_id;
    when 'podcast_episodes' then select t.user_id,t.metadata->>'upload_id' into v_owner,v_upload_text from public.podcast_episodes t where t.id=p_release_id;
    when 'radio_stations' then select t.user_id,t.metadata->>'upload_id' into v_owner,v_upload_text from public.radio_stations t where t.id=p_release_id;
    when 'game_clips' then select t.user_id,t.metadata->>'upload_id' into v_owner,v_upload_text from public.game_clips t where t.id=p_release_id;
    else return false;
  end case;
  if v_owner is null or v_owner=viewer or rb_shared_profile_private.card(v_owner) is null
    or not exists(select 1 from public.profiles p where p.id=viewer and p.account_status='active') then return false; end if;

  if v_upload_text is null or v_upload_text !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return false; end if;
  v_upload := v_upload_text::uuid;
  v_valid := rb_shared_profile_private.playable_feature(v_owner,v_upload);
  if v_valid is null or v_valid->>'table' is distinct from p_catalog
    or v_valid->>'id' is distinct from p_release_id::text then return false; end if;

  perform pg_advisory_xact_lock(hashtextextended('rb:playback:'||viewer::text,0));
  delete from rb_shared_profile_private.release_playback_touch t where t.viewer_id=viewer and t.on_day<day_utc-35;
  if (select count(*) from rb_shared_profile_private.release_playback_touch t where t.viewer_id=viewer and t.on_day=day_utc)>=160 then return false; end if;
  insert into rb_shared_profile_private.release_playback_touch(viewer_id,owner_id,upload_id,on_day,kind,source)
  values(viewer,v_owner,v_upload,day_utc,p_kind,p_source) on conflict do nothing;
  return true;
end;
$$;

create function rb_shared_profile_private.release_playback_snapshot()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare viewer uuid := auth.uid(); day_utc date := (now() at time zone 'UTC')::date;
begin
  if viewer is null or coalesce(auth.jwt()->>'is_anonymous','false') <> 'false' then
    raise exception 'Sign in required' using errcode='42501';
  end if;
  return (
    with recent as materialized (
      select t.upload_id,t.viewer_id,t.kind,t.source
      from rb_shared_profile_private.release_playback_touch t
      where t.owner_id=viewer and t.on_day between day_utc-29 and day_utc
    ), totals as (
      select upload_id,count(distinct viewer_id) filter(where kind='link-open') as opens,
        count(distinct viewer_id) filter(where kind='qualified-play') as plays
      from recent group by upload_id
    ), available as materialized (
      select t.*,x.release from totals t cross join lateral
        (select rb_shared_profile_private.playable_feature(viewer,t.upload_id) as release offset 0) x
      where x.release is not null order by t.plays desc,t.opens desc,t.upload_id limit 20
    ), grouped as (
      select r.upload_id,r.source,count(distinct r.viewer_id) filter(where r.kind='link-open') as opens,
        count(distinct r.viewer_id) filter(where r.kind='qualified-play') as plays
      from recent r join available a using(upload_id) group by r.upload_id,r.source
    )
    select coalesce(jsonb_agg(jsonb_build_object('release',a.release,'opens',a.opens,'plays',a.plays,'sources',
      (select jsonb_agg(jsonb_build_object('source',g.source,'opens',g.opens,'plays',g.plays) order by g.plays desc,g.opens desc,g.source)
       from grouped g where g.upload_id=a.upload_id)) order by a.plays desc,a.opens desc,a.upload_id),'[]'::jsonb)
    from available a
  );
end;
$$;

create function public.rb_record_release_playback(p_catalog text,p_release_id uuid,p_kind text,p_source text)
returns boolean language sql volatile security invoker set search_path = '' as $$
  select rb_shared_profile_private.record_release_playback(p_catalog,p_release_id,p_kind,p_source)
$$;
create function public.rb_release_playback_snapshot()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select rb_shared_profile_private.release_playback_snapshot()
$$;
revoke all on function rb_shared_profile_private.record_release_playback(text,uuid,text,text),
  rb_shared_profile_private.release_playback_snapshot(),public.rb_record_release_playback(text,uuid,text,text),
  public.rb_release_playback_snapshot() from public,anon,authenticated,service_role;
grant execute on function rb_shared_profile_private.record_release_playback(text,uuid,text,text),
  rb_shared_profile_private.release_playback_snapshot(),public.rb_record_release_playback(text,uuid,text,text),
  public.rb_release_playback_snapshot() to authenticated;
notify pgrst,'reload schema';
