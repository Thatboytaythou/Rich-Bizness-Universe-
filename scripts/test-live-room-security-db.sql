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
  price_cents integer default 0,currency text default 'usd',
  started_at timestamptz default now(),updated_at timestamptz default now(),
  last_activity_at timestamptz default now(),is_chat_enabled boolean default true,
  total_chat_messages integer default 0,total_reactions integer default 0
);
create table public.live_stream_members(stream_id uuid,user_id uuid,status text);
create table public.live_stream_bans(stream_id uuid,banned_user_id uuid,expires_at timestamptz);
create table public.vip_live_access(stream_id uuid,user_id uuid,access_status text,expires_at timestamptz,access_source text default 'creator',metadata jsonb default '{}');
create table public.live_stream_purchases(
  stream_id uuid,user_id uuid,status text,stripe_payment_intent_id text,
  amount_cents integer,refunded_amount_cents integer,refunded_at timestamptz,metadata jsonb default '{}',
  unique(stream_id,user_id)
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
\i supabase/migrations/20261211235349_v1_live_authoritative_rpc_write_boundary.sql
\i verification/live-stream-permissions/vip-refund-access.sql
-- Verify the exact proposed Live stream column correction on disposable PostgreSQL.
grant select,insert,update on public.live_streams to anon,authenticated,service_role;
\i verification/live-stream-permissions/permissions.sql
set role anon;
select id,status,access_type from public.live_streams limit 0;
do $privacy_anon$
begin
  begin
    perform total_revenue_cents from public.live_streams limit 0;
    raise exception 'Anonymous finance read was permitted';
  exception when insufficient_privilege then null; end;
end $privacy_anon$;
reset role;
set role authenticated;
select id,status,access_type from public.live_streams limit 0;
do $privacy_auth$
begin
  begin
    perform creator_amount_cents from public.live_streams limit 0;
    raise exception 'Authenticated finance read was permitted';
  exception when insufficient_privilege then null; end;
  begin
    update public.live_streams set platform_fee_cents=0 where false;
    raise exception 'Authenticated finance write was permitted';
  exception when insufficient_privilege then null; end;
  update public.live_streams set status=status where false;
  raise notice 'LIVE_STREAM_COLUMN_BOUNDARY_PASS: public catalog, private finance, owner-compatible content update and service settlement grant';
end $privacy_auth$;
reset role;

do $tests$
declare
  owner_id constant uuid := '00000000-0000-4000-8000-000000000001';
  viewer_id constant uuid := '00000000-0000-4000-8000-000000000002';
  paid_room constant uuid := '00000000-0000-4000-8000-0000000000a1';
  free_room constant uuid := '00000000-0000-4000-8000-0000000000a2';
  vip_room constant uuid := '00000000-0000-4000-8000-0000000000a3';
  private_room constant uuid := '00000000-0000-4000-8000-0000000000a4';
  unknown_room constant uuid := '00000000-0000-4000-8000-0000000000a5';
  vip_receipt uuid;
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
  update public.live_stream_purchases set stripe_payment_intent_id='pi_fixture123' where stream_id=paid_room;
  if public.rb_live_can_access(paid_room,viewer_id) then raise exception 'Paid receipt without settlement timestamp granted entry'; end if;
  update public.live_stream_purchases set stripe_payment_intent_id='pi_bad_fixture',purchased_at=now() where stream_id=paid_room;
  if public.rb_live_can_access(paid_room,viewer_id) then raise exception 'Malformed Stripe payment intent granted entry'; end if;
  update public.live_stream_purchases set stripe_payment_intent_id='',purchased_at=now() where stream_id=paid_room;
  if public.rb_live_can_access(paid_room,viewer_id) then raise exception 'Empty Stripe payment intent granted entry'; end if;
  update public.live_stream_purchases set stripe_payment_intent_id='pi_fixture123',purchased_at=now()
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
    values('pi_fixture123',1);
  if public.rb_live_can_access(paid_room,viewer_id) then raise exception 'Refund review granted entry'; end if;
  delete from public.rb_stripe_refund_review;
  if not public.rb_live_can_access(paid_room,viewer_id) then raise exception 'Settled receipt rejected after review clears'; end if;
  raise notice 'LIVE_PAID_RECEIPT_PARITY_PASS: empty/malformed intent and missing settlement timestamp denied, verified payment and refund review enforced';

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
  insert into public.live_stream_purchases(stream_id,user_id,status,amount_cents,currency,purchased_at,stripe_payment_intent_id)
    values(vip_room,viewer_id,'paid',500,'usd',now(),'pi_vipfixture') returning id into vip_receipt;
  update public.vip_live_access set access_source='purchase',metadata=jsonb_build_object('purchase_id',vip_receipt) where stream_id=vip_room;
  if not public.rb_live_can_access(vip_room,viewer_id) then raise exception 'Verified VIP purchase denied'; end if;
  insert into public.rb_stripe_refund_review values('pi_vipfixture',1);
  if public.rb_live_can_access(vip_room,viewer_id) then raise exception 'Refunded VIP purchase granted access'; end if;
  delete from public.rb_stripe_refund_review where payment_intent_id='pi_vipfixture';
  update public.live_stream_purchases set refunded_amount_cents=1 where id=vip_receipt;
  if public.rb_live_can_access(vip_room,viewer_id) then raise exception 'VIP refunded receipt granted access'; end if;
  update public.live_stream_purchases set refunded_amount_cents=0 where id=vip_receipt;
  update public.vip_live_access set metadata='{}' where stream_id=vip_room;
  if public.rb_live_can_access(vip_room,viewer_id) then raise exception 'Unlinked VIP grant admitted'; end if;
  update public.vip_live_access set access_source='creator' where stream_id=vip_room;
  if not public.rb_live_can_access(vip_room,viewer_id) then raise exception 'Independent creator invitation denied'; end if;
  raise notice 'LIVE_VIP_REFUND_ACCESS_PASS: verified purchase, refund review, receipt refund, missing link and independent grant';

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
     or snapshot->'metrics'->>'revenue_cents' is distinct from '1200' -- includes separate settled VIP receipt
     or snapshot->'metrics'->>'tip_cents' is distinct from '200'
     or snapshot->'metrics'->>'purchase_cents' is distinct from '500'
  then raise exception 'Settled USD snapshot mismatch: %', snapshot->'metrics'; end if;
  -- Refunded VIP revenue must disappear from creator totals, not other room totals.
  update public.live_stream_purchases set refunded_amount_cents=500 where id=vip_receipt;
  snapshot:=public.rb_live_snapshot(paid_room);
  if snapshot->'metrics'->>'revenue_cents' is distinct from '700'
     or snapshot->'metrics'->>'tip_cents' is distinct from '200'
     or snapshot->'metrics'->>'purchase_cents' is distinct from '500'
  then raise exception 'Refunded VIP revenue isolation mismatch: %', snapshot->'metrics'; end if;
  raise notice 'LIVE_VIP_REVENUE_SCOPE_PASS: owner-wide settled revenue, room totals and refunded VIP exclusion';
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

-- Production allows just one purchase per room and user, even after a refund.
do $repeat_purchase$
declare
  viewer uuid:=gen_random_uuid();
  room uuid:=gen_random_uuid();
  reply jsonb;
  original jsonb;
  prior_status text;
begin
  perform set_config('request.jwt.claim.sub',viewer::text,true);
  insert into public.profiles(id) values(viewer);
  insert into public.live_streams(id,creator_id,access_type,price_cents) values(room,gen_random_uuid(),'vip',500);
  begin
    perform public.rb_live_action('purchase',room,'{"quoted_cents":300}');
    raise exception 'Stale displayed price accepted';
  exception when raise_exception then
    if sqlerrm not like 'The room price changed.%' then raise; end if;
  end;
  if exists(select 1 from public.live_stream_purchases where stream_id=room) then raise exception 'Stale quote created a purchase'; end if;
  reply:=public.rb_live_action('purchase',room,'{"quoted_cents":500}');
  if reply->>'requires_payment' is distinct from 'true' or reply->>'reference_id' is null
     or public.rb_live_action('purchase_access',room) is distinct from reply then
    raise exception 'Unchanged pending payment did not reuse its reference';
  end if;
  update public.live_streams set price_cents=700 where id=room;
  begin
    perform public.rb_live_action('purchase',room);
    raise exception 'Stale pending price accepted';
  exception when raise_exception then
    if sqlerrm not like 'The room changed since%' then raise; end if;
  end;
  update public.live_streams set price_cents=500 where id=room;
  update public.live_stream_purchases set stripe_payment_intent_id='pi_previous' where stream_id=room;
  foreach prior_status in array array['pending','paid','refunded','cancelled','failed'] loop
    update public.live_stream_purchases set status=prior_status where stream_id=room;
    select to_jsonb(p) into strict original from public.live_stream_purchases p where stream_id=room;
    begin
      perform public.rb_live_action('purchase',room);
      raise exception 'Ambiguous payment retried';
    exception when raise_exception then
      if sqlerrm not like 'An earlier payment needs review.%' then raise; end if;
    end;
    if (select to_jsonb(p) from public.live_stream_purchases p where stream_id=room) is distinct from original then
      raise exception 'Earlier receipt was replaced';
    end if;
  end loop;
  update public.live_stream_purchases set status='paid',purchased_at=now() where stream_id=room;
  insert into public.vip_live_access(stream_id,user_id,access_status,access_source,metadata)
    values(room,viewer,'active','purchase',jsonb_build_object('purchase_id',reply->>'reference_id'));
  if public.rb_live_action('purchase',room)->>'already_open' is distinct from 'true' then
    raise exception 'Settled active pass sent back to checkout';
  end if;
  insert into public.rb_stripe_refund_review values('pi_previous',500);
  begin
    perform public.rb_live_action('purchase',room);
    raise exception 'Refunded linked grant counted as open';
  exception when raise_exception then
    if sqlerrm not like 'An earlier payment needs review.%' then raise; end if;
  end;
  raise notice 'LIVE_CHECKOUT_REPLAY_PASS: single pending reference, stale prices barred, earlier receipts preserved, linked refunds denied';
end
$repeat_purchase$;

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

-- Complete progression fixture. All rows below are synthetic and disposable.
-- The queue/award/reconciliation functions above are loaded from the candidate
-- migration itself. Supporting historical definitions are copied verbatim from
-- the identified migrations, not stubbed to return success.
alter table public.xp_events add column cooldown_seconds integer default 0,add column daily_limit integer default 0;
alter table public.meta_avatars add column updated_at timestamptz;
create table public.user_levels(user_id uuid primary key,level integer,xp_total integer,xp_current integer,xp_next integer,rank_title text,rank_style text,rich_points integer,coins integer,trust_score integer,metadata jsonb default '{}',updated_at timestamptz);
create table public.user_xp_ledger(id uuid primary key default gen_random_uuid(),user_id uuid,event_key text,section text,xp_amount integer,coins_amount integer,rich_points_amount integer,source_table text,source_id uuid,metadata jsonb,created_at timestamptz default now());
create unique index user_xp_ledger_source_event_unique on public.user_xp_ledger(user_id,event_key,source_table,source_id) where source_id is not null;
create table public.xp_section_progress(user_id uuid,section text,xp_total bigint,level integer,current_streak integer,longest_streak integer,achievements jsonb,counters jsonb,last_event_at timestamptz,updated_at timestamptz,primary key(user_id,section));

-- Actual deployed rank function, read-only definition retrieved from pg_proc.
CREATE OR REPLACE FUNCTION public.rb_rank_for_level(p_level integer)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select case
    when coalesce(p_level,1) >= 50 then 'Rich Bizness Legend'
    when coalesce(p_level,1) >= 35 then 'Biz Legend'
    when coalesce(p_level,1) >= 25 then 'Empire Boss'
    when coalesce(p_level,1) >= 15 then 'Universe Elite'
    when coalesce(p_level,1) >= 8 then 'Smoke Cloud Star'
    when coalesce(p_level,1) >= 4 then 'Rich Playa'
    else 'Rookie Rich'
  end;
$function$;
-- 20260714012816_full_xp_runtime_and_schema_parity.sql
create or replace function public.rb_xp_snapshot(p_user_id uuid default auth.uid())
returns jsonb language sql security invoker set search_path=public as $$
select jsonb_build_object('user_id',u.user_id,'level',u.level,'xp_total',u.xp_total,'xp_current',u.xp_current,'xp_next',u.xp_next,'progress_percent',case when coalesce(u.xp_next,0)>0 then least(100,round((u.xp_current::numeric/u.xp_next::numeric)*100,1)) else 0 end,'rank_title',u.rank_title,'rank_style',u.rank_style,'rich_points',u.rich_points,'coins',u.coins,'trust_score',u.trust_score,'sections',coalesce((select jsonb_agg(jsonb_build_object('section',s.section,'xp_total',s.xp_total,'level',s.level,'current_streak',s.current_streak,'longest_streak',s.longest_streak) order by s.xp_total desc) from public.xp_section_progress s where s.user_id=u.user_id),'[]'::jsonb),'recent',coalesce((select jsonb_agg(jsonb_build_object('event_key',l.event_key,'section',l.section,'xp',l.xp_amount,'coins',l.coins_amount,'points',l.rich_points_amount,'created_at',l.created_at) order by l.created_at desc) from (select * from public.user_xp_ledger where user_id=u.user_id order by created_at desc limit 20) l),'[]'::jsonb)) from public.user_levels u where u.user_id=p_user_id and (p_user_id=auth.uid() or public.rb_is_admin(1));
$$;

grant execute on function public.rb_xp_snapshot(uuid) to authenticated;
revoke execute on function public.rb_xp_snapshot(uuid) from anon;
-- 20260714013500_enforce_xp_cooldowns_and_daily_limits.sql
create or replace function public.rb_xp_event_allowed(p_user_id uuid,p_event_key text)
returns boolean language plpgsql security invoker set search_path=public as $$
declare e public.xp_events%rowtype; v_last timestamptz; v_today int;
begin
  select * into e from public.xp_events where event_key=p_event_key and is_active=true limit 1;
  if not found then return false; end if;
  select max(created_at),count(*) filter(where created_at>=date_trunc('day',now())) into v_last,v_today from public.user_xp_ledger where user_id=p_user_id and event_key=p_event_key;
  if coalesce(e.daily_limit,0)>0 and v_today>=e.daily_limit then return false; end if;
  if coalesce(e.cooldown_seconds,0)>0 and v_last is not null and v_last>now()-make_interval(secs=>e.cooldown_seconds) then return false; end if;
  return true;
end $$;
-- 20260714014500_complete_xp_identity_sync_and_rewards.sql
create or replace function public.rb_sync_level_identity()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  update public.profiles set rich_level=new.level,rich_points=new.rich_points,rank_title=new.rank_title,metadata=coalesce(metadata,'{}')||jsonb_build_object('xp_total',new.xp_total,'xp_current',new.xp_current,'xp_next',new.xp_next,'coins',new.coins,'xp_synced_at',now()),updated_at=now() where id=new.user_id;
  update public.meta_avatars set level=new.level,xp=new.xp_total,rank=new.rank_title,metadata=coalesce(metadata,'{}')||jsonb_build_object('rich_points',new.rich_points,'coins',new.coins,'xp_current',new.xp_current,'xp_next',new.xp_next),updated_at=now() where user_id=new.user_id;
  return new;
end $$;

drop trigger if exists trg_user_levels_identity_sync on public.user_levels;
create trigger trg_user_levels_identity_sync after insert or update of level,xp_total,xp_current,xp_next,rank_title,rich_points,coins on public.user_levels for each row execute function public.rb_sync_level_identity();

insert into public.xp_events(event_key,section,is_active,xp_amount,coins_amount,rich_points_amount,cooldown_seconds,daily_limit) values
 ('message_send','messages',true,900,2,40,60,0),
 ('dm_sent','messages',true,20,1,20,0,0),
 ('avatar_saved','avatar',true,12,0,4,0,0),
 ('avatar_save','avatar',true,75,3,75,0,0),
 ('daily_tap_in','global',true,10,1,2,0,1);

do $progression$
declare
 u constant uuid:='00000000-0000-4000-8000-000000000099';
 other_user constant uuid:='00000000-0000-4000-8000-000000000002';
 old_both uuid:=gen_random_uuid();
 old_single uuid:=gen_random_uuid();
 fresh_avatar uuid:=gen_random_uuid();
 fresh_message uuid:=gen_random_uuid();
 avatar_id uuid:=gen_random_uuid();
 qid uuid;
 reply jsonb;
 historical jsonb;
 actual jsonb;
begin
 insert into public.profiles(id,username,display_name,metadata) values(u,'progress-fixture','Progress Fixture','{}');
 insert into public.meta_avatars(id,user_id,display_name,metadata,xp,level,rank) values(avatar_id,u,'Progress Fixture','{}',0,1,'Rookie Rich');
 -- Existing avatar creation can legitimately queue a profile edit. Do not
 -- mistake that initial event for a progression feedback loop.
 delete from public.xp_event_queue where user_id=u and event_key='profile_updated';
 insert into public.user_xp_ledger(user_id,event_key,section,xp_amount,coins_amount,rich_points_amount,source_table,source_id,metadata) values
   (u,'avatar_save','avatar',75,3,75,'user_avatar_loadouts',old_both,'{"historical":true}'),
   (u,'avatar_saved','avatar',12,0,4,'user_avatar_loadouts',old_both,'{"historical":true}'),
   (u,'avatar_save','avatar',75,3,75,'user_avatar_loadouts',old_single,'{"historical":true}');
 select jsonb_agg(to_jsonb(l) order by l.id) into historical from public.user_xp_ledger l where user_id=u;
 perform set_config('request.jwt.claim.sub',u::text,true);
 reply:=public.rb_reconcile_xp_identity(u);
 if reply->>'xp_total' is distinct from '162' or reply->>'rich_points' is distinct from '154' or reply->>'coins' is distinct from '6' then
   raise exception 'Reconciliation lost historical rewards: %',reply;
 end if;
 if not exists(select 1 from public.profiles where id=u and rich_points=154 and rich_level=1)
    or not exists(select 1 from public.meta_avatars where id=avatar_id and xp=162 and level=1) then
   raise exception 'Historical progression projection failed';
 end if;
 -- Replayed canonical alias must not re-award an old legacy-only source.
 insert into public.xp_event_queue(user_id,event_key,section,source_table,source_id,idempotency_key) values(u,'avatar_saved','avatar','user_avatar_loadouts',old_single,'fixture-historical-alias') returning id into qid;
 reply:=public.rb_apply_xp_queue_row(qid);
 if reply->>'reason' is distinct from 'duplicate_ignored' then raise exception 'Historical alias replay not ignored: %',reply; end if;

 insert into public.dm_messages values(fresh_message,u,'text');
 select id into strict qid from public.xp_event_queue where user_id=u and source_id=fresh_message and event_key='message_send';
 reply:=public.rb_apply_xp_queue_row(qid);
 if reply->>'ok' is distinct from 'true' or reply->>'xp' is distinct from '900' then
   raise exception 'Real queue processor failed: %, %',reply,(select error_message from public.xp_event_queue where id=qid);
 end if;
 reply:=public.rb_apply_xp_queue_row(qid);
 if reply->>'reason' is distinct from 'already_awarded' then raise exception 'Queue replay not idempotent: %',reply; end if;
 insert into public.xp_event_queue(user_id,event_key,section,source_table,source_id,idempotency_key) values(u,'dm_sent','messages','dm_messages',fresh_message,'fixture-message-alias') returning id into qid;
 reply:=public.rb_apply_xp_queue_row(qid);
 if reply->>'reason' is distinct from 'duplicate_ignored' then raise exception 'Legacy message alias re-awarded: %',reply; end if;
 insert into public.dm_messages values(gen_random_uuid(),u,'text');
 select id into strict qid from public.xp_event_queue where user_id=u and event_key='message_send' and status='queued';
 reply:=public.rb_apply_xp_queue_row(qid);
 if reply->>'reason' is distinct from 'cooldown_or_daily_limit' then raise exception 'Cooldown failed: %',reply; end if;

 insert into public.user_avatar_loadouts values(fresh_avatar,u);
 select id into strict qid from public.xp_event_queue where user_id=u and source_id=fresh_avatar and event_key='avatar_saved';
 reply:=public.rb_apply_xp_queue_row(qid);
 if reply->>'ok' is distinct from 'true' then raise exception 'Avatar queue processor failed: %',reply; end if;
 insert into public.xp_event_queue(user_id,event_key,section,source_table,source_id,idempotency_key) values(u,'avatar_save','avatar','user_avatar_loadouts',fresh_avatar,'fixture-avatar-alias') returning id into qid;
 reply:=public.rb_apply_xp_queue_row(qid);
 if reply->>'reason' is distinct from 'duplicate_ignored' then raise exception 'Legacy avatar alias re-awarded: %',reply; end if;

 reply:=public.rb_award_xp('daily_tap_in','global',null,null,999999);
 if reply->>'ok' is distinct from 'true' or reply->>'xp' is distinct from '10' then raise exception 'Server-owned direct award failed: %',reply; end if;
 reply:=public.rb_award_xp('daily_tap_in');
 if reply->>'reason' is distinct from 'cooldown_or_daily_limit' then raise exception 'Daily limit failed: %',reply; end if;
 if (select count(*) from public.user_xp_ledger where user_id=u)<>6 then raise exception 'Unexpected ledger row count'; end if;
 if not exists(select 1 from public.user_levels where user_id=u and xp_total=1084 and rich_points=200 and coins=9 and level=2 and xp_current=84 and xp_next=1000)
    or not exists(select 1 from public.profiles where id=u and rich_points=200 and rich_level=2 and metadata->>'xp_total'='1084')
    or not exists(select 1 from public.meta_avatars where id=avatar_id and xp=1084 and level=2 and metadata->>'rich_points'='200')
    or not exists(select 1 from public.xp_section_progress where user_id=u and section='messages' and xp_total=900)
    or exists(select 1 from public.xp_event_queue where user_id=u and event_key='profile_updated') then
   raise exception 'Ledger/levels/profile/avatar/section parity or feedback isolation failed';
 end if;
 select jsonb_agg(to_jsonb(l) order by l.id) into actual from public.user_xp_ledger l where user_id=u and metadata->>'historical'='true';
 if actual is distinct from historical then raise exception 'Historical ledger rows changed'; end if;

 -- Introduce projection-only drift in the disposable fixture, then reconcile.
 update public.user_levels set xp_total=9999,rich_points=9999,coins=9999 where user_id=u;
 reply:=public.rb_reconcile_xp_identity(u);
 if reply->>'xp_total' is distinct from '1084' or reply->>'rich_points' is distinct from '200' or reply->>'coins' is distinct from '9'
    or not exists(select 1 from public.profiles where id=u and rich_points=200)
    or not exists(select 1 from public.meta_avatars where id=avatar_id and xp=1084)
    or (select count(*) from public.user_xp_ledger where user_id=u)<>6
    or exists(select 1 from public.xp_event_queue where user_id=u and event_key='profile_updated') then
   raise exception 'Reconciliation failed or rewrote ledger: %',reply;
 end if;
 perform set_config('request.jwt.claim.sub',other_user::text,true);
 begin
   perform public.rb_reconcile_xp_identity(u);
   raise exception 'Cross-user reconciliation allowed';
 exception when others then
   if sqlerrm <> 'access_denied' then raise; end if;
 end;
 raise notice 'PASS: actual ledger processor, historical alias replay, cooldown, daily limit, server-owned amount, rank progression, identity projection, ledger preservation and reconciliation authorization';
end
$progression$;
