-- Additive Following snapshot. Keep the original posts, comments and grants intact.
create function rb_feed_following_private.snapshot_v2(p_limit integer, p_post_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  viewer uuid := auth.uid();
  original jsonb := rb_feed_following_private.snapshot(p_limit,p_post_id);
begin
  -- snapshot() already verifies the authenticated, non-anonymous viewer.
  return original || jsonb_build_object('releases', (
    with followed as materialized (
      select f.following_id as owner,rb_shared_profile_private.card(f.following_id) as identity
      from public.followers f
      where f.follower_id=viewer and f.following_id<>viewer
    ), visible_posts as materialized (
      select p.user_id,p.media_url,p.file_url,p.metadata->>'upload_id' as upload_id
      from jsonb_array_elements(original->'posts') a(card)
      join public.feed_posts p on p.id=(a.card->>'id')::uuid
    ), playable as (
      select u.user_id,u.id,u.created_at,f.identity,x.release
      from followed f
      join public.uploads u on u.user_id=f.owner
      cross join lateral (
        select rb_shared_profile_private.playable_feature(f.owner,u.id) as release offset 0
      ) x
      where f.identity is not null and x.release is not null
        and u.visibility='public' and u.created_at>=now()-interval '90 days' and u.created_at<=now()
        and u.route_key in ('music','music-audio','podcast','podcast-audio','radio-audio','game-clips')
        and u.metadata->>'publisher'='creator-media-v1' and u.published_record->>'status'='published'
        and not exists (select 1 from visible_posts p where p.user_id=u.user_id
          and (p.upload_id=u.id::text or (nullif(u.public_url,'') is not null
            and (p.media_url=u.public_url or p.file_url=u.public_url))))
    ), unique_releases as (
      select distinct on (release->>'table',release->>'id') *
      from playable order by release->>'table',release->>'id',created_at desc,id desc
    ), newest as (
      select * from unique_releases order by created_at desc,id desc limit 12
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'profile_id',n.user_id,'display_name',n.identity->>'display_name','username',n.identity->>'username',
      'release',n.release
    ) order by n.created_at desc,n.id desc),'[]'::jsonb) from newest n
  ));
end;
$$;

create function public.rb_feed_following_snapshot_v2(p_limit integer default 100, p_post_id uuid default null)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select rb_feed_following_private.snapshot_v2(p_limit,p_post_id)
$$;

revoke all on function rb_feed_following_private.snapshot_v2(integer,uuid),public.rb_feed_following_snapshot_v2(integer,uuid)
  from public,anon,authenticated,service_role;
grant execute on function rb_feed_following_private.snapshot_v2(integer,uuid),public.rb_feed_following_snapshot_v2(integer,uuid)
  to authenticated;
notify pgrst,'reload schema';
