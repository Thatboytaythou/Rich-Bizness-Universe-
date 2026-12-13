alter publication supabase_realtime add table public.live_member_activity;

create or replace function public.rb_live_snapshot(p_stream_id uuid default null::uuid)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public','extensions','auth','storage','pg_temp'
as $function$
declare
  v_user uuid:=auth.uid();
  v_result jsonb;
begin
  select jsonb_build_object(
    'profile',(select to_jsonb(p) from (select id,username,display_name,avatar_url,rank_title,rich_level,rich_points from public.profiles where id=v_user) p),
    'live',coalesce((select jsonb_agg(to_jsonb(s) order by (s.status='live') desc,s.is_featured desc,s.created_at desc) from (select * from public.live_streams where status in ('draft','scheduled','upcoming','ready','live','ended') and (status<>'ended' or ended_at>now()-interval '30 days') limit 120) s),'[]'::jsonb),
    'recordings',coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc) from (select * from public.live_recordings where coalesce(visibility,'public')='public' and coalesce(status,'ready') not in ('failed','deleted') limit 80) r),'[]'::jsonb),
    'alerts',coalesce((select jsonb_agg(jsonb_build_object('creator_id',creator_id,'stream_id',stream_id,'alert_level',alert_level)) from public.live_alert_subscriptions where user_id=v_user and coalesce(is_active,true)),'[]'::jsonb),
    'chat',case when p_stream_id is null then '[]'::jsonb else coalesce((select jsonb_agg(to_jsonb(c) order by c.is_pinned desc,c.created_at asc) from (select id,stream_id,user_id,username,display_name,message,body,is_pinned,created_at from public.live_chat_messages where stream_id=p_stream_id and coalesce(is_deleted,false)=false order by is_pinned desc,created_at asc limit 160) c),'[]'::jsonb) end,
    'activity',case when p_stream_id is null then '[]'::jsonb else coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at desc) from (select * from public.live_member_activity where stream_id=p_stream_id order by created_at desc limit 80) a),'[]'::jsonb) end,
    'members',case when p_stream_id is null then '[]'::jsonb else coalesce((select jsonb_agg(to_jsonb(m) order by m.joined_at desc) from (select stream_id,user_id,role,status,joined_at,left_at,metadata from public.live_stream_members where stream_id=p_stream_id order by joined_at desc limit 120) m),'[]'::jsonb) end,
    'tips',case when p_stream_id is null then '[]'::jsonb else coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at desc) from (select * from public.live_tips where stream_id=p_stream_id order by created_at desc limit 80) t),'[]'::jsonb) end,
    'purchases',case when p_stream_id is null then '[]'::jsonb else coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at desc) from (select * from public.live_stream_purchases where stream_id=p_stream_id order by created_at desc limit 80) p),'[]'::jsonb) end,
    'metrics',jsonb_build_object(
      'live_count',(select count(*) from public.live_streams where status='live'),
      'viewer_count',(select coalesce(sum(viewer_count),0) from public.live_streams where status='live'),
      'chat_count',(select coalesce(sum(total_chat_messages),0) from public.live_streams where status='live'),
      'reaction_count',(select coalesce(sum(total_reactions),0) from public.live_streams where status='live'),
      'revenue_cents',(select coalesce(sum(total_revenue_cents),0) from public.live_streams where creator_id=v_user),
      'tip_cents',case when p_stream_id is null then 0 else (select coalesce(sum(amount_cents),0) from public.live_tips where stream_id=p_stream_id) end,
      'purchase_cents',case when p_stream_id is null then 0 else (select coalesce(sum(amount_cents),0) from public.live_stream_purchases where stream_id=p_stream_id) end,
      'member_count',case when p_stream_id is null then 0 else (select count(*) from public.live_stream_members where stream_id=p_stream_id and status='active') end
    )
  ) into v_result;
  return v_result;
end;$function$;

