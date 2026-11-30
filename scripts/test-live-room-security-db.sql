-- Disposable PostgreSQL 17 test. No Supabase connection, payments, or real users.
\set ON_ERROR_STOP on
do $roles$
begin
  if not exists (select 1 from pg_roles where rolname='anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname='service_role') then
    create role service_role nologin;
  end if;
end
$roles$;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
create function public.rb_is_admin(integer) returns boolean language sql stable as $$ select false $$;
create table public.profiles(id uuid primary key,username text,display_name text);
create table public.live_streams (
  id uuid primary key,creator_id uuid not null,access_type text,status text not null default 'live',
  started_at timestamptz default now(),updated_at timestamptz default now(),
  last_activity_at timestamptz default now(),is_chat_enabled boolean default true,
  total_chat_messages integer default 0,total_reactions integer default 0
);
create table public.live_stream_members(stream_id uuid,user_id uuid,status text);
create table public.live_stream_bans(stream_id uuid,banned_user_id uuid,expires_at timestamptz);
create table public.vip_live_access(stream_id uuid,user_id uuid,access_status text,expires_at timestamptz);
create table public.live_stream_purchases(
  stream_id uuid,user_id uuid,status text,stripe_payment_intent_id text,
  amount_cents integer,refunded_amount_cents integer
);
create table public.live_tips(stream_id uuid,to_user_id uuid,status text,
  stripe_payment_intent_id text,amount_cents integer);
create table public.live_chat_messages (
  id uuid default gen_random_uuid() primary key,stream_id uuid,user_id uuid,
  username text,display_name text,message text,body text,metadata jsonb,
  is_deleted boolean default false
);
create table public.live_reactions(stream_id uuid,user_id uuid,reaction text,metadata jsonb);
create table public.live_member_activity(stream_id uuid,user_id uuid,activity_type text,metadata jsonb);
create table public.rb_stripe_refund_review(payment_intent_id text,refunded_cents integer);

-- Model the original broad direct table grants, then verify the new migration removes them.
grant insert,update,delete on public.live_chat_messages,public.live_reactions,public.live_stream_members to anon,authenticated,service_role;
\i supabase/migrations/20261130105700_v1_live_room_access_and_settled_metrics.sql
\i supabase/migrations/20261130110900_v1_live_authoritative_rpc_write_boundary.sql

do $tests$
declare
  owner_id constant uuid := '00000000-0000-4000-8000-000000000001';
  viewer_id constant uuid := '00000000-0000-4000-8000-000000000002';
  paid_room constant uuid := '00000000-0000-4000-8000-0000000000a1';
  free_room constant uuid := '00000000-0000-4000-8000-0000000000a2';
  vip_room constant uuid := '00000000-0000-4000-8000-0000000000a3';
  private_room constant uuid := '00000000-0000-4000-8000-0000000000a4';
  unknown_room constant uuid := '00000000-0000-4000-8000-0000000000a5';
  heartbeat_before timestamptz;
begin
  insert into public.profiles(id,username,display_name) values(viewer_id,'viewer-fixture','Fixture Viewer'),(owner_id,'owner-fixture','Fixture Owner');
  insert into public.live_streams(id,creator_id,access_type) values
    (paid_room,owner_id,'paid'),(free_room,owner_id,'free'),(vip_room,owner_id,'vip'),
    (private_room,owner_id,'private'),(unknown_room,owner_id,'unknown');
  perform set_config('request.jwt.claim.sub',viewer_id::text,true);

  -- Attendance can be forged/stale; it must not grant paid access.
  insert into public.live_stream_members(stream_id,user_id,status) values(paid_room,viewer_id,'active');
  if public.rb_live_can_access(paid_room,viewer_id) then raise exception 'Forged attendance granted paid entry'; end if;
  begin
    perform public.rb_live_action('chat',paid_room,'{"message":"forbidden"}'::jsonb);
    raise exception 'Pending viewer chat unexpectedly allowed';
  exception when others then
    if sqlerrm <> 'Room access required for chat' then raise; end if;
  end;
  begin
    perform public.rb_live_action('reaction',paid_room,'{"reaction":"💨"}'::jsonb);
    raise exception 'Pending viewer reaction unexpectedly allowed';
  exception when others then
    if sqlerrm <> 'Room access required for reactions' then raise; end if;
  end;
  insert into public.live_stream_purchases(stream_id,user_id,status,amount_cents)
    values(paid_room,viewer_id,'pending',500);
  if public.rb_live_can_access(paid_room,viewer_id) then raise exception 'Pending purchase granted entry'; end if;
  update public.live_stream_purchases set status='paid' where stream_id=paid_room;
  if public.rb_live_can_access(paid_room,viewer_id) then raise exception 'Unsigned paid receipt granted entry'; end if;
  update public.live_stream_purchases set stripe_payment_intent_id='pi_test_fixture'
    where stream_id=paid_room;
  if not public.rb_live_can_access(paid_room,viewer_id) then raise exception 'Verified receipt rejected'; end if;
  select last_activity_at into heartbeat_before from public.live_streams where id=paid_room;
  perform public.rb_live_action('chat',paid_room,'{"message":"allowed"}'::jsonb);
  perform public.rb_live_action('reaction',paid_room,'{"reaction":"💨"}'::jsonb);
  if (select count(*) from public.live_chat_messages where stream_id=paid_room)<>1 then raise exception 'Authorized chat not saved'; end if;
  if (select count(*) from public.live_reactions where stream_id=paid_room)<>1 then raise exception 'Authorized reaction not saved'; end if;
  if (select last_activity_at from public.live_streams where id=paid_room) is distinct from heartbeat_before then raise exception 'Audience refreshed host heartbeat'; end if;
  update public.live_stream_purchases set refunded_amount_cents=1 where stream_id=paid_room;
  if public.rb_live_can_access(paid_room,viewer_id) then raise exception 'Refunded receipt granted entry'; end if;
  update public.live_stream_purchases set refunded_amount_cents=0 where stream_id=paid_room;
  insert into public.rb_stripe_refund_review(payment_intent_id,refunded_cents)
    values('pi_test_fixture',1);
  if public.rb_live_can_access(paid_room,viewer_id) then raise exception 'Refund review granted entry'; end if;
  delete from public.rb_stripe_refund_review;
  if not public.rb_live_can_access(paid_room,viewer_id) then raise exception 'Settled receipt rejected after review clears'; end if;

  if not public.rb_live_can_access(free_room,viewer_id) then raise exception 'Public room unavailable'; end if;
  if public.rb_live_can_access(vip_room,viewer_id) then raise exception 'Unentitled VIP room allowed'; end if;
  if public.rb_live_can_access(private_room,viewer_id) then raise exception 'Uninvited private room allowed'; end if;
  if public.rb_live_can_access(unknown_room,viewer_id) then raise exception 'Unknown access tier fail-open'; end if;

  insert into public.vip_live_access(stream_id,user_id,access_status,expires_at)
    values(vip_room,viewer_id,'active',now()-interval '1 minute'),
          (private_room,viewer_id,'active',now()+interval '1 hour');
  if public.rb_live_can_access(vip_room,viewer_id) then raise exception 'Expired VIP allowed'; end if;
  if not public.rb_live_can_access(private_room,viewer_id) then raise exception 'Invited private room rejected'; end if;
  update public.vip_live_access set expires_at=now()+interval '1 hour' where stream_id=vip_room;
  if not public.rb_live_can_access(vip_room,viewer_id) then raise exception 'Valid VIP entitlement rejected'; end if;

  insert into public.live_stream_bans(stream_id,banned_user_id,expires_at)
    values(free_room,viewer_id,null);
  if public.rb_live_can_access(free_room,viewer_id) then raise exception 'Banned public viewer allowed'; end if;
  begin
    perform public.rb_live_action('reaction',free_room,'{"reaction":"💨"}'::jsonb);
    raise exception 'Banned viewer reacted';
  exception when others then
    if sqlerrm <> 'Room access required for reactions' then raise; end if;
  end;
  update public.live_stream_bans set expires_at=now()-interval '1 minute';
  if not public.rb_live_can_access(free_room,viewer_id) then raise exception 'Expired ban still blocks'; end if;

  -- Existing stored ownership must remain usable.
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  if not public.rb_live_can_access(paid_room,owner_id) then raise exception 'Host denied own room'; end if;
  perform set_config('request.jwt.claim.sub','',true);
  if public.rb_live_can_access(free_room,viewer_id) then raise exception 'No session granted access'; end if;
  if exists (
    select 1 from (values('live_chat_messages'),('live_reactions'),('live_stream_members')) t(name)
    where has_table_privilege('anon','public.'||t.name,'INSERT')
       or has_table_privilege('authenticated','public.'||t.name,'INSERT')
       or has_table_privilege('authenticated','public.'||t.name,'UPDATE')
       or has_table_privilege('authenticated','public.'||t.name,'DELETE')
  ) then raise exception 'Direct client Live table writes remain permitted'; end if;
  if exists (
    select 1 from (values('live_chat_messages'),('live_reactions'),('live_stream_members')) t(name)
    where not has_table_privilege('service_role','public.'||t.name,'INSERT')
       or not has_table_privilege('service_role','public.'||t.name,'UPDATE')
  ) then raise exception 'Service role Live DML accidentally revoked'; end if;
  if has_function_privilege('anon','public.rb_live_action(text,uuid,jsonb)','execute') then
    raise exception 'Anonymous mutation execute grant';
  end if;
  if has_function_privilege('authenticated','public.rb_live_can_access(uuid,uuid)','execute') then
    raise exception 'Protected helper externally callable';
  end if;
  if not has_function_privilege('authenticated','public.rb_live_action(text,uuid,jsonb)','execute') then
    raise exception 'Authenticated live action missing';
  end if;
  raise notice 'PASS: live owner, public, paid, refunds, bans, VIP, private, denied chat/reactions, host heartbeat isolation, role grants, client table write isolation';
end
$tests$;
