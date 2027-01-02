\set ON_ERROR_STOP on
-- Disposable isolated database. Simulated Stripe event payloads, never live charges.
do $$begin
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
 if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin; end if;
end$$;
create schema auth;
create function auth.role() returns text language sql stable as $$select 'service_role'::text$$;
create schema storage;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit integer,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text,primary key(bucket_id,name));
alter table storage.objects enable row level security;
create table public.profiles(id uuid primary key);
create table public.products(id uuid primary key,is_digital boolean,inventory_count integer,quantity integer,sales_count integer,updated_at timestamptz,avatar_item_key text,price_cents integer);
create table public.store_orders(id uuid primary key,buyer_id uuid,seller_id uuid,product_id uuid,quantity integer,fulfillment_type text,currency text,amount_total integer,metadata jsonb,payment_status text,order_status text,product_name text,stripe_checkout_session_id text,stripe_payment_intent_id text,platform_fee_cents integer,seller_amount_cents integer,paid_at timestamptz,created_at timestamptz default now(),updated_at timestamptz);
create table public.rb_stripe_refund_review(payment_intent_id text primary key,charge_id text,amount_cents integer,refunded_cents integer,currency text,event_id text,review_status text,updated_at timestamptz);
create table public.api_webhook_events(provider text,event_id text,event_type text,status text,payload jsonb,error_message text,updated_at timestamptz,processed_at timestamptz,primary key(provider,event_id));
create table public.user_product_unlocks(id uuid primary key default gen_random_uuid(),user_id uuid,product_id uuid,order_id uuid,metadata jsonb,unlocked_at timestamptz,expires_at timestamptz,unique(user_id,product_id));
create table public.avatar_inventory(user_id uuid,item_key text,equipped boolean,primary key(user_id,item_key));
create table public.creator_available_balances(artist_user_id uuid primary key,earned_cents integer,pending_cents integer,available_cents integer,currency text,updated_at timestamptz);
create table public.rich_notifications(user_id uuid,actor_id uuid,type text,title text,body text,target_table text,target_type text,target_id uuid,target_url text,emoji text,priority text,metadata jsonb);
create table public.live_tips(stripe_payment_intent_id text);
create table public.live_stream_purchases(stripe_payment_intent_id text);
\ir ../supabase/migrations/20261128011207_v1_profile_authority_full_store_refund.sql
\ir ../supabase/migrations/20261213160500_v1_store_private_downloads.sql
\ir ../supabase/migrations/20261213190200_v1_store_wallpaper_tax_receipts.sql
insert into public.products values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true,99,99,0,now(),null,299);
insert into public.rb_store_private_download_files values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Money-Road-Wallpaper-Pack.zip');
insert into storage.objects values('rb-store-private-downloads','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/Money-Road-Wallpaper-Pack.zip');
insert into public.store_orders(id,buyer_id,seller_id,product_id,quantity,fulfillment_type,currency,amount_total,metadata,payment_status,order_status,product_name)
values('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333333','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',1,'digital','usd',299,'{"checkout_key":"rb-store-v2:11111111-1111-4111-8111-111111111111:22222222-2222-4222-8222-222222222222"}','pending','processing','Money Road Wallpaper Pack');
do $$declare
 buyer uuid:='11111111-1111-4111-8111-111111111111';
 other_buyer uuid:='44444444-4444-4444-8444-444444444444';
 ord uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 event jsonb:='{"id":"evt_wallpaper_fixture","type":"checkout.session.completed","livemode":true,"data":{"object":{"id":"cs_live_wallpaper_fixture","livemode":true,"mode":"payment","status":"complete","payment_status":"paid","currency":"usd","automatic_tax":{"enabled":true,"status":"complete"},"total_details":{"amount_shipping":0,"amount_discount":0,"amount_tax":21},"amount_subtotal":299,"amount_total":320,"payment_intent":"pi_wallpaper_fixture","client_reference_id":"11111111-1111-4111-8111-111111111111","metadata":{"checkout_key":"rb-store-v2:11111111-1111-4111-8111-111111111111:22222222-2222-4222-8222-222222222222","buyer_id":"11111111-1111-4111-8111-111111111111","rb_store_tax":"wallpaper-exclusive-v1","rb_store_tax_product":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"}}}}';
 outcome jsonb;
begin
 if has_function_privilege('anon','public.rb_store_resolve_private_download(uuid,uuid)','execute') or has_function_privilege('authenticated','public.rb_store_resolve_private_download(uuid,uuid)','execute') or not has_function_privilege('service_role','public.rb_store_resolve_private_download(uuid,uuid)','execute') then raise exception 'download resolver ACL'; end if;
 if public.rb_store_resolve_private_download(buyer,ord) is not null then raise exception 'pending order admitted'; end if;
 -- No return page or client settlement occurs; verified webhook transaction only.
 outcome:=public.rb_process_stripe_event(event);
 if outcome->>'status'<>'processed' or (select payment_status from public.store_orders where id=ord)<>'paid' then raise exception 'settlement failed: %, %',outcome,(select error_message from public.api_webhook_events where event_id=event->>'id'); end if;
 if not exists(select 1 from public.rb_store_wallpaper_tax_receipts where order_id=ord and item_subtotal_cents=299 and tax_cents=21 and gross_cents=320) then raise exception 'tax receipt mismatch'; end if;
 if (public.rb_store_resolve_private_download(buyer,ord)->>'filename') is distinct from 'Money-Road-Wallpaper-Pack.zip' then raise exception 'paid receipt no downloadable asset'; end if;
 if public.rb_store_resolve_private_download(other_buyer,ord) is not null then raise exception 'other buyer admitted'; end if;
 outcome:=public.rb_process_stripe_event(event);
 if outcome->>'duplicate'<>'true' then raise exception 'repeat event not idempotent'; end if;
 outcome:=public.rb_process_stripe_event(jsonb_set(event,'{id}','"evt_wallpaper_second_delivery"'));
 if outcome->>'status'<>'processed' or (select count(*) from public.rb_store_wallpaper_tax_receipts)<>1 or (select sales_count from public.products)<>1 or (select count(*) from public.rich_notifications)<>2 or (select pending_cents from public.creator_available_balances)<>254 then raise exception 'duplicate event changed settlement'; end if;
 update storage.buckets set public=true where id='rb-store-private-downloads';
 if public.rb_store_resolve_private_download(buyer,ord) is not null then raise exception 'public bucket accepted'; end if;
 update storage.buckets set public=false where id='rb-store-private-downloads';
 outcome:=public.rb_process_stripe_event('{"id":"evt_wallpaper_refund","type":"charge.refunded","livemode":true,"data":{"object":{"id":"ch_wallpaper_fixture","payment_intent":"pi_wallpaper_fixture","amount":320,"amount_refunded":320,"currency":"usd"}}}');
 if outcome->>'status'<>'processed' or (select payment_status from public.store_orders where id=ord)<>'refunded' or public.rb_store_resolve_private_download(buyer,ord) is not null then raise exception 'verified full refund did not revoke download'; end if;
 if (select count(*) from public.rb_stripe_refund_review where payment_intent_id='pi_wallpaper_fixture')<>1 then raise exception 'refund review absent'; end if;
end$$;
\echo 'STORE_DELIVERY_DB_PASS: mocked tax event, return-independent verified settlement, one receipt and sale, wrong buyer denied, private bucket constraint, duplicate event idempotent and refund revokes download.'
