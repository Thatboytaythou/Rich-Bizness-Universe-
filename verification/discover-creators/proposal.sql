-- Additive read-only discovery; the existing Profile privacy and Featured Release predicates remain authoritative.
create function rb_shared_profile_private.discover_creators(p_limit integer)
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
        and f.user_id <> viewer
        and not exists (select 1 from public.followers fr where fr.follower_id=viewer and fr.following_id=f.user_id)
      order by f.user_id,f.created_at desc,f.id desc
    ), featured as materialized (
      select f.user_id,u.created_at,f.upload_id
      from rb_shared_profile_private.featured_release f join public.uploads u on u.id=f.upload_id and u.user_id=f.user_id
      where u.created_at >= now() - interval '90 days'
        and f.user_id <> viewer
        and not exists (select 1 from public.followers fr where fr.follower_id=viewer and fr.following_id=f.user_id)
    ), authors as (
      select user_id from recent_posts union select user_id from featured
    ), public_authors as materialized (
      select a.user_id,rb_shared_profile_private.card(a.user_id) as identity
      from authors a
    ), valid_activity as materialized (
      select a.user_id,a.identity,p.post_title,p.created_at as post_at,f.created_at as release_at,
        case when f.upload_id is not null then rb_shared_profile_private.playable_feature(a.user_id,f.upload_id) end as release
      from public_authors a
      left join recent_posts p using (user_id)
      left join featured f using (user_id)
      where a.identity is not null
    ), picked as (
      select a.*,greatest(a.post_at,case when a.release is not null then a.release_at end) as latest
      from valid_activity a
      where a.post_title is not null or a.release is not null
      order by latest desc,a.user_id
      limit cap
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'profile_id',p.user_id,'display_name',p.identity->>'display_name','username',p.identity->>'username',
      'post_title',p.post_title,'release',p.release
    ) order by p.latest desc,p.user_id),'[]'::jsonb) from picked p
  );
end;
$$;

create function public.rb_feed_discover_creators(p_limit integer default 8)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select rb_shared_profile_private.discover_creators(p_limit)
$$;
revoke all on function rb_shared_profile_private.discover_creators(integer) from public,anon,authenticated,service_role;
revoke all on function public.rb_feed_discover_creators(integer) from public,anon,authenticated,service_role;
grant execute on function rb_shared_profile_private.discover_creators(integer) to authenticated;
grant execute on function public.rb_feed_discover_creators(integer) to authenticated;
notify pgrst,'reload schema';
