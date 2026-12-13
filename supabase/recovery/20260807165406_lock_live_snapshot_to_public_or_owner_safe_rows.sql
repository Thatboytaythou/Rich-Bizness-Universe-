create or replace function public.rb_live_snapshot(p_stream_id uuid default null::uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid:=auth.uid();
  v_result jsonb;
begin
  select jsonb_build_object(
    'profile',(select to_jsonb(p) from (select id,username,display_name,avatar_url,rank_title,rich_level,rich_points from public.profiles where id=v_user) p),
    'live',coalesce((
      select jsonb_agg(to_jsonb(s) order by (s.status='live') desc,s.is_featured desc,s.created_at desc)
      from (
        select *
        from public.live_streams
        where status in ('draft','scheduled','upcoming','ready','live')
          and (
            creator_id = v_user
            or (
              status = 'live'
              and coalesce(access_type,'free') in ('free','public')
            )
          )
        order by (creator_id = v_user) desc,(status='live') desc,is_featured desc,created_at desc
        limit 120
      ) s
    ),'[]'::jsonb),
    'recordings','[]'::jsonb,
    'alerts',coalesce((select jsonb_agg(jsonb_build_object('creator_id',creator_id,'stream_id',stream_id,'alert_level',alert_level)) from public.live_alert_subscriptions where user_id=v_user and coalesce(is_active,true)),'[]'::jsonb),
    'chat',case when p_stream_id is null then '[]'::jsonb else coalesce((select jsonb_agg(to_jsonb(c) order by c.is_pinned desc,c.created_at asc) from (select id,stream_id,user_id,username,display_name,message,body,is_pinned,created_at from public.live_chat_messages where stream_id=p_stream_id and coalesce(is_deleted,false)=false order by is_pinned desc,created_at asc limit 160) c),'[]'::jsonb) end,
    'activity',case when p_stream_id is null then '[]'::jsonb else coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at desc) from (select * from public.live_member_activity where stream_id=p_stream_id order by created_at desc limit 80) a),'[]'::jsonb) end,
    'members',case when p_stream_id is null then '[]'::jsonb else coalesce((select jsonb_agg(to_jsonb(m) order by m.joined_at desc) from (select stream_id,user_id,role,status,joined_at,left_at,metadata from public.live_stream_members where stream_id=p_stream_id order by joined_at desc limit 120) m),'[]'::jsonb) end,
    'tips',case when p_stream_id is null then '[]'::jsonb else coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at desc) from (select * from public.live_tips where stream_id=p_stream_id order by created_at desc limit 80) t),'[]'::jsonb) end,
    'purchases',case when p_stream_id is null then '[]'::jsonb else coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at desc) from (select * from public.live_stream_purchases where stream_id=p_stream_id order by created_at desc limit 80) p),'[]'::jsonb) end,
    'metrics',jsonb_build_object(
      'live_count',(select count(*) from public.live_streams where status='live' and (creator_id=v_user or coalesce(access_type,'free') in ('free','public'))),
      'viewer_count',(select coalesce(sum(viewer_count),0) from public.live_streams where status='live' and (creator_id=v_user or coalesce(access_type,'free') in ('free','public'))),
      'chat_count',(select coalesce(sum(total_chat_messages),0) from public.live_streams where status='live' and (creator_id=v_user or coalesce(access_type,'free') in ('free','public'))),
      'reaction_count',(select coalesce(sum(total_reactions),0) from public.live_streams where status='live' and (creator_id=v_user or coalesce(access_type,'free') in ('free','public'))),
      'revenue_cents',(select coalesce(sum(total_revenue_cents),0) from public.live_streams where creator_id=v_user),
      'tip_cents',case when p_stream_id is null then 0 else (select coalesce(sum(amount_cents),0) from public.live_tips where stream_id=p_stream_id) end,
      'purchase_cents',case when p_stream_id is null then 0 else (select coalesce(sum(amount_cents),0) from public.live_stream_purchases where stream_id=p_stream_id) end,
      'member_count',case when p_stream_id is null then 0 else (select count(*) from public.live_stream_members where stream_id=p_stream_id and status='active') end
    )
  ) into v_result;
  return v_result;
end;
$$;

grant execute on function public.rb_live_snapshot(uuid) to anon, authenticated, service_role;