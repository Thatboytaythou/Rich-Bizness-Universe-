-- Read-only production definitions, for disposable fixture only.
CREATE OR REPLACE FUNCTION public.rb_process_stripe_event(p_event jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare eid text:=p_event->>'id'; et text:=p_event->>'type'; obj jsonb:=p_event#>'{data,object}'; meta jsonb; intent text; sess text; amt integer; cur text; prior public.api_webhook_events%rowtype; outcome jsonb; final_status text:='ignored';
begin
 if auth.role() is distinct from 'service_role' then raise exception 'service_role_required' using errcode='42501'; end if;
 if eid is null or eid !~ '^evt_[A-Za-z0-9_]+$' or et is null or p_event->'livemode' is distinct from 'true'::jsonb or jsonb_typeof(obj) is distinct from 'object' then raise exception 'invalid_live_stripe_event'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('rb-stripe-event:'||eid,0));
 select * into prior from public.api_webhook_events where provider='stripe' and event_id=eid for update;
 if found and prior.status in ('processed','ignored') and prior.payload->>'processor'='rb_stripe_atomic_v1' then return jsonb_build_object('ok',true,'status',prior.status,'duplicate',true); end if;
 insert into public.api_webhook_events(provider,event_id,event_type,status,payload) values('stripe',eid,et,'processing',jsonb_build_object('processor','rb_stripe_atomic_v1','stripe_event',p_event)) on conflict(provider,event_id) do update set status='processing',payload=excluded.payload,error_message=null,updated_at=now();
 begin
  if et='charge.refunded' then
   outcome:=public.rb_record_stripe_refund(eid,obj);
   update public.api_webhook_events set status='processed',processed_at=now(),updated_at=now(),error_message=null where provider='stripe' and event_id=eid;
   return jsonb_build_object('ok',true,'status','processed','review_required',true);
  end if;
  meta:=coalesce(obj->'metadata','{}'::jsonb);
  if et in ('checkout.session.completed','checkout.session.async_payment_succeeded') and obj->>'payment_status'='paid' then intent:=obj->>'payment_intent';sess:=obj->>'id';amt:=(obj->>'amount_total')::integer;
  elsif et='payment_intent.succeeded' and obj->>'status'='succeeded' then intent:=obj->>'id';amt:=(obj->>'amount_received')::integer;
  end if;
  cur:=lower(obj->>'currency');
  if intent is not null and (meta ? 'checkout_key' or meta ? 'live_kind' or meta ? 'reference_id') then
   if intent !~ '^pi_[A-Za-z0-9_]+$' or amt is null or amt<=0 or cur is null or cur !~ '^[a-z]{3}$' then raise exception 'invalid_verified_payment_fields'; end if;
   if meta ? 'checkout_key' and not (meta ? 'live_kind' or meta ? 'reference_id') then outcome:=public.rb_settle_store_payment(meta->>'checkout_key',intent,sess,amt,cur,jsonb_build_object('stripe_event_id',eid));
   elsif not (meta ? 'checkout_key') and meta ? 'live_kind' and meta ? 'reference_id' then outcome:=public.rb_settle_live_payment(meta->>'live_kind',(meta->>'reference_id')::uuid,intent,sess,amt,jsonb_build_object('stripe_event_id',eid,'stripe_currency',cur));
   else raise exception 'ambiguous_payment_metadata'; end if;
   if outcome->'ok' is distinct from 'true'::jsonb then raise exception 'settlement_not_confirmed'; end if;
   final_status:='processed';
  end if;
  update public.api_webhook_events set status=final_status,processed_at=now(),updated_at=now(),error_message=null where provider='stripe' and event_id=eid;
  return jsonb_build_object('ok',true,'status',final_status);
 exception when others then
  update public.api_webhook_events set status='failed',error_message=left(sqlerrm,500),updated_at=now() where provider='stripe' and event_id=eid;
  return jsonb_build_object('ok',false,'status','failed');
 end;
end $function$;

