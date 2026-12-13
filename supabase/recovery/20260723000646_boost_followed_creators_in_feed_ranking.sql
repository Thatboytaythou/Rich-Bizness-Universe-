create or replace function public.rb_feed_snapshot(p_section text default 'all'::text, p_limit integer default 80, p_post_id uuid default null::uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  v_user uuid := auth.uid();
  v_limit int := greatest(1, least(coalesce(p_limit,80),120));
begin
  return jsonb_build_object(
    'posts', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.is_pinned desc, x.is_featured desc, x.rank_score desc, x.created_at desc)
      from (
        select
          f.*,
          p.avatar_url,
          p.rich_level,
          p.rank_title,
          exists(select 1 from public.feed_post_likes l where l.post_id=f.id and l.user_id=v_user) as liked,
          exists(select 1 from public.feed_post_saves s where s.post_id=f.id and s.user_id=v_user) as saved,
          exists(select 1 from public.followers fo where fo.following_id=f.user_id and fo.follower_id=v_user) as following,
          exists(select 1 from public.feed_reposts r where r.post_id=f.id and r.user_id=v_user) as reposted,
          (
            coalesce((f.ranking_signals->>'score')::numeric,0)
            + coalesce(f.like_count,0)*0.4
            + coalesce(f.comment_count,0)*0.7
            + coalesce(f.repost_count,0)*1.2
            + coalesce(f.view_count,0)*0.03
            + case when v_user is not null and exists(
                select 1 from public.followers ff
                where ff.follower_id=v_user and ff.following_id=f.user_id
              ) then 12 else 0 end
            + case when f.user_id=v_user then 2 else 0 end
            + greatest(0, 6 - extract(epoch from (now()-f.created_at))/86400)::numeric
          ) as rank_score
        from public.feed_posts f
        left join public.profiles p on p.id=f.user_id
        where f.moderation_state<>'blocked'
          and (
            f.visibility='public'
            or f.user_id=v_user
            or (
              f.visibility='followers'
              and exists(select 1 from public.followers ff where ff.following_id=f.user_id and ff.follower_id=v_user)
            )
          )
          and (coalesce(p_section,'all')='all' or f.section=p_section)
        order by f.is_pinned desc, f.is_featured desc, rank_score desc, f.created_at desc
        limit v_limit
      ) x
    ), '[]'::jsonb),
    'comments', coalesce((
      select jsonb_agg(to_jsonb(c) order by c.created_at)
      from public.feed_comments c
      where p_post_id is not null and c.post_id=p_post_id
    ), '[]'::jsonb),
    'metrics', jsonb_build_object(
      'posts',(select count(*) from public.feed_posts where moderation_state<>'blocked'),
      'creators',(select count(distinct user_id) from public.feed_posts where moderation_state<>'blocked'),
      'likes',(select coalesce(sum(like_count),0) from public.feed_posts where moderation_state<>'blocked'),
      'views',(select coalesce(sum(view_count),0) from public.feed_posts where moderation_state<>'blocked')
    )
  );
end
$function$;