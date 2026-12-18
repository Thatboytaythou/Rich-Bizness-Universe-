-- Additive, read-only lane. Existing Feed functions, grants, and tables stay untouched.
create schema if not exists rb_feed_following_private;
revoke all on schema rb_feed_following_private from public, anon, authenticated, service_role;
grant usage on schema rb_feed_following_private to authenticated;

create function rb_feed_following_private.snapshot(p_limit integer, p_post_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_limit integer := greatest(1, least(coalesce(p_limit, 100), 100));
begin
  if v_user is null or coalesce(auth.jwt()->>'is_anonymous', 'false') <> 'false' then
    raise exception 'Sign in to view Following' using errcode = '42501';
  end if;
  return (
    with eligible as not materialized (
      select f.*
      from public.followers fr
      join public.feed_posts f on f.user_id = fr.following_id
      join public.profiles p on p.id = f.user_id and coalesce(p.account_status, 'active') = 'active'
      where fr.follower_id = v_user and fr.following_id <> v_user
        and f.visibility in ('public', 'followers')
        and coalesce(f.moderation_state, 'clear') in ('clear', 'approved')
    ), latest as materialized (
      select id, created_at from eligible order by created_at desc nulls last, id desc limit v_limit
    ), exact as materialized (
      select id from eligible where id = p_post_id
    ), chosen as (
      select id from latest union select id from exact
    ), cards as materialized (
      select f.id, jsonb_build_object(
        'id', f.id, 'user_id', f.user_id, 'username', f.username, 'display_name', f.display_name,
        'title', f.title, 'body', f.body, 'created_at', f.created_at, 'section', f.section,
        'media_type', f.media_type, 'post_type', f.post_type, 'media_url', f.media_url, 'file_url', f.file_url,
        'thumbnail_url', f.thumbnail_url, 'cover_url', f.cover_url, 'is_pinned', f.is_pinned, 'is_featured', f.is_featured,
        'like_count', f.like_count, 'comment_count', f.comment_count, 'repost_count', f.repost_count, 'view_count', f.view_count,
        'following', true,
        'liked', exists (select 1 from public.feed_post_likes l where l.post_id=f.id and l.user_id=v_user),
        'saved', exists (select 1 from public.feed_post_saves s where s.post_id=f.id and s.user_id=v_user),
        'reposted', exists (select 1 from public.feed_reposts r where r.post_id=f.id and r.user_id=v_user)
      ) as card
      from chosen c join public.feed_posts f on f.id=c.id
    )
    select jsonb_build_object(
      'posts', coalesce((
        select jsonb_agg(c.card order by l.created_at desc nulls last, l.id desc) from latest l join cards c using (id)
      ), '[]'::jsonb),
      'post', (select c.card from exact e join cards c using (id)),
      'comments', coalesce((
        select jsonb_agg(jsonb_build_object('id', c.id, 'display_name', c.display_name, 'username', c.username,
          'body', c.body, 'created_at', c.created_at) order by c.created_at, c.id)
        from (
          select fc.id, fc.display_name, fc.username, fc.body, fc.created_at
          from exact e join public.feed_comments fc on fc.post_id=e.id
          order by fc.created_at desc, fc.id desc limit 100
        ) c
      ), '[]'::jsonb)
    )
  );
end;
$$;

create function public.rb_feed_following_snapshot(p_limit integer default 100, p_post_id uuid default null)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select rb_feed_following_private.snapshot(p_limit, p_post_id)
$$;
revoke all on function rb_feed_following_private.snapshot(integer,uuid) from public, anon, authenticated, service_role;
revoke all on function public.rb_feed_following_snapshot(integer,uuid) from public, anon, authenticated, service_role;
grant execute on function rb_feed_following_private.snapshot(integer,uuid) to authenticated;
grant execute on function public.rb_feed_following_snapshot(integer,uuid) to authenticated;
