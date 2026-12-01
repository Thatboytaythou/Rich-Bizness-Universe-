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

-- Snapshot fixture columns match the actual projection rather than a mocked RPC.
alter table public.profiles add column avatar_url text,add column rank_title text,add column rich_level integer,add column rich_points integer,add column metadata jsonb default '{}',add column online_status text,add column last_seen_at timestamptz,add column updated_at timestamptz;
alter table public.live_streams add column is_featured boolean default false,add column created_at timestamptz default now(),add column viewer_count integer default 0,add column total_revenue_cents integer default 999999,add column platform_fee_cents integer default 123,add column creator_amount_cents integer default 456,add column moderation_config jsonb default '{}',add column metadata jsonb default '{}';
alter table public.live_stream_members add column role text,add column joined_at timestamptz default now(),add column left_at timestamptz,add column metadata jsonb;
alter table public.live_chat_messages add column is_pinned boolean default false,add column created_at timestamptz default now();
alter table public.live_member_activity add column created_at timestamptz default now();
alter table public.live_tips add column currency text default 'usd',add column paid_at timestamptz,add column created_at timestamptz default now();
alter table public.live_stream_purchases add column id uuid default gen_random_uuid(),add column currency text default 'usd',add column purchased_at timestamptz,add column created_at timestamptz default now();
create table public.live_alert_subscriptions(user_id uuid,creator_id uuid,stream_id uuid,alert_level text,is_active boolean);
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
  snapshot jsonb;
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
  update public.live_stream_purchases set stripe_payment_intent_id='pi_test_fixture',purchased_at=now()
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

  -- Execute the real snapshot as viewer and host with deliberately ambiguous receipts.
  insert into public.live_tips(stream_id,to_user_id,status,stripe_payment_intent_id,amount_cents,currency,paid_at) values
    (paid_room,owner_id,'paid','pi_tip_good',200,'usd',now()),
    (paid_room,owner_id,'pending','pi_tip_pending',9000,'usd',now()),
    (paid_room,owner_id,'paid','pi_tip_no_time',9000,'usd',null),
    (paid_room,owner_id,'paid','',9000,'usd',now()),
    (paid_room,owner_id,'paid','pi_tip_eur',9000,'eur',now()),
    (paid_room,owner_id,'paid','pi_tip_refunded',9000,'usd',now()),
    (paid_room,owner_id,'paid','pi_duplicate',9000,'usd',now()),
    (paid_room,owner_id,'paid','pi_duplicate',9000,'usd',now()),
    (paid_room,owner_id,'paid','pi_cross_table',9000,'usd',now());
  insert into public.live_stream_purchases(stream_id,user_id,status,stripe_payment_intent_id,amount_cents,currency,purchased_at,refunded_amount_cents) values
    (paid_room,gen_random_uuid(),'paid','pi_cross_table',9000,'usd',now(),0),
    (paid_room,gen_random_uuid(),'paid','pi_purchase_refunded',9000,'usd',now(),1),
    (paid_room,gen_random_uuid(),'paid','pi_purchase_review',9000,'usd',now(),0),
    (paid_room,gen_random_uuid(),'paid','pi_purchase_eur',9000,'eur',now(),0),
    (paid_room,gen_random_uuid(),'paid','pi_purchase_no_time',9000,'usd',null,0);
  insert into public.rb_stripe_refund_review values ('pi_tip_refunded',10),('pi_purchase_review',10);
  perform set_config('request.jwt.claim.sub',viewer_id::text,true);
  snapshot:=public.rb_live_snapshot(paid_room);
  if snapshot->'metrics'->>'revenue_cents' is distinct from '0'
     or snapshot->'metrics'->>'tip_cents' is distinct from '0'
     or snapshot->'metrics'->>'purchase_cents' is distinct from '0'
     or jsonb_array_length(snapshot->'tips')<>0
     or jsonb_array_length(snapshot->'purchases')<>1
     or (snapshot->'purchases'->0) ? 'stripe_payment_intent_id'
     or (snapshot->'purchases'->0) ? 'amount_cents'
  then raise exception 'Viewer snapshot leaked financial data or receipts'; end if;
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  snapshot:=public.rb_live_snapshot(paid_room);
  if snapshot->'metrics'->>'revenue_currency' is distinct from 'usd'
     or snapshot->'metrics'->>'revenue_cents' is distinct from '700'
     or snapshot->'metrics'->>'tip_cents' is distinct from '200'
     or snapshot->'metrics'->>'purchase_cents' is distinct from '500'
  then raise exception 'Settled USD snapshot mismatch: %', snapshot->'metrics'; end if;
  perform set_config('request.jwt.claim.sub','',true);
  snapshot:=public.rb_live_snapshot(free_room);
  if snapshot->'metrics'->>'revenue_cents' is distinct from '0'
     or exists(select 1 from jsonb_array_elements(snapshot->'live') s where s ?| array['total_revenue_cents','platform_fee_cents','creator_amount_cents','moderation_config','metadata'])
  then raise exception 'Anonymous snapshot exposed private financial fields'; end if;
  raise notice 'PASS: actual Live snapshot excludes unsettled, refunded, duplicate and non-USD receipts; viewer/anonymous privacy';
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

