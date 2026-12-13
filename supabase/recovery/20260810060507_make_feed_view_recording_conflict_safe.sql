create or replace function public.rb_feed_record_view(p_post_id uuid, p_session_id text default null::text)
returns void
language plpgsql
security definer
set search_path to 'public','extensions','auth','storage','pg_temp'
as $function$
declare
  v_user uuid := auth.uid();
  v_session text := left(coalesce(nullif(p_session_id,''), gen_random_uuid()::text),120);
begin
  if not exists(select 1 from public.feed_posts where id=p_post_id and visibility='public') then return; end if;

  insert into public.feed_post_views(post_id,user_id,session_id)
  values(p_post_id,v_user,v_session)
  on conflict do nothing;

  update public.feed_posts
  set view_count=(select count(*) from public.feed_post_views where post_id=p_post_id),updated_at=now()
  where id=p_post_id;
end;
$function$;

notify pgrst, 'reload schema';