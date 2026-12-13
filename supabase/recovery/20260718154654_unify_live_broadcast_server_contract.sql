create table if not exists public.live_member_activity (
  id uuid primary key default gen_random_uuid(),
  stream_id uuid not null references public.live_streams(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  activity_type text not null check (activity_type in ('join','leave','reaction','chat','tip','vip','follow','share')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists live_member_activity_stream_created_idx on public.live_member_activity(stream_id,created_at desc);
create index if not exists live_chat_stream_created_idx on public.live_chat_messages(stream_id,created_at);
create index if not exists live_reactions_stream_created_idx on public.live_reactions(stream_id,created_at desc);
create unique index if not exists live_alert_subscriptions_user_creator_uidx on public.live_alert_subscriptions(user_id,creator_id) where creator_id is not null;
alter table public.live_member_activity enable row level security;
drop policy if exists live_member_activity_public_read on public.live_member_activity;
create policy live_member_activity_public_read on public.live_member_activity for select using (true);
drop policy if exists live_member_activity_own_insert on public.live_member_activity;
create policy live_member_activity_own_insert on public.live_member_activity for insert to authenticated with check (user_id=auth.uid());

create or replace function public.rb_live_snapshot(p_stream_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path=public
as $$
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
    'metrics',jsonb_build_object(
      'live_count',(select count(*) from public.live_streams where status='live'),
      'viewer_count',(select coalesce(sum(viewer_count),0) from public.live_streams where status='live'),
      'chat_count',(select coalesce(sum(total_chat_messages),0) from public.live_streams where status='live'),
      'reaction_count',(select coalesce(sum(total_reactions),0) from public.live_streams where status='live'),
      'revenue_cents',(select coalesce(sum(total_revenue_cents),0) from public.live_streams where creator_id=v_user)
    )
  ) into v_result;
  return v_result;
end;
$$;

create or replace function public.rb_live_action(p_action text,p_stream_id uuid,p_payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path=public
as $$
declare
  v_user uuid:=auth.uid();
  v_profile public.profiles%rowtype;
  v_creator uuid;
  v_active boolean;
  v_message text;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select * into v_profile from public.profiles where id=v_user;
  select creator_id into v_creator from public.live_streams where id=p_stream_id;
  if v_creator is null then raise exception 'Live room unavailable'; end if;

  if p_action='chat' then
    v_message:=trim(coalesce(p_payload->>'message',''));
    if char_length(v_message) not between 1 and 800 then raise exception 'Message must be 1 to 800 characters'; end if;
    if not exists(select 1 from public.live_streams where id=p_stream_id and status='live' and coalesce(is_chat_enabled,true)) then raise exception 'Live chat is unavailable'; end if;
    insert into public.live_chat_messages(stream_id,user_id,username,display_name,message,body,metadata)
    values(p_stream_id,v_user,v_profile.username,v_profile.display_name,v_message,v_message,jsonb_build_object('source','live-action'));
    update public.live_streams set total_chat_messages=(select count(*) from public.live_chat_messages where stream_id=p_stream_id and coalesce(is_deleted,false)=false),last_activity_at=now(),updated_at=now() where id=p_stream_id;
    insert into public.live_member_activity(stream_id,user_id,activity_type,metadata) values(p_stream_id,v_user,'chat','{}');
    return jsonb_build_object('ok',true);
  elsif p_action='reaction' then
    insert into public.live_reactions(stream_id,user_id,reaction,metadata) values(p_stream_id,v_user,left(coalesce(nullif(p_payload->>'reaction',''),'💨'),16),jsonb_build_object('source','live-action'));
    update public.live_streams set total_reactions=(select count(*) from public.live_reactions where stream_id=p_stream_id),last_activity_at=now(),updated_at=now() where id=p_stream_id;
    insert into public.live_member_activity(stream_id,user_id,activity_type,metadata) values(p_stream_id,v_user,'reaction',jsonb_build_object('reaction',coalesce(p_payload->>'reaction','💨')));
    return jsonb_build_object('ok',true);
  elsif p_action='toggle_alert' then
    select exists(select 1 from public.live_alert_subscriptions where user_id=v_user and creator_id=v_creator and coalesce(is_active,true)) into v_active;
    if v_active then
      update public.live_alert_subscriptions set is_active=false where user_id=v_user and creator_id=v_creator;
      v_active:=false;
    else
      insert into public.live_alert_subscriptions(user_id,creator_id,stream_id,alert_level,is_active)
      values(v_user,v_creator,p_stream_id,'all',true)
      on conflict (user_id,creator_id) where creator_id is not null do update set stream_id=excluded.stream_id,alert_level='all',is_active=true;
      v_active:=true;
    end if;
    return jsonb_build_object('ok',true,'active',v_active);
  elsif p_action='join' or p_action='leave' or p_action='share' then
    insert into public.live_member_activity(stream_id,user_id,activity_type,metadata) values(p_stream_id,v_user,p_action,coalesce(p_payload,'{}'::jsonb));
    return jsonb_build_object('ok',true);
  else
    raise exception 'Unsupported live action';
  end if;
end;
$$;
grant execute on function public.rb_live_snapshot(uuid) to anon,authenticated;
grant execute on function public.rb_live_action(text,uuid,jsonb) to authenticated;