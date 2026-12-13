-- One tax-enabled digital SKU per checkout. No activation, backfill, or listing changes.
begin;

create table public.rb_store_wallpaper_tax_receipts (
 payment_intent_id text primary key check (payment_intent_id ~ '^pi_[A-Za-z0-9_]+$'),
 checkout_session_id text unique not null check (checkout_session_id ~ '^cs_live_[A-Za-z0-9_]+$'),
 checkout_key text unique not null,
 order_id uuid unique not null references public.store_orders(id),
 currency text not null check (currency='usd'),
 item_subtotal_cents integer not null check (item_subtotal_cents between 50 and 99999999),
 tax_cents integer not null check (tax_cents between 0 and 99999999),
 gross_cents integer not null check (gross_cents between 50 and 99999999 and gross_cents=item_subtotal_cents+tax_cents),
 stripe_event_id text not null check (stripe_event_id ~ '^evt_[A-Za-z0-9_]+$'),
 created_at timestamptz not null default now()
);
alter table public.rb_store_wallpaper_tax_receipts enable row level security;
revoke all on table public.rb_store_wallpaper_tax_receipts from public,anon,authenticated,service_role;
grant select,insert on table public.rb_store_wallpaper_tax_receipts to service_role;
create policy rb_wallpaper_tax_service_read on public.rb_store_wallpaper_tax_receipts
 for select to service_role using (true);
create policy rb_wallpaper_tax_service_insert on public.rb_store_wallpaper_tax_receipts
 for insert to service_role with check (true);

