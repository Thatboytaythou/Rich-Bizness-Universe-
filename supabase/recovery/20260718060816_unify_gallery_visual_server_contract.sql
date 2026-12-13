create table if not exists public.gallery_saves (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.feed_posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  collection_name text not null default 'Saved Visuals',
  created_at timestamptz not null default now(),
  unique(post_id,user_id)
);

create index if not exists gallery_saves_user_created_idx on public.gallery_saves(user_id,created_at desc);
create index if not exists gallery_saves_post_idx on public.gallery_saves(post_id);
create index if not exists feed_posts_gallery_public_idx on public.feed_posts(section,is_featured desc,created_at desc) where section='gallery' and visibility='public' and moderation_state<>'blocked';
create index if not exists feed_comments_post_created_gallery_idx on public.feed_comments(post_id,created_at);
create unique index if not exists feed_post_views_post_session_uidx on public.feed_post_views(post_id,session_id) where session_id is not null;

alter table public.gallery_saves enable row level security;
drop policy if exists gallery_saves_select_own on public.gallery_saves;
create policy gallery_saves_select_own on public.gallery_saves for select using (auth.uid()=user_id);
drop policy if exists gallery_saves_insert_own on public.gallery_saves;
create policy gallery_saves_insert_own on public.gallery_saves for insert with check (auth.uid()=user_id);
drop policy if exists gallery_saves_delete_own on public.gallery_saves;
create policy gallery_saves_delete_own on public.gallery_saves for delete using (auth.uid()=user_id);

drop function if exists public.rb_gallery_snapshot(uuid,integer);
create function public.rb_gallery_snapshot(p_active_id uuid default null,p_limit integer default 120)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  v_uid uuid:=auth.uid();
  v_limit integer:=least(greatest(coalesce(p_limit,120),1),200);
  v_rows jsonb;
  v_comments jsonb:='[]'::jsonb;
  v_liked boolean:=false;
  v_saved boolean:=false;
  v_metrics jsonb;
begin
  select coalesce(jsonb_agg(to_jsonb(x) order by x.is_featured desc,x.created_at desc),'[]'::jsonb)
  into v_rows
  from (
    select id,user_id,display_name,username,title,body,media_url,file_url,thumbnail_url,cover_url,media_type,post_type,like_count,comment_count,view_count,is_featured,created_at
    from public.feed_posts
    where section='gallery' and visibility='public' and moderation_state<>'blocked'
    order by is_featured desc,created_at desc
    limit v_limit
  ) x;

  if p_active_id is not null and exists(select 1 from public.feed_posts where id=p_active_id and section='gallery' and visibility='public' and moderation_state<>'blocked') then
    select coalesce(jsonb_agg(to_jsonb(c) order by c.created_at),'[]'::jsonb)
    into v_comments
    from (
      select id,user_id,username,display_name,body,created_at
      from public.feed_comments where post_id=p_active_id order by created_at limit 160
    ) c;
    if v_uid is not null then
      select exists(select 1 from public.feed_post_likes where post_id=p_active_id and user_id=v_uid) into v_liked;
      select exists(select 1 from public.gallery_saves where post_id=p_active_id and user_id=v_uid) into v_saved;
    end if;
  end if;

  select jsonb_build_object(
    'visuals',count(*),
    'creators',count(distinct user_id),
    'likes',coalesce(sum(like_count),0),
    'views',coalesce(sum(view_count),0),
    'images',count(*) filter(where not(coalesce(media_type,'') like 'video%' or post_type='video')),
    'videos',count(*) filter(where coalesce(media_type,'') like 'video%' or post_type='video')
  ) into v_metrics
  from public.feed_posts where section='gallery' and visibility='public' and moderation_state<>'blocked';

  return jsonb_build_object('rows',v_rows,'comments',v_comments,'liked',v_liked,'saved',v_saved,'metrics',v_metrics);
end;
$$;

grant execute on function public.rb_gallery_snapshot(uuid,integer) to anon,authenticated;

