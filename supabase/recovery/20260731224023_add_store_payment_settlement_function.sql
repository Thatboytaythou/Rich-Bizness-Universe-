create or replace function public.rb_settle_store_payment(
  p_checkout_key text,
  p_payment_intent_id text,
  p_checkout_session_id text default null,
  p_amount_cents integer default null,
  p_currency text default null,
  p_metadata jsonb default '{}'::jsonb
) returns jsonb
language plpgsql
security definer
set search_path to public, extensions, auth, storage, pg_temp
as $$
declare
  v_order public.store_orders%rowtype;
  v_expected_total integer:=0;
  v_currency text:='usd';
  v_count integer:=0;
  v_platform_fee integer;
  v_seller_amount integer;
begin
  if auth.role()<>'service_role' then raise exception 'service_role_required'; end if;
  if nullif(trim(coalesce(p_checkout_key,'')),'') is null then raise exception 'checkout_key_required'; end if;
  if nullif(trim(coalesce(p_payment_intent_id,'')),'') is null then raise exception 'payment_intent_required'; end if;

  if exists(select 1 from public.store_orders where stripe_payment_intent_id=p_payment_intent_id and metadata->>'checkout_key'<>p_checkout_key) then
    raise exception 'payment_intent_already_linked';
  end if;

  select count(*),coalesce(sum(amount_total),0),coalesce(max(currency),'usd')
  into v_count,v_expected_total,v_currency
  from public.store_orders
  where metadata->>'checkout_key'=p_checkout_key;

  if v_count=0 then raise exception 'checkout_not_found'; end if;
  if p_amount_cents is not null and p_amount_cents<>v_expected_total then raise exception 'amount_mismatch'; end if;
  if p_currency is not null and lower(p_currency)<>lower(v_currency) then raise exception 'currency_mismatch'; end if;

  if not exists(select 1 from public.store_orders where metadata->>'checkout_key'=p_checkout_key and payment_status<>'paid') then
    return jsonb_build_object('ok',true,'idempotent',true,'checkout_key',p_checkout_key,'payment_intent_id',p_payment_intent_id,'amount_total',v_expected_total,'currency',v_currency);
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
      where id=v_order.product_id and (coalesce(is_digital,false) or coalesce(inventory_count,quantity,0)>=v_order.quantity);
      if not found then raise exception 'inventory_settlement_failed:%',v_order.product_id; end if;
    end if;

    v_platform_fee:=round(v_order.amount_total*0.15)::integer;
    v_seller_amount:=v_order.amount_total-v_platform_fee;

    update public.store_orders
    set payment_status='paid',
        order_status=case when coalesce(order_status,'pending')='pending' then 'confirmed' else order_status end,
        stripe_payment_intent_id=p_payment_intent_id,
        stripe_checkout_session_id=coalesce(p_checkout_session_id,stripe_checkout_session_id),
        platform_fee_cents=v_platform_fee,
        seller_amount_cents=v_seller_amount,
        paid_at=coalesce(paid_at,now()),
        metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('settlement_contract','rb_settle_store_payment_v1')||coalesce(p_metadata,'{}'::jsonb),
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

  return jsonb_build_object('ok',true,'idempotent',false,'checkout_key',p_checkout_key,'payment_intent_id',p_payment_intent_id,'checkout_session_id',p_checkout_session_id,'amount_total',v_expected_total,'currency',v_currency,'orders_settled',v_count);
end;
$$;
revoke all on function public.rb_settle_store_payment(text,text,text,integer,text,jsonb) from public,anon,authenticated;
grant execute on function public.rb_settle_store_payment(text,text,text,integer,text,jsonb) to service_role,postgres,supabase_admin;