-- Called inside the signed webhook transaction, before existing item-price settlement.
-- A mismatch rolls back the receipt and leaves the order pending.
create function public.rb_store_write_wallpaper_tax_receipt(p_event_id text,p_session jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
declare
 checkout text:=p_session#>>'{metadata,checkout_key}';
 buyer text:=p_session#>>'{metadata,buyer_id}';
 product text:=p_session#>>'{metadata,rb_store_tax_product}';
 sess text:=p_session->>'id';
 intent text:=p_session->>'payment_intent';
 subtotal integer; tax integer; gross integer; ord public.store_orders%rowtype;
 prior public.rb_store_wallpaper_tax_receipts%rowtype;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'service_role_required' using errcode='42501'; end if;
 if p_session#>>'{metadata,rb_store_tax}' is distinct from 'wallpaper-exclusive-v1'
   or p_session->'livemode' is distinct from 'true'::jsonb
   or p_session->>'mode' is distinct from 'payment' or p_session->>'status' is distinct from 'complete'
   or p_session->>'payment_status' is distinct from 'paid' or p_session->>'currency' is distinct from 'usd'
   or p_session#>'{automatic_tax,enabled}' is distinct from 'true'::jsonb
   or p_session#>>'{automatic_tax,status}' is distinct from 'complete'
   or p_session#>'{total_details,amount_shipping}' is distinct from '0'::jsonb
   or p_session#>'{total_details,amount_discount}' is distinct from '0'::jsonb
   or jsonb_typeof(p_session->'amount_subtotal') is distinct from 'number'
   or jsonb_typeof(p_session->'amount_total') is distinct from 'number'
   or jsonb_typeof(p_session#>'{total_details,amount_tax}') is distinct from 'number'
   or coalesce(sess,'') !~ '^cs_live_[A-Za-z0-9_]+$' or coalesce(intent,'') !~ '^pi_[A-Za-z0-9_]+$'
   or coalesce(buyer,'') !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
   or coalesce(product,'') !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
   or p_session->>'client_reference_id' is distinct from buyer
   or coalesce(checkout,'') !~ ('^rb-store-v2:'||buyer||':[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$')
 then raise exception 'invalid_wallpaper_tax_receipt'; end if;
 subtotal:=(p_session->>'amount_subtotal')::integer;
 gross:=(p_session->>'amount_total')::integer;
 tax:=(p_session#>>'{total_details,amount_tax}')::integer;
 if subtotal not between 50 and 99999999 or tax not between 0 and 99999999
    or gross not between 50 and 99999999 or gross<>subtotal+tax then raise exception 'wallpaper_tax_amount_mismatch'; end if;
 -- Use the same global lock ordering as existing Store and refund settlement.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('rb-stripe-settlement-v1',0));
 select * into strict ord from public.store_orders where metadata->>'checkout_key'=checkout for update;
 if ord.buyer_id is distinct from buyer::uuid or ord.product_id is distinct from product::uuid
   or ord.quantity is distinct from 1 or ord.fulfillment_type is distinct from 'digital'
   or lower(ord.currency) is distinct from 'usd' or ord.amount_total is distinct from subtotal
   or (ord.stripe_checkout_session_id is not null and ord.stripe_checkout_session_id<>sess)
   or (ord.stripe_payment_intent_id is not null and ord.stripe_payment_intent_id<>intent)
 then raise exception 'wallpaper_tax_order_mismatch'; end if;
 select * into prior from public.rb_store_wallpaper_tax_receipts where payment_intent_id=intent;
 if found then
  if prior.checkout_session_id<>sess or prior.checkout_key<>checkout or prior.order_id<>ord.id
   or prior.item_subtotal_cents<>subtotal or prior.tax_cents<>tax or prior.gross_cents<>gross
  then raise exception 'wallpaper_tax_replay_mismatch'; end if;
 else
  insert into public.rb_store_wallpaper_tax_receipts(payment_intent_id,checkout_session_id,checkout_key,order_id,currency,item_subtotal_cents,tax_cents,gross_cents,stripe_event_id)
  values(intent,sess,checkout,ord.id,'usd',subtotal,tax,gross,p_event_id);
 end if;
 return subtotal;
end $$;
revoke all on function public.rb_store_write_wallpaper_tax_receipt(text,jsonb) from public,anon,authenticated;
grant execute on function public.rb_store_write_wallpaper_tax_receipt(text,jsonb) to service_role;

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
  if et='payment_intent.succeeded' and meta ? 'rb_store_tax' then
   -- Only Checkout Session events provide a complete, final tax breakdown.
   update public.api_webhook_events set status='ignored',processed_at=now(),updated_at=now(),error_message=null where provider='stripe' and event_id=eid;
   return jsonb_build_object('ok',true,'status','ignored');
  end if;
  if et in ('checkout.session.completed','checkout.session.async_payment_succeeded') and obj->>'payment_status'='paid' then intent:=obj->>'payment_intent';sess:=obj->>'id';amt:=(obj->>'amount_total')::integer;
  elsif et='payment_intent.succeeded' and obj->>'status'='succeeded' then intent:=obj->>'id';amt:=(obj->>'amount_received')::integer;
  end if;
  cur:=lower(obj->>'currency');
  if intent is not null and (meta ? 'checkout_key' or meta ? 'live_kind' or meta ? 'reference_id') then
   if intent !~ '^pi_[A-Za-z0-9_]+$' or amt is null or amt<=0 or cur is null or cur !~ '^[a-z]{3}$' then raise exception 'invalid_verified_payment_fields'; end if;
   if meta ? 'checkout_key' and not (meta ? 'live_kind' or meta ? 'reference_id') then
    if meta ? 'rb_store_tax' or obj#>'{automatic_tax,enabled}'='true'::jsonb then
     amt:=public.rb_store_write_wallpaper_tax_receipt(eid,obj);
    end if;
    outcome:=public.rb_settle_store_payment(meta->>'checkout_key',intent,sess,amt,cur,jsonb_build_object('stripe_event_id',eid));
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
declare affected integer; total bigint; valid boolean; rec record; replacement uuid; receipt public.rb_store_wallpaper_tax_receipts%rowtype;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'service_role_required' using errcode='42501'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('rb-stripe-settlement-v1',0));
 if not exists(select 1 from public.rb_stripe_refund_review r where r.payment_intent_id=p_intent and r.refunded_cents=r.amount_cents and r.amount_cents=p_amount and r.currency=p_currency) then raise exception 'verified_full_refund_required'; end if;
 select count(*),coalesce(sum(amount_total),0),coalesce(bool_and(payment_status in ('paid','refunded') and lower(currency)=p_currency and amount_total>0),false) into affected,total,valid from public.store_orders where stripe_payment_intent_id=p_intent;
 if affected=0 or not valid then return 0; end if;
 select * into receipt from public.rb_store_wallpaper_tax_receipts where payment_intent_id=p_intent;
 if found then
  if affected<>1 or total<>receipt.item_subtotal_cents or receipt.gross_cents<>p_amount or receipt.currency<>p_currency
   or not exists(select 1 from public.store_orders o where o.id=receipt.order_id and o.stripe_payment_intent_id=p_intent and o.stripe_checkout_session_id=receipt.checkout_session_id) then return 0; end if;
 elsif total<>p_amount then return 0;
 end if;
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

create function public.rb_store_wallpaper_tax_ready()
returns text language sql stable security invoker set search_path='' as $$
 select case when to_regclass('public.rb_store_wallpaper_tax_receipts') is not null
  and to_regprocedure('public.rb_store_write_wallpaper_tax_receipt(text,jsonb)') is not null
  then 'wallpaper-exclusive-v1'::text end;
$$;
revoke all on function public.rb_store_wallpaper_tax_ready() from public,anon,authenticated;
grant execute on function public.rb_store_wallpaper_tax_ready() to service_role;
commit;
