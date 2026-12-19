-- Deliberately applied after approval; no existing data changes on installation.
begin;
set local lock_timeout='5s';

create schema if not exists rb_feed_comment_private;
revoke all on schema rb_feed_comment_private from public,anon,authenticated,service_role;
grant usage on schema rb_feed_comment_private to authenticated;

create or replace function public.rb_feed_owned_comment_ids_v1(p_post_id uuid,p_ids uuid[])
 returns uuid[] language sql stable security invoker set search_path='' as $$
 select coalesce(array_agg(c.id order by c.id),array[]::uuid[])
 from public.feed_comments c
 where c.user_id=(select auth.uid()) and c.post_id=p_post_id
   and coalesce(cardinality(p_ids),0) between 1 and 200 and c.id=any(p_ids)
$$;

create or replace function rb_feed_comment_private.write_v1(
 p_action text,p_post_id uuid,p_comment_id uuid,p_expected_body text,p_body text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_user uuid := auth.uid();
 v_body text := nullif(btrim(p_body,E' \t\r\n'),'');
 v_id uuid;
 v_count integer;
begin
 if v_user is null then raise exception using errcode='42501',message='Sign in required'; end if;
 if p_action is null or p_action not in ('edit','delete') or p_post_id is null or p_comment_id is null
  or p_expected_body is null or char_length(p_expected_body)>4000
  or (p_action='edit' and (v_body is null or char_length(v_body)>2000))
  or (p_action='delete' and p_body is not null)
 then raise exception using errcode='22023',message='Invalid comment change'; end if;
 if not exists (select 1 from public.feed_comments c
  where c.id=p_comment_id and c.post_id=p_post_id and c.user_id=v_user and c.body=p_expected_body)
 then raise exception using errcode='40001',message='Comment changed or unavailable'; end if;
 if p_action='edit' then
  update public.feed_comments c set body=v_body
   where c.id=p_comment_id and c.post_id=p_post_id and c.user_id=v_user and c.body=p_expected_body
   returning c.id into v_id;
 else
  -- Serialize counter updates with the existing Feed/Gallery post update;
  -- NO KEY UPDATE is compatible with the comment insert's FK key-share lock.
  perform 1 from public.feed_posts where id=p_post_id for no key update;
  if not found then raise exception using errcode='40001',message='Comment changed or unavailable'; end if;
  delete from public.feed_comments c
   where c.id=p_comment_id and c.post_id=p_post_id and c.user_id=v_user and c.body=p_expected_body
   returning c.id into v_id;
  if v_id is not null then
   update public.feed_posts p set comment_count=(select count(*) from public.feed_comments c where c.post_id=p_post_id)
    where p.id=p_post_id returning p.comment_count into v_count;
  end if;
 end if;
 if v_id is null then raise exception using errcode='40001',message='Comment changed or unavailable'; end if;
 return jsonb_build_object('id',v_id,'action',p_action,
  'body',case when p_action='edit' then v_body end,'comment_count',v_count);
end
$$;

create or replace function public.rb_feed_manage_comment_v1(
 p_action text,p_post_id uuid,p_comment_id uuid,p_expected_body text,p_body text
) returns jsonb language sql security invoker set search_path='' as $$
 select rb_feed_comment_private.write_v1($1,$2,$3,$4,$5)
$$;

revoke all on function public.rb_feed_owned_comment_ids_v1(uuid,uuid[]) from public,anon,authenticated,service_role;
revoke all on function public.rb_feed_manage_comment_v1(text,uuid,uuid,text,text) from public,anon,authenticated,service_role;
revoke all on function rb_feed_comment_private.write_v1(text,uuid,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.rb_feed_owned_comment_ids_v1(uuid,uuid[]) to authenticated;
grant execute on function public.rb_feed_manage_comment_v1(text,uuid,uuid,text,text) to authenticated;
grant execute on function rb_feed_comment_private.write_v1(text,uuid,uuid,text,text) to authenticated;

notify pgrst,'reload schema';
commit;
