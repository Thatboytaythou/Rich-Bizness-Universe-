-- Reuse the disposable Store database and its existing settlement functions.
\ir ../../supabase/migrations/20261213190200_v1_store_wallpaper_tax_receipts.sql
INSERT INTO public.products(id,title,currency,price_cents,seller_id,inventory_count,quantity,is_digital,fulfillment_type,status,is_public)
VALUES('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','Synthetic wallpaper ZIP','usd',299,'22222222-2222-4222-8222-222222222222',0,0,true,'digital','active',true);
INSERT INTO public.store_orders(id,buyer_id,seller_id,product_id,product_name,quantity,amount_total,currency,fulfillment_type,metadata)
VALUES('ffffffff-ffff-4fff-8fff-ffffffffffff','11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','Synthetic wallpaper ZIP',1,299,'usd','digital','{"checkout_key":"rb-store-v2:11111111-1111-4111-8111-111111111111:33333333-3333-4333-8333-333333333333"}');
CREATE FUNCTION pg_temp.wallpaper_tax_event(p_id text) RETURNS jsonb LANGUAGE sql AS $$
 SELECT jsonb_build_object('id',p_id,'type','checkout.session.completed','livemode',true,'data',jsonb_build_object('object',
 '{"id":"cs_live_wallpaper_fixture","livemode":true,"status":"complete","mode":"payment","payment_status":"paid","payment_intent":"pi_wallpaper_fixture","amount_subtotal":299,"amount_total":320,"currency":"usd","client_reference_id":"11111111-1111-4111-8111-111111111111","automatic_tax":{"enabled":true,"status":"complete"},"total_details":{"amount_tax":21,"amount_discount":0,"amount_shipping":0},"metadata":{"checkout_key":"rb-store-v2:11111111-1111-4111-8111-111111111111:33333333-3333-4333-8333-333333333333","buyer_id":"11111111-1111-4111-8111-111111111111","rb_store_tax":"wallpaper-exclusive-v1","rb_store_tax_product":"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"}}'::jsonb))