drop function if exists public.rb_gallery_action(text,jsonb);
create function public.rb_gallery_action(p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  v_uid uuid:=auth.uid();
  v_post uuid;
  v_body text;
  v_session text;
  v_profile public.profiles%rowtype;
  v_state boolean;
begin
  v_post:=nullif(p_payload->>'post_id','')::uuid;
  if v_post is null or not exists(select 1 from public.feed_posts where id=v_post and section='gallery' and visibility='public' and moderation_state<>'blocked') then raise exception 'Gallery visual not available'; end if;

  if p_action='view' then
    v_session:=left(coalesce(nullif(trim(p_payload->>'session_id'),''),coalesce(v_uid::text,'')),160);
    if v_session='' then raise exception 'Session required'; end if;
    insert into public.feed_post_views(post_id,user_id,session_id) values(v_post,v_uid,v_session) on conflict do nothing;
    update public.feed_posts set view_count=(select count(*) from public.feed_post_views where post_id=v_post),updated_at=now() where id=v_post;
    return jsonb_build_object('ok',true);
  end if;

  if v_uid is null then raise exception 'Authentication required'; end if;
  select * into v_profile from public.profiles where id=v_uid;

  if p_action='toggle_like' then
    if exists(select 1 from public.feed_post_likes where post_id=v_post and user_id=v_uid) then
      delete from public.feed_post_likes where post_id=v_post and user_id=v_uid; v_state:=false;
    else
      insert into public.feed_post_likes(post_id,user_id) values(v_post,v_uid) on conflict do nothing; v_state:=true;
    end if;
    update public.feed_posts set like_count=(select count(*) from public.feed_post_likes where post_id=v_post),updated_at=now() where id=v_post;
    return jsonb_build_object('ok',true,'liked',v_state);
  elsif p_action='toggle_save' then
    if exists(select 1 from public.gallery_saves where post_id=v_post and user_id=v_uid) then
      delete from public.gallery_saves where post_id=v_post and user_id=v_uid; v_state:=false;
    else
      insert into public.gallery_saves(post_id,user_id,collection_name) values(v_post,v_uid,left(coalesce(nullif(trim(p_payload->>'collection_name'),''),'Saved Visuals'),80)) on conflict do nothing; v_state:=true;
    end if;
    return jsonb_build_object('ok',true,'saved',v_state);
  elsif p_action='comment' then
    v_body:=trim(coalesce(p_payload->>'body',''));
    if length(v_body)<1 or length(v_body)>2000 then raise exception 'Comment must be 1 to 2000 characters'; end if;
    insert into public.feed_comments(post_id,user_id,username,display_name,body,metadata)
    values(v_post,v_uid,coalesce(v_profile.username,'member'),coalesce(v_profile.display_name,'Rich Bizness Member'),v_body,jsonb_build_object('source','gallery'));
    update public.feed_posts set comment_count=(select count(*) from public.feed_comments where post_id=v_post),updated_at=now() where id=v_post;
    return jsonb_build_object('ok',true);
  end if;
  raise exception 'Unsupported Gallery action';
end;
$$;

grant execute on function public.rb_gallery_action(text,jsonb) to anon,authenticated;

update storage.buckets set file_size_limit=314572800,allowed_mime_types=array['image/jpeg','image/png','image/webp','image/gif','image/avif','video/mp4','video/webm','video/quicktime'] where id='gallery-media';

drop policy if exists gallery_media_public_read on storage.objects;
create policy gallery_media_public_read on storage.objects for select using(bucket_id='gallery-media');
drop policy if exists gallery_media_owner_insert on storage.objects;
create policy gallery_media_owner_insert on storage.objects for insert to authenticated with check(bucket_id='gallery-media' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists gallery_media_owner_update on storage.objects;
create policy gallery_media_owner_update on storage.objects for update to authenticated using(bucket_id='gallery-media' and owner_id=auth.uid()::text) with check(bucket_id='gallery-media' and owner_id=auth.uid()::text);
drop policy if exists gallery_media_owner_delete on storage.objects;
create policy gallery_media_owner_delete on storage.objects for delete to authenticated using(bucket_id='gallery-media' and owner_id=auth.uid()::text);