-- Run the actual canonical XP migration after Live tests, in the same disposable
-- fixture only. Minimal schema below exists exclusively for trigger tests.
create table public.xp_event_queue(id uuid default gen_random_uuid() primary key,user_id uuid,event_key text,section text,source_table text,source_id uuid,idempotency_key text unique,payload jsonb,status text default 'queued',error_message text,processed_at timestamptz);
create table public.xp_events(event_key text primary key,section text,is_active boolean,xp_amount integer,coins_amount integer,rich_points_amount integer);
create table public.xp_rule_bindings(source_table text,source_action text,event_key text,section text,user_column text,is_active boolean,metadata jsonb,conditions jsonb);
create table public.meta_avatars(id uuid primary key,user_id uuid,display_name text,avatar_url text,metadata jsonb,xp integer,level integer,rank text);
create table public.dm_messages(id uuid primary key,user_id uuid,message_type text);
create table public.user_avatar_loadouts(id uuid primary key,user_id uuid);
create table public.profile_view_events(id uuid primary key,user_id uuid,viewer_id uuid);
create table public.store_orders(id uuid primary key,user_id uuid,buyer_id uuid,payment_status text);
\i supabase/migrations/20261129125800_v1_canonical_xp_projection_fix.sql
create trigger fixture_dm after insert on public.dm_messages for each row execute function public.rb_queue_bound_xp_event();
create trigger fixture_avatar after insert on public.user_avatar_loadouts for each row execute function public.rb_queue_bound_xp_event();
create trigger fixture_view after insert on public.profile_view_events for each row execute function public.rb_queue_bound_xp_event();
create trigger fixture_store after update on public.store_orders for each row execute function public.rb_queue_bound_xp_event();
create trigger fixture_profile after update on public.profiles for each row execute function public.rb_queue_profile_update_xp();
create trigger fixture_meta after insert or update on public.meta_avatars for each row execute function public.rb_sync_meta_avatar_to_profile();
insert into public.xp_rule_bindings values
 ('dm_messages','insert','dm_sent','messages','user_id',true,'{}','{}'),
 ('dm_messages','insert','message_send','messages','user_id',true,'{"owner":"front-half"}','{"message_type":{"neq":"system"}}'),
 ('user_avatar_loadouts','insert','avatar_save','avatar','user_id',true,'{}','{}'),
 ('user_avatar_loadouts','insert','avatar_saved','avatar','user_id',true,'{"owner":"front-half"}','{}'),
 ('profile_view_events','insert','profile_viewed','profile','user_id',true,'{}','{"viewer_id":{"not_null":true}}'),
 ('store_orders','update','purchase_made','store','buyer_id',true,'{}','{}');
do $xp$
declare
 u constant uuid:='00000000-0000-4000-8000-000000000001';
 a constant uuid:='00000000-0000-4000-8000-0000000000b1';
 order_id uuid:=gen_random_uuid();
begin
 update public.profiles set rich_points=100,rich_level=2,rank_title='Fixture Rank',metadata='{"xp_total":1000}' where id=u;
 if exists(select 1 from public.xp_event_queue where event_key='profile_updated') then raise exception 'Internal XP projection queued profile reward'; end if;
 insert into public.dm_messages values(gen_random_uuid(),u,'text'),(gen_random_uuid(),u,'system'),(gen_random_uuid(),u,null);
 insert into public.user_avatar_loadouts values(gen_random_uuid(),u);
 insert into public.profile_view_events values(gen_random_uuid(),u,null),(gen_random_uuid(),u,u);
 insert into public.store_orders values(order_id,u,u,'pending');
 update public.store_orders set payment_status='pending' where id=order_id;
 update public.store_orders set payment_status='paid' where id=order_id;
 update public.store_orders set payment_status='paid' where id=order_id;
 if (select count(*) from public.xp_event_queue where event_key='message_send')<>1
    or exists(select 1 from public.xp_event_queue where event_key='dm_sent')
    or (select count(*) from public.xp_event_queue where event_key='avatar_saved')<>1
    or exists(select 1 from public.xp_event_queue where event_key='avatar_save')
    or (select count(*) from public.xp_event_queue where event_key='profile_viewed')<>1
    or (select count(*) from public.xp_event_queue where event_key='purchase_made')<>1
 then raise exception 'Canonical XP event selection or condition handling failed'; end if;
 insert into public.meta_avatars values(a,u,'Recovered Avatar',null,'{}',9999,99,'Wrong Rank');
 if not exists(select 1 from public.profiles where id=u and rich_points=100 and rich_level=2 and rank_title='Fixture Rank') then raise exception 'Avatar overwrote authoritative progression'; end if;
 delete from public.xp_event_queue where event_key='profile_updated';
 update public.meta_avatars set xp=8888,level=88,rank='Wrong Rank 2' where id=a;
 if exists(select 1 from public.xp_event_queue where event_key='profile_updated') then raise exception 'Avatar progression projection queued another reward'; end if;
 update public.profiles set display_name='Real Profile Edit' where id=u;
 if (select count(*) from public.xp_event_queue where event_key='profile_updated')<>1 then raise exception 'Real profile edit lost its reward'; end if;
 raise notice 'PASS: canonical XP trigger selection, conditions, paid transition, internal metadata suppression and avatar progression isolation';
end
$xp$;