$$;
SET ROLE service_role;
SELECT set_config('request.jwt.claim.role','service_role',false);
DO $$
DECLARE event jsonb; result jsonb; initial_earned bigint;
BEGIN
 IF public.rb_store_wallpaper_tax_ready() IS DISTINCT FROM 'wallpaper-exclusive-v1'
   OR has_table_privilege('authenticated','public.rb_store_wallpaper_tax_receipts','SELECT')
   OR has_function_privilege('authenticated','public.rb_store_write_wallpaper_tax_receipt(text,jsonb)','EXECUTE')
 THEN RAISE EXCEPTION 'Wallpaper tax contract grants failed'; END IF;
 SELECT earned_cents INTO initial_earned FROM public.creator_available_balances WHERE artist_user_id='22222222-2222-4222-8222-222222222222';
 event:=jsonb_set(pg_temp.wallpaper_tax_event('evt_wallpaper_bad_total'),'{data,object,amount_total}','321');
 IF public.rb_process_stripe_event(event)->>'status' IS DISTINCT FROM 'failed' THEN RAISE EXCEPTION 'Incorrect totals were accepted'; END IF;
 event:=jsonb_set(pg_temp.wallpaper_tax_event('evt_wallpaper_bad_tax_status'),'{data,object,automatic_tax,status}','"requires_location_inputs"');
 IF public.rb_process_stripe_event(event)->>'status' IS DISTINCT FROM 'failed' THEN RAISE EXCEPTION 'Unfinished tax calculation was accepted'; END IF;
 event:=jsonb_set(pg_temp.wallpaper_tax_event('evt_wallpaper_bad_subtotal'),'{data,object,amount_subtotal}','298');
 event:=jsonb_set(event,'{data,object,total_details,amount_tax}','22');
 IF public.rb_process_stripe_event(event)->>'status' IS DISTINCT FROM 'failed' THEN RAISE EXCEPTION 'Subtotal did not match reserved order'; END IF;
 event:=jsonb_set(pg_temp.wallpaper_tax_event('evt_wallpaper_wrong_buyer'),'{data,object,client_reference_id}','"22222222-2222-4222-8222-222222222222"');
 IF public.rb_process_stripe_event(event)->>'status' IS DISTINCT FROM 'failed' THEN RAISE EXCEPTION 'Wrong buyer was accepted'; END IF;
 event:=jsonb_build_object('id','evt_wallpaper_intent','type','payment_intent.succeeded','livemode',true,'data',jsonb_build_object('object',
  jsonb_build_object('id','pi_wallpaper_fixture','status','succeeded','amount_received',320,'currency','usd',
   'metadata',pg_temp.wallpaper_tax_event('evt_template')#>'{data,object,metadata}')));
 IF public.rb_process_stripe_event(event)->>'status' IS DISTINCT FROM 'ignored'
   OR (SELECT payment_status FROM public.store_orders WHERE id='ffffffff-ffff-4fff-8fff-ffffffffffff') IS DISTINCT FROM 'pending'
   OR EXISTS(SELECT FROM public.rb_store_wallpaper_tax_receipts)
 THEN RAISE EXCEPTION 'PaymentIntent or rejected callbacks settled a tax order'; END IF;
 result:=public.rb_process_stripe_event(pg_temp.wallpaper_tax_event('evt_wallpaper_paid'));
 IF result->>'status' IS DISTINCT FROM 'processed'
   OR NOT EXISTS(SELECT FROM public.rb_store_wallpaper_tax_receipts WHERE item_subtotal_cents=299 AND tax_cents=21 AND gross_cents=320)
   OR NOT EXISTS(SELECT FROM public.store_orders WHERE id='ffffffff-ffff-4fff-8fff-ffffffffffff' AND payment_status='paid' AND platform_fee_cents=45 AND seller_amount_cents=254)
   OR (SELECT earned_cents FROM public.creator_available_balances WHERE artist_user_id='22222222-2222-4222-8222-222222222222') IS DISTINCT FROM initial_earned+254
 THEN RAISE EXCEPTION 'Tax-aware payment did not preserve item-only earnings'; END IF;
 IF public.rb_process_stripe_event(pg_temp.wallpaper_tax_event('evt_wallpaper_paid'))->>'duplicate' IS DISTINCT FROM 'true'
   OR public.rb_process_stripe_event(pg_temp.wallpaper_tax_event('evt_wallpaper_paid_replay'))->>'status' IS DISTINCT FROM 'processed'
   OR (SELECT count(*) FROM public.rb_store_wallpaper_tax_receipts)<>1
   OR (SELECT earned_cents FROM public.creator_available_balances WHERE artist_user_id='22222222-2222-4222-8222-222222222222') IS DISTINCT FROM initial_earned+254
 THEN RAISE EXCEPTION 'Tax-aware settlement replay changed payment records'; END IF;
 PERFORM public.rb_record_stripe_refund('evt_wallpaper_partial',jsonb_build_object('payment_intent','pi_wallpaper_fixture','id','ch_wallpaper_fixture','amount',320,'amount_refunded',299,'currency','usd'));
 IF (SELECT payment_status FROM public.store_orders WHERE id='ffffffff-ffff-4fff-8fff-ffffffffffff') IS DISTINCT FROM 'paid' THEN RAISE EXCEPTION 'Partial tax refund treated as full'; END IF;
 PERFORM public.rb_record_stripe_refund('evt_wallpaper_full',jsonb_build_object('payment_intent','pi_wallpaper_fixture','id','ch_wallpaper_fixture','amount',320,'amount_refunded',320,'currency','usd'));
 IF (SELECT payment_status FROM public.store_orders WHERE id='ffffffff-ffff-4fff-8fff-ffffffffffff') IS DISTINCT FROM 'refunded' THEN RAISE EXCEPTION 'Refund including tax did not reconcile'; END IF;
END $$;
RESET ROLE;
\echo STORE_WALLPAPER_TAX_PASS