CREATE OR REPLACE FUNCTION public.rb_reconcile_full_store_refund(p_intent text, p_amount integer, p_currency text)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare affected integer; total bigint; valid boolean; rec record; replacement uuid;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'service_role_required' using errcode='42501'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('rb-stripe-settlement-v1',0));
 if not exists(select 1 from public.rb_stripe_refund_review r where r.payment_intent_id=p_intent and r.refunded_cents=r.amount_cents and r.amount_cents=p_amount and r.currency=p_currency) then raise exception 'verified_full_refund_required'; end if;
 select count(*),coalesce(sum(amount_total),0),coalesce(bool_and(payment_status in ('paid','refunded') and lower(currency)=p_currency and amount_total>0),false) into affected,total,valid from public.store_orders where stripe_payment_intent_id=p_intent;
 if affected=0 or total<>p_amount or not valid then return 0; end if;
 update public.store_orders set payment_status='refunded',order_status='refunded',updated_at=now() where stripe_payment_intent_id=p_intent and payment_status='paid';
 for rec in select u.id,u.user_id,u.product_id,u.order_id,p.avatar_item_key from public.user_product_unlocks u join public.store_orders o on o.id=u.order_id join public.products p on p.id=u.product_id where o.stripe_payment_intent_id=p_intent and o.buyer_id=u.user_id and o.product_id=u.product_id loop
  select id into replacement from public.store_orders where buyer_id=rec.user_id and product_id=rec.product_id and payment_status='paid' order by paid_at desc nulls last,id limit 1;
  if replacement is not null then
   update public.user_product_unlocks set order_id=replacement,expires_at=null where id=rec.id;
  else
   update public.user_product_unlocks set expires_at=least(coalesce(expires_at,now()),now()) where id=rec.id;
   if rec.avatar_item_key is not null and not exists(select 1 from public.user_product_unlocks u join public.products p on p.id=u.product_id join public.store_orders o on o.id=u.order_id and o.buyer_id=u.user_id and o.product_id=u.product_id where u.user_id=rec.user_id and p.avatar_item_key=rec.avatar_item_key and o.payment_status='paid' and (u.expires_at is null or u.expires_at>now())) then
    update public.avatar_inventory set equipped=false where user_id=rec.user_id and item_key=rec.avatar_item_key;
   end if;
  end if;
 end loop;
 return affected;
end $function$;

CREATE OR REPLACE FUNCTION public.rb_record_stripe_refund(p_event_id text, p_charge jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare pi text:=p_charge->>'payment_intent'; charge text:=p_charge->>'id'; gross integer:=(p_charge->>'amount')::integer; returned integer:=(p_charge->>'amount_refunded')::integer; cur text:=lower(p_charge->>'currency');
begin
 if auth.role() is distinct from 'service_role' then raise exception 'service_role_required' using errcode='42501'; end if;
 if pi is null or pi !~ '^pi_[A-Za-z0-9_]+$' or charge is null or charge !~ '^ch_[A-Za-z0-9_]+$' or gross is null or returned is null or returned<=0 or gross<returned or cur is null or cur !~ '^[a-z]{3}$' then raise exception 'invalid_refund_fields'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('rb-stripe-settlement-v1',0));
 if exists(select 1 from public.rb_stripe_refund_review where payment_intent_id=pi and (charge_id<>charge or amount_cents<>gross or currency<>cur)) then raise exception 'refund_identity_mismatch'; end if;
 insert into public.rb_stripe_refund_review(payment_intent_id,charge_id,amount_cents,refunded_cents,currency,event_id)
 values(pi,charge,gross,returned,cur,p_event_id)
 on conflict(payment_intent_id) do update set refunded_cents=excluded.refunded_cents,event_id=excluded.event_id,review_status='pending',updated_at=now()
 where excluded.refunded_cents>public.rb_stripe_refund_review.refunded_cents;
 if returned=gross then perform public.rb_reconcile_full_store_refund(pi,gross,cur); end if;
 return jsonb_build_object('ok',true,'review_required',true);
end $function$;