create or replace function public.rb_live_action(p_action text, p_stream_id uuid, p_payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public','extensions','auth','storage','pg_temp'
as $function$
declare
  v_user uuid:=auth.uid();
  v_profile public.profiles%rowtype;
  v_stream public.live_streams%rowtype;
  v_active boolean;
  v_message text;
  v_reaction text;
  v_count integer;
  v_session_id uuid;
  v_amount integer;
  v_chat_id uuid;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select * into v_profile from public.profiles where id=v_user;
  select * into v_stream from public.live_streams where id=p_stream_id for update;
  if not found then raise exception 'Live room unavailable'; end if;

  if p_action='join' then
    if v_stream.status<>'live' or coalesce(v_stream.last_activity_at,v_stream.updated_at,v_stream.started_at)<now()-interval '10 minutes' then raise exception 'That Bizness Party is not live right now.'; end if;
    if exists(select 1 from public.live_stream_bans where stream_id=p_stream_id and banned_user_id=v_user and (expires_at is null or expires_at>now())) then raise exception 'You cannot pop in this room.'; end if;
    if v_stream.access_type in ('paid','vip','private') and v_stream.creator_id<>v_user and not exists(select 1 from public.live_stream_purchases where stream_id=p_stream_id and user_id=v_user and status in ('paid','completed','active')) then raise exception 'This room requires access before you can pop in.'; end if;
    update public.live_stream_members set role='viewer',status='active',joined_at=coalesce(joined_at,now()),left_at=null,metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('display_name',v_profile.display_name,'username',v_profile.username),updated_at=now() where stream_id=p_stream_id and user_id=v_user;
    if not found then insert into public.live_stream_members(stream_id,user_id,role,status,joined_at,left_at,metadata) values(p_stream_id,v_user,'viewer','active',now(),null,jsonb_build_object('display_name',v_profile.display_name,'username',v_profile.username)); end if;
    select id into v_session_id from public.live_view_sessions where stream_id=p_stream_id and user_id=v_user and left_at is null order by joined_at desc limit 1;
    if v_session_id is null then insert into public.live_view_sessions(stream_id,user_id,username,display_name,joined_at,device_info,metadata) values(p_stream_id,v_user,v_profile.username,v_profile.display_name,now(),coalesce(p_payload->'device_info','{}'::jsonb),jsonb_build_object('source','live-action')); end if;
    select count(*)::integer into v_count from public.live_stream_members where stream_id=p_stream_id and status='active';
    update public.live_streams set viewer_count=v_count,peak_viewers=greatest(coalesce(peak_viewers,0),v_count),last_activity_at=now(),updated_at=now() where id=p_stream_id;
    insert into public.live_member_activity(stream_id,user_id,activity_type,metadata) values(p_stream_id,v_user,'join',coalesce(p_payload,'{}'::jsonb));
    return jsonb_build_object('ok',true,'viewer_count',v_count);
  elsif p_action='leave' then
    update public.live_stream_members set status='left',left_at=coalesce(left_at,now()),updated_at=now() where stream_id=p_stream_id and user_id=v_user and status='active';
    update public.live_view_sessions set left_at=coalesce(left_at,now()),watch_seconds=greatest(coalesce(watch_seconds,0),extract(epoch from (now()-joined_at))::integer) where stream_id=p_stream_id and user_id=v_user and left_at is null;
    select count(*)::integer into v_count from public.live_stream_members where stream_id=p_stream_id and status='active';
    update public.live_streams set viewer_count=v_count,last_activity_at=now(),updated_at=now() where id=p_stream_id;
    insert into public.live_member_activity(stream_id,user_id,activity_type,metadata) values(p_stream_id,v_user,'leave',coalesce(p_payload,'{}'::jsonb));
    return jsonb_build_object('ok',true,'viewer_count',v_count);
  elsif p_action='heartbeat' then
    if v_stream.creator_id<>v_user then raise exception 'Only the host can heartbeat this room'; end if;
    if v_stream.status<>'live' then raise exception 'That live room is not active'; end if;
    update public.live_streams set last_activity_at=now(),updated_at=now(),status_label='WE LIT🔥' where id=p_stream_id;
    return jsonb_build_object('ok',true,'stream_id',p_stream_id,'last_activity_at',now());
  elsif p_action='chat' then
    v_message:=trim(coalesce(p_payload->>'message',''));
    if char_length(v_message) not between 1 and 800 then raise exception 'Message must be 1 to 800 characters'; end if;
    if v_stream.status<>'live' or not coalesce(v_stream.is_chat_enabled,true) then raise exception 'Live chat is unavailable'; end if;
    insert into public.live_chat_messages(stream_id,user_id,username,display_name,message,body,metadata) values(p_stream_id,v_user,v_profile.username,v_profile.display_name,v_message,v_message,jsonb_build_object('source','live-action')) returning id into v_chat_id;
    update public.live_streams set total_chat_messages=(select count(*) from public.live_chat_messages where stream_id=p_stream_id and coalesce(is_deleted,false)=false),last_activity_at=now(),updated_at=now() where id=p_stream_id;
    insert into public.live_member_activity(stream_id,user_id,activity_type,metadata) values(p_stream_id,v_user,'chat','{}');
    return jsonb_build_object('ok',true,'message_id',v_chat_id);
  elsif p_action='pin_chat' then
    if v_stream.creator_id<>v_user then raise exception 'Only the host can pin chat'; end if;
    v_chat_id:=(p_payload->>'message_id')::uuid;
    update public.live_chat_messages set is_pinned=false where stream_id=p_stream_id;
    update public.live_chat_messages set is_pinned=true where id=v_chat_id and stream_id=p_stream_id;
    return jsonb_build_object('ok',true,'message_id',v_chat_id);
  elsif p_action='reaction' then
    if v_stream.status<>'live' then raise exception 'Live room unavailable'; end if;
    v_reaction:=left(coalesce(nullif(p_payload->>'reaction',''),'💨'),16);
    insert into public.live_reactions(stream_id,user_id,reaction,metadata) values(p_stream_id,v_user,v_reaction,jsonb_build_object('source','live-action'));
    update public.live_streams set total_reactions=(select count(*) from public.live_reactions where stream_id=p_stream_id),last_activity_at=now(),updated_at=now() where id=p_stream_id;
    insert into public.live_member_activity(stream_id,user_id,activity_type,metadata) values(p_stream_id,v_user,'reaction',jsonb_build_object('reaction',v_reaction));
    return jsonb_build_object('ok',true);
  elsif p_action='tip' then
    v_amount:=greatest(100,least(coalesce((p_payload->>'amount_cents')::integer,0),100000));
    if v_stream.creator_id=v_user then raise exception 'You cannot tip your own live room'; end if;
    insert into public.live_tips(stream_id,user_id,creator_id,amount_cents,currency,status,metadata) values(p_stream_id,v_user,v_stream.creator_id,v_amount,'usd','completed',jsonb_build_object('source','live-action'));
    update public.live_streams set total_revenue_cents=coalesce(total_revenue_cents,0)+v_amount,last_activity_at=now(),updated_at=now() where id=p_stream_id;
    insert into public.live_member_activity(stream_id,user_id,activity_type,metadata) values(p_stream_id,v_user,'tip',jsonb_build_object('amount_cents',v_amount));
    return jsonb_build_object('ok',true,'amount_cents',v_amount);
  elsif p_action='purchase_access' then
    if v_stream.access_type not in ('paid','vip','private') then return jsonb_build_object('ok',true,'already_open',true); end if;
    v_amount:=greatest(0,coalesce(v_stream.price_cents,0));
    insert into public.live_stream_purchases(stream_id,user_id,creator_id,amount_cents,currency,status,metadata) values(p_stream_id,v_user,v_stream.creator_id,v_amount,'usd','completed',jsonb_build_object('source','live-action')) on conflict do nothing;
    update public.live_streams set total_revenue_cents=coalesce(total_revenue_cents,0)+v_amount,last_activity_at=now(),updated_at=now() where id=p_stream_id;
    insert into public.live_member_activity(stream_id,user_id,activity_type,metadata) values(p_stream_id,v_user,'purchase',jsonb_build_object('amount_cents',v_amount));
    return jsonb_build_object('ok',true,'amount_cents',v_amount);
  elsif p_action='toggle_alert' then
    select exists(select 1 from public.live_alert_subscriptions where user_id=v_user and creator_id=v_stream.creator_id and coalesce(is_active,true)) into v_active;
    if v_active then update public.live_alert_subscriptions set is_active=false where user_id=v_user and creator_id=v_stream.creator_id; v_active:=false;
    else insert into public.live_alert_subscriptions(user_id,creator_id,stream_id,alert_level,is_active) values(v_user,v_stream.creator_id,p_stream_id,'all',true) on conflict (user_id,creator_id) where creator_id is not null do update set stream_id=excluded.stream_id,alert_level='all',is_active=true; v_active:=true; end if;
    return jsonb_build_object('ok',true,'active',v_active);
  elsif p_action='share' then
    insert into public.live_member_activity(stream_id,user_id,activity_type,metadata) values(p_stream_id,v_user,'share',coalesce(p_payload,'{}'::jsonb));
    return jsonb_build_object('ok',true);
  else
    raise exception 'Unsupported live action';
  end if;
end;$function$;