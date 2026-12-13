\set ON_ERROR_STOP on
DO $$BEGIN IF current_database()<>'rb_store_integrated_fixture' OR current_user<>'postgres' OR inet_server_addr() IS NOT NULL THEN RAISE EXCEPTION 'Disposable fixture only'; END IF; END$$;
CREATE SCHEMA auth; CREATE SCHEMA extensions; CREATE SCHEMA storage;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.role',true),'')$$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
GRANT USAGE ON SCHEMA auth TO service_role,authenticated,anon;
CREATE TABLE public.products(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),title text NOT NULL,currency text DEFAULT 'usd',price_cents integer,seller_id uuid,inventory_count integer,quantity integer DEFAULT 0,sales_count integer DEFAULT 0,is_digital boolean,fulfillment_type text,status text,is_public boolean,avatar_item_key text,updated_at timestamptz);
CREATE TABLE public.store_cart_items(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL,product_id uuid NOT NULL REFERENCES public.products,quantity integer,price_cents integer,currency text,seller_id uuid,created_at timestamptz DEFAULT now());
CREATE TABLE public.store_orders(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),buyer_id uuid,seller_id uuid,product_id uuid REFERENCES public.products,product_name text,quantity integer,amount_total integer,currency text,fulfillment_type text,metadata jsonb,payment_status text DEFAULT 'pending' CHECK(payment_status IN ('pending','paid','failed','refunded','cancelled')),order_status text DEFAULT 'processing' CHECK(order_status IN ('processing','paid','fulfilled','shipped','delivered','cancelled','refunded')),stripe_payment_intent_id text,stripe_checkout_session_id text,platform_fee_cents integer,seller_amount_cents integer,paid_at timestamptz,created_at timestamptz DEFAULT now(),updated_at timestamptz);
CREATE TABLE public.avatar_inventory(user_id uuid NOT NULL,item_key text NOT NULL,equipped boolean NOT NULL DEFAULT false,PRIMARY KEY(user_id,item_key));
CREATE TABLE public.user_product_unlocks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL,product_id uuid,order_id uuid,metadata jsonb,unlocked_at timestamptz DEFAULT now(),expires_at timestamptz,UNIQUE(user_id,product_id));
CREATE TABLE public.creator_available_balances(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),artist_user_id uuid UNIQUE,earned_cents bigint,pending_cents bigint,available_cents bigint,paid_out_cents bigint DEFAULT 0,currency text,updated_at timestamptz,CHECK(coalesce(earned_cents,0)>=0 AND coalesce(pending_cents,0)>=0 AND coalesce(available_cents,0)>=0 AND coalesce(paid_out_cents,0)>=0));
CREATE TABLE public.rich_notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL,actor_id uuid,type text NOT NULL,title text,body text,target_table text,target_type text,target_id uuid,target_url text,emoji text,priority text,metadata jsonb);
CREATE TABLE public.rb_stripe_refund_review(payment_intent_id text PRIMARY KEY,charge_id text NOT NULL,amount_cents integer NOT NULL CHECK(amount_cents>0),refunded_cents integer NOT NULL CHECK(refunded_cents>0 AND refunded_cents<=amount_cents),currency text NOT NULL CHECK(currency~'^[a-z]{3}$'),event_id text NOT NULL,review_status text NOT NULL DEFAULT 'pending' CHECK(review_status IN ('pending','reconciled')),updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.api_webhook_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),provider text NOT NULL,event_id text,event_type text NOT NULL,status text CHECK(status IN ('received','processing','processed','failed','ignored')),payload jsonb,error_message text,processed_at timestamptz,updated_at timestamptz,UNIQUE(provider,event_id));
CREATE TABLE public.live_tips(stripe_payment_intent_id text);
CREATE TABLE public.live_stream_purchases(stripe_payment_intent_id text);
-- A Live settlement must never be called by this Store-only fixture.
CREATE FUNCTION public.rb_settle_live_payment(text,uuid,text,text,integer,jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$BEGIN RAISE EXCEPTION 'Unexpected Live settlement'; END$$;
\ir store-production-functions.sql
REVOKE ALL ON FUNCTION public.rb_settle_store_payment(text,text,text,integer,text,jsonb), public.rb_reconcile_full_store_refund(text,integer,text), public.rb_record_stripe_refund(text,jsonb), public.rb_process_stripe_event(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.rb_settle_store_payment(text,text,text,integer,text,jsonb), public.rb_reconcile_full_store_refund(text,integer,text), public.rb_record_stripe_refund(text,jsonb), public.rb_process_stripe_event(jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.rb_store_checkout(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rb_store_checkout(text) TO authenticated,service_role;
GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO service_role;
\ir ../../supabase/migrations/20261212000858_v1_store_checkout_v2_guard.sql
INSERT INTO public.products(id,title,currency,price_cents,seller_id,inventory_count,quantity,is_digital,fulfillment_type,status,is_public,avatar_item_key) VALUES
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Synthetic avatar item','usd',1000,'22222222-2222-4222-8222-222222222222',0,0,true,'digital','active',true,'fixture-wardrobe'),
('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Synthetic digital item','usd',500,'22222222-2222-4222-8222-222222222222',0,0,true,'digital','active',true,null);
INSERT INTO public.store_cart_items(user_id,product_id,quantity,price_cents,currency,seller_id) SELECT '11111111-1111-4111-8111-111111111111',id,1,price_cents,currency,seller_id FROM public.products;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
SELECT set_config('request.jwt.claim.role','authenticated',false);
SELECT public.rb_store_checkout('rb-store-v2:11111111-1111-4111-8111-111111111111:aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee');
DO $$BEGIN
 IF (public.rb_store_checkout('rb-store-v2:11111111-1111-4111-8111-111111111111:aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')->>'idempotent')::boolean IS DISTINCT FROM true THEN RAISE EXCEPTION 'Checkout replay failed'; END IF;
 IF has_function_privilege(current_user,'public.rb_process_stripe_event(jsonb)','execute') OR has_function_privilege(current_user,'public.rb_settle_store_payment(text,text,text,integer,text,jsonb)','execute') THEN RAISE EXCEPTION 'Browser financial access'; END IF;
END$$;
RESET ROLE;
\ir ../stripe-sandbox/pending-refund.sql
CREATE FUNCTION pg_temp.event(p_id text,p_intent text,p_amount integer,p_currency text) RETURNS jsonb LANGUAGE sql AS $$
 SELECT jsonb_build_object('id',p_id,'type','payment_intent.succeeded','livemode',true,'data',jsonb_build_object('object',jsonb_build_object('id',p_intent,'status','succeeded','amount_received',p_amount,'currency',p_currency,'metadata',jsonb_build_object('checkout_key','rb-store-v2:11111111-1111-4111-8111-111111111111:aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'))))
$$;
-- Synthetic webhook envelopes only: no Stripe network, credentials or transactions.
SET ROLE service_role;
SELECT set_config('request.jwt.claim.role','service_role',false);
DO $$DECLARE result jsonb; BEGIN
 result:=public.rb_process_stripe_event(pg_temp.event('evt_fixture_bad_amount','pi_fixture_payment',1499,'usd'));
 IF result->>'status' IS DISTINCT FROM 'failed' OR EXISTS(SELECT FROM public.store_orders WHERE payment_status<>'pending') OR EXISTS(SELECT FROM public.avatar_inventory) THEN RAISE EXCEPTION 'Wrong amount settled'; END IF;
 result:=public.rb_process_stripe_event(pg_temp.event('evt_fixture_bad_currency','pi_fixture_payment',1500,'eur'));
 IF result->>'status' IS DISTINCT FROM 'failed' THEN RAISE EXCEPTION 'Wrong currency settled'; END IF;
 result:=public.rb_process_stripe_event(pg_temp.event('evt_fixture_ok','pi_fixture_payment',1500,'usd'));
 IF result->>'status' IS DISTINCT FROM 'processed' THEN RAISE EXCEPTION 'Verified synthetic settlement failed: %',result; END IF;
 IF (SELECT count(*) FROM public.store_orders WHERE payment_status='paid' AND stripe_payment_intent_id='pi_fixture_payment')<>2 OR (SELECT sum(amount_total) FROM public.store_orders)<>1500 THEN RAISE EXCEPTION 'Multi-item settlement failed'; END IF;
 IF (SELECT earned_cents FROM public.creator_available_balances)<>1275 OR (SELECT pending_cents FROM public.creator_available_balances)<>1275 OR (SELECT count(*) FROM public.rich_notifications)<>4 OR (SELECT count(*) FROM public.user_product_unlocks)<>1 OR (SELECT count(*) FROM public.avatar_inventory)<>1 THEN RAISE EXCEPTION 'Seller split or entitlement mismatch'; END IF;
 result:=public.rb_process_stripe_event(pg_temp.event('evt_fixture_ok','pi_fixture_payment',1500,'usd'));
 IF result->>'duplicate' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Webhook replay failure'; END IF;
 result:=public.rb_process_stripe_event(pg_temp.event('evt_fixture_second_event','pi_fixture_payment',1500,'usd'));
 IF result->>'status' IS DISTINCT FROM 'processed' OR (SELECT earned_cents FROM public.creator_available_balances)<>1275 OR (SELECT count(*) FROM public.rich_notifications)<>4 THEN RAISE EXCEPTION 'Payment replay duplicated balances'; END IF;
 result:=public.rb_process_stripe_event(pg_temp.event('evt_fixture_wrong_intent','pi_fixture_other',1500,'usd'));
 IF result->>'status' IS DISTINCT FROM 'failed' THEN RAISE EXCEPTION 'Different intent accepted for settled checkout'; END IF;
END$$;
UPDATE public.avatar_inventory SET equipped=true;
DO $$DECLARE result jsonb; BEGIN
 result:=public.rb_record_stripe_refund('evt_fixture_partial',jsonb_build_object('payment_intent','pi_fixture_payment','id','ch_fixture_payment','amount',1500,'amount_refunded',100,'currency','usd'));
 IF result->>'review_required' IS DISTINCT FROM 'true' OR (SELECT count(*) FROM public.store_orders WHERE payment_status='paid')<>2 THEN RAISE EXCEPTION 'Partial refund handling mismatch'; END IF;
 IF rb_refund_fixture.reverse_pending('pi_fixture_payment')<>'review' OR (SELECT pending_cents FROM public.creator_available_balances) IS DISTINCT FROM 1275 THEN RAISE EXCEPTION 'Partial refund touched pending credit'; END IF;
 result:=public.rb_record_stripe_refund('evt_fixture_full',jsonb_build_object('payment_intent','pi_fixture_payment','id','ch_fixture_payment','amount',1500,'amount_refunded',1500,'currency','usd'));
 IF (SELECT count(*) FROM public.store_orders WHERE payment_status='refunded' AND order_status='refunded')<>2 OR EXISTS(SELECT FROM public.user_product_unlocks WHERE expires_at IS NULL OR expires_at>now()) OR EXISTS(SELECT FROM public.avatar_inventory WHERE equipped) THEN RAISE EXCEPTION 'Full refund entitlement reconciliation failed'; END IF;
 PERFORM public.rb_record_stripe_refund('evt_fixture_old',jsonb_build_object('payment_intent','pi_fixture_payment','id','ch_fixture_payment','amount',1500,'amount_refunded',100,'currency','usd'));
 IF (SELECT refunded_cents FROM public.rb_stripe_refund_review)<>1500 THEN RAISE EXCEPTION 'Stale refund regressed'; END IF;
 IF public.rb_process_stripe_event(pg_temp.event('evt_fixture_after_refund','pi_fixture_payment',1500,'usd'))->>'status' IS DISTINCT FROM 'failed' THEN RAISE EXCEPTION 'Refunded checkout settled again'; END IF;
 IF (SELECT review_status FROM public.rb_stripe_refund_review) IS DISTINCT FROM 'pending' THEN RAISE EXCEPTION 'Refund review record lost'; END IF;
END$$;
\ir ../stripe-sandbox/check-pending-refund.sql
RESET ROLE;
\echo PENDING_REFUND_REVERSAL_PASS
\echo STORE_SETTLEMENT_REFUND_PASS
\ir store-wallpaper-tax.sql