CREATE OR REPLACE FUNCTION public.rb_settle_store_payment(p_checkout_key text, p_payment_intent_id text, p_checkout_session_id text DEFAULT NULL::text, p_amount_cents integer DEFAULT NULL::integer, p_currency text DEFAULT NULL::text, p_metadata jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'auth', 'storage', 'pg_temp'
AS $function$
declare
  v_order public.store_orders%rowtype;
  v_expected_total integer:=0;
  v_currency text:='usd';
  v_count integer:=0;
  v_platform_fee integer;
  v_seller_amount integer;
  v_granted integer:=0;
  v_item_key text;
begin
  if auth.role()<>'service_role' then raise exception 'service_role_required'; end if;
  if nullif(trim(coalesce(p_checkout_key,'')),'') is null then raise exception 'checkout_key_required'; end if;
  if nullif(trim(coalesce(p_payment_intent_id,'')),'') is null then raise exception 'payment_intent_required'; end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('rb-stripe-settlement-v1',0));
  if exists(select 1 from public.rb_stripe_refund_review where payment_intent_id=p_payment_intent_id) then raise exception 'refund_reconciliation_required'; end if;
  if p_amount_cents is null or p_amount_cents<=0 or p_currency is null then raise exception 'verified_amount_currency_required'; end if;
  if exists(select 1 from public.live_tips where stripe_payment_intent_id=p_payment_intent_id) or exists(select 1 from public.live_stream_purchases where stripe_payment_intent_id=p_payment_intent_id) then raise exception 'payment_intent_already_linked'; end if;
  if exists(
    select 1 from public.store_orders
    where stripe_payment_intent_id=p_payment_intent_id
      and (metadata->>'checkout_key') is distinct from p_checkout_key
  ) then raise exception 'payment_intent_already_linked'; end if;

  select count(*),coalesce(sum(amount_total),0),coalesce(max(currency),'usd')
  into v_count,v_expected_total,v_currency
  from public.store_orders where metadata->>'checkout_key'=p_checkout_key;

  if v_count=0 then raise exception 'checkout_not_found'; end if;
  if exists(select 1 from public.store_orders where metadata->>'checkout_key'=p_checkout_key and (payment_status not in ('pending','paid') or payment_status is null or lower(currency) is distinct from lower(p_currency) or (stripe_payment_intent_id is not null and stripe_payment_intent_id<>p_payment_intent_id))) then raise exception 'checkout_state_or_currency_mismatch'; end if;
  if exists(select 1 from public.store_orders o join public.creator_available_balances b on b.artist_user_id=o.seller_id where o.metadata->>'checkout_key'=p_checkout_key and lower(b.currency) is distinct from lower(p_currency)) then raise exception 'creator_balance_currency_mismatch'; end if;
  if p_amount_cents is not null and p_amount_cents<>v_expected_total then raise exception 'amount_mismatch'; end if;
  if p_currency is not null and lower(p_currency)<>lower(v_currency) then raise exception 'currency_mismatch'; end if;

  if not exists(select 1 from public.store_orders where metadata->>'checkout_key'=p_checkout_key and payment_status<>'paid') then
    return jsonb_build_object('ok',true,'idempotent',true,'checkout_key',p_checkout_key,'payment_intent_id',p_payment_intent_id,'amount_total',v_expected_total,'currency',v_currency,'avatar_items_granted',0);
  end if;

  for v_order in
    select * from public.store_orders
    where metadata->>'checkout_key'=p_checkout_key
    order by created_at,id
    for update
  loop
    if v_order.payment_status='paid' then continue; end if;

    if v_order.product_id is not null then
      update public.products
      set inventory_count=case when coalesce(is_digital,false) then inventory_count else greatest(coalesce(inventory_count,quantity,0)-v_order.quantity,0) end,
          quantity=case when coalesce(is_digital,false) then quantity else greatest(coalesce(quantity,inventory_count,0)-v_order.quantity,0) end,
          sales_count=coalesce(sales_count,0)+v_order.quantity,
          updated_at=now()
      where id=v_order.product_id
        and (coalesce(is_digital,false) or coalesce(inventory_count,quantity,0)>=v_order.quantity);
      if not found then raise exception 'inventory_settlement_failed:%',v_order.product_id; end if;

      select avatar_item_key into v_item_key
      from public.products
      where id=v_order.product_id
        and coalesce(is_digital,false)
        and avatar_item_key is not null;

      if v_item_key is not null and v_order.buyer_id is not null then
        insert into public.avatar_inventory(user_id,item_key,equipped)
        values(v_order.buyer_id,v_item_key,false)
        on conflict(user_id,item_key) do nothing;

        insert into public.user_product_unlocks(user_id,product_id,order_id,metadata)
        values(v_order.buyer_id,v_order.product_id,v_order.id,jsonb_build_object('source','verified-store-settlement','checkout_key',p_checkout_key,'avatar_item_key',v_item_key))
        on conflict(user_id,product_id) do update
          set order_id=excluded.order_id,unlocked_at=now(),expires_at=null,
              metadata=coalesce(public.user_product_unlocks.metadata,'{}'::jsonb)||excluded.metadata;
        v_granted:=v_granted+1;
      end if;
    end if;

    v_platform_fee:=round(v_order.amount_total*0.15)::integer;
    v_seller_amount:=v_order.amount_total-v_platform_fee;

    update public.store_orders
    set payment_status='paid',
        order_status=case when coalesce(order_status,'processing')='processing' then 'paid' else order_status end,
        stripe_payment_intent_id=p_payment_intent_id,
        stripe_checkout_session_id=coalesce(p_checkout_session_id,stripe_checkout_session_id),
        platform_fee_cents=v_platform_fee,
        seller_amount_cents=v_seller_amount,
        paid_at=coalesce(paid_at,now()),
        metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('settlement_contract','rb_settle_store_payment_v2')||coalesce(p_metadata,'{}'::jsonb),
        updated_at=now()
    where id=v_order.id;

    if v_order.seller_id is not null then
      insert into public.creator_available_balances(artist_user_id,earned_cents,pending_cents,available_cents,currency)
      values(v_order.seller_id,v_seller_amount,v_seller_amount,0,v_order.currency)
      on conflict (artist_user_id) do update set
        earned_cents=coalesce(public.creator_available_balances.earned_cents,0)+excluded.earned_cents,
        pending_cents=coalesce(public.creator_available_balances.pending_cents,0)+excluded.pending_cents,
        updated_at=now();

      insert into public.rich_notifications(user_id,actor_id,type,title,body,target_table,target_type,target_id,target_url,emoji,priority,metadata)
      values(v_order.seller_id,v_order.buyer_id,'store_order_paid','STORE ORDER PAID',coalesce(v_order.product_name,'A product')||' payment cleared.','store_orders','store',v_order.id,'/store.html?order='||v_order.id,'💸','high',jsonb_build_object('amount_total',v_order.amount_total,'payment_intent_id',p_payment_intent_id));
    end if;

    insert into public.rich_notifications(user_id,actor_id,type,title,body,target_table,target_type,target_id,target_url,emoji,priority,metadata)
    values(v_order.buyer_id,v_order.seller_id,'store_purchase_paid','PURCHASE CONFIRMED',coalesce(v_order.product_name,'Your order')||' is confirmed.','store_orders','store',v_order.id,'/store.html?order='||v_order.id,'✅','normal',jsonb_build_object('amount_total',v_order.amount_total,'payment_intent_id',p_payment_intent_id));
  end loop;

  return jsonb_build_object('ok',true,'idempotent',false,'checkout_key',p_checkout_key,'payment_intent_id',p_payment_intent_id,'checkout_session_id',p_checkout_session_id,'amount_total',v_expected_total,'currency',v_currency,'orders_settled',v_count,'avatar_items_granted',v_granted);
