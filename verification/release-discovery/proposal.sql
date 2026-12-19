-- Additive v2: the older client and endpoint remain compatible during deployment.
create function rb_shared_profile_private.discover_creators_v2(p_limit integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  viewer uuid := auth.uid();
  cap integer := greatest(1,least(coalesce(p_limit,8),12));
begin
  if viewer is null or coalesce(auth.jwt()->>'is_anonymous','false') <> 'false' then
    raise exception 'Sign in to discover creators' using errcode='42501';
  end if;
  return (
    with recent_posts as materialized (
      select distinct on (f.user_id) f.user_id,f.created_at,
        left(coalesce(nullif(trim(f.title),''),nullif(trim(f.body),''),'Public media post'),120) as post_title
      from public.feed_posts f
      where f.visibility='public'
        and coalesce(f.moderation_state,'clear') in ('clear','approved')
        and f.created_at >= now() - interval '90 days'
      order by f.user_id,f.created_at desc,f.id desc
    ), recent_uploads as not materialized (
      select u.id,u.user_id,u.created_at
      from public.uploads u
      where u.visibility='public' and u.created_at >= now() - interval '90 days'
        and u.metadata->>'publisher'='creator-media-v1' and u.published_record->>'status'='published'
        and u.route_key in ('music','music-audio','podcast','podcast-audio','radio-audio','game-clips')
    ), authors as (
      select user_id from recent_posts union select user_id from recent_uploads
    ), identities as materialized (
      select a.user_id,rb_shared_profile_private.card(a.user_id) as identity
      from authors a
      where a.user_id <> viewer
        and not exists (select 1 from public.followers fr where fr.follower_id=viewer and fr.following_id=a.user_id)
    ), activity as (
      select a.user_id,a.identity,p.post_title,r.release as latest_release,
        greatest(p.created_at,r.created_at) as latest_at
      from identities a
      left join recent_posts p using(user_id)
      left join lateral (
        select u.created_at,x.release
        from recent_uploads u
        cross join lateral (
          select rb_shared_profile_private.playable_feature(a.user_id,u.id) as release offset 0
        ) x
        where u.user_id=a.user_id and x.release is not null
        order by u.created_at desc,u.id desc limit 1
      ) r on true
      where a.identity is not null and (p.post_title is not null or r.release is not null)
    ), picked as materialized (
      select * from activity order by latest_at desc,user_id limit cap
    ), display as (
      select p.*,f.featured
      from picked p
      cross join lateral (select rb_shared_profile_private.public_feature(p.user_id) as featured offset 0) f
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'profile_id',d.user_id,'display_name',d.identity->>'display_name','username',d.identity->>'username',
      'post_title',d.post_title,'release',coalesce(d.featured,d.latest_release),
      'release_kind',case when d.featured is not null then 'featured' when d.latest_release is not null then 'latest' end
    ) order by d.latest_at desc,d.user_id),'[]'::jsonb) from display d
  );
end;
$$;

create function public.rb_feed_discover_creators_v2(p_limit integer default 8)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select rb_shared_profile_private.discover_creators_v2(p_limit)
$$;

revoke all on function rb_shared_profile_private.discover_creators_v2(integer),public.rb_feed_discover_creators_v2(integer)
  from public,anon,authenticated,service_role;
grant execute on function rb_shared_profile_private.discover_creators_v2(integer),public.rb_feed_discover_creators_v2(integer)
  to authenticated;
notify pgrst,'reload schema';