end;
$function$;

CREATE OR REPLACE FUNCTION public.rb_store_checkout(p_idempotency_key text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions', 'auth', 'storage', 'pg_temp'
AS $function$
declare
  v_user uuid:=auth.uid();
  v_key text:=coalesce(nullif(trim(p_idempotency_key),''),gen_random_uuid()::text);
  v_existing jsonb;
  v_order_ids uuid[]:='{}';
  v_total integer:=0;
  v_currency text:='usd';
  v_cart_count integer:=0;
  v_item record;
  v_order_id uuid;
  v_status text;
begin
  if v_user is null then raise exception 'Authentication required'; end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('rb-store-checkout:'||v_user::text,0));
  select jsonb_build_object(
    'ok',true,
    'idempotent',true,
    'checkout_key',v_key,
    'order_ids',coalesce(array_agg(id),'{}'::uuid[]),
    'amount_total',coalesce(sum(amount_total),0),
    'currency',coalesce(max(currency),'usd'),
    'payment_status',coalesce(max(payment_status),'pending')
  ) into v_existing
  from public.store_orders
  where buyer_id=v_user and metadata->>'checkout_key'=v_key;

  if coalesce(jsonb_array_length(coalesce(v_existing->'order_ids','[]'::jsonb)),0)>0 then
    return v_existing;
  end if;

  select count(*) into v_cart_count from public.store_cart_items where user_id=v_user;
  if v_cart_count=0 then raise exception 'Cart is empty'; end if;

  for v_item in
    select c.product_id,c.quantity,c.price_cents,c.currency,c.seller_id,p.price_cents as catalog_price,p.currency as catalog_currency,p.seller_id as catalog_seller,p.title,p.inventory_count,p.quantity as legacy_quantity,p.is_digital,p.fulfillment_type,p.status,p.is_public
    from public.store_cart_items c
    join public.products p on p.id=c.product_id
    where c.user_id=v_user
    order by c.created_at
    for update of p
  loop
    if v_item.quantity is null or v_item.quantity<=0 or v_item.catalog_price is null or v_item.catalog_price<0 or v_item.price_cents is distinct from v_item.catalog_price or v_item.seller_id is distinct from v_item.catalog_seller or lower(coalesce(v_item.currency,'usd')) is distinct from lower(coalesce(v_item.catalog_currency,'usd')) then raise exception 'Cart catalog changed; refresh item before checkout'; end if;
    if cardinality(v_order_ids)>0 and lower(coalesce(v_item.currency,'usd'))<>lower(v_currency) then raise exception 'Mixed currency checkout is not supported'; end if;
    if v_item.status<>'active' or coalesce(v_item.is_public,true)=false then raise exception 'Product unavailable: %',v_item.title; end if;
    if coalesce(v_item.inventory_count,v_item.legacy_quantity,0)<v_item.quantity and coalesce(v_item.is_digital,false)=false then raise exception 'Insufficient inventory: %',v_item.title; end if;

    insert into public.store_orders(
      buyer_id,seller_id,product_id,product_name,quantity,amount_total,currency,
      order_status,payment_status,fulfillment_type,metadata
    ) values(
      v_user,v_item.seller_id,v_item.product_id,v_item.title,v_item.quantity,
      v_item.price_cents*v_item.quantity,coalesce(v_item.currency,'usd'),
      'processing','pending',coalesce(v_item.fulfillment_type,case when v_item.is_digital then 'digital' else 'shipping' end),jsonb_build_object('checkout_key',v_key,'source','store-ui','contract','rb_store_checkout_v1')
    ) returning id,payment_status into v_order_id,v_status;

    v_order_ids:=array_append(v_order_ids,v_order_id);
    v_total:=v_total+(v_item.price_cents*v_item.quantity);
    v_currency:=coalesce(v_item.currency,v_currency);
  end loop;

  delete from public.store_cart_items where user_id=v_user;

  return jsonb_build_object(
    'ok',true,
    'idempotent',false,
    'checkout_key',v_key,
    'order_ids',v_order_ids,
    'amount_total',v_total,
    'currency',v_currency,
    'payment_status','pending',
    'requires_payment',v_total>0
  );
end;
$function$;
