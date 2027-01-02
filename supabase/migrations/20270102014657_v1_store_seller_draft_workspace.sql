-- Owner-only marketplace workspace. No direct table grants, publication,
-- order changes, price changes on public listings, or digital payload disclosure.
create or replace function public.rb_store_seller_workspace()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_owner uuid := auth.uid();
begin
 if v_owner is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then
  raise exception 'Rich ID required' using errcode='42501';
 end if;
 return coalesce((
  select jsonb_agg(to_jsonb(t) order by t.updated_at desc nulls last,t.id)
  from (
    select p.id,p.title,p.description,p.category,p.product_type,p.fulfillment_type,
      p.price_cents,p.currency,p.image_url,p.cover_url,p.inventory_count,p.status,p.is_public,p.updated_at,
      coalesce((p.status='draft' and p.is_public=false and p.metadata->>'source'='seller-workspace-v1'
       and p.digital_file_url is null and p.avatar_item_key is null
       and not exists(select 1 from public.store_orders o where o.product_id=p.id)),false) as editable
    from public.products p where p.seller_id=v_owner
    order by p.updated_at desc nulls last,p.id limit 100
  ) t
 ),'[]'::jsonb);
end $$;
revoke all on function public.rb_store_seller_workspace() from public,anon,authenticated;
grant execute on function public.rb_store_seller_workspace() to authenticated;

create or replace function public.rb_store_save_private_draft(
 p_id uuid,p_expected_updated_at timestamptz,p_title text,p_description text,p_category text,
 p_product_type text,p_price_cents integer,p_quantity integer,p_image_url text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_owner uuid := auth.uid(); v_row public.products%rowtype; v_fulfillment text;
begin
 if v_owner is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then
   raise exception 'Rich ID required' using errcode='42501';
 end if;
 p_title:=btrim(coalesce(p_title,'')); p_description:=btrim(coalesce(p_description,''));
 p_category:=btrim(coalesce(p_category,''));p_image_url:=nullif(btrim(coalesce(p_image_url,'')),'');
 if p_id is null or char_length(p_title) not between 2 and 100 or char_length(p_description)>2000
   or char_length(p_category) not between 1 and 40 or p_product_type is null
   or p_product_type not in ('physical','digital') or p_price_cents is null or p_price_cents not between 50 and 99999999
   or p_quantity is null or p_quantity not between 0 and 100000
   or (p_image_url is not null and (char_length(p_image_url)>2048 or p_image_url !~ '^https://[a-zA-Z0-9][^[:space:]]*$'))
 then raise exception 'Invalid draft fields' using errcode='22023'; end if;
 v_fulfillment:=case when p_product_type='digital' then 'digital' else 'shipping' end;
 if p_expected_updated_at is null then
  insert into public.products(id,seller_id,title,description,category,product_type,fulfillment_type,
    price_cents,currency,image_url,inventory_count,quantity,is_digital,is_local,is_featured,is_public,status,metadata,updated_at)
  values(p_id,v_owner,p_title,p_description,p_category,p_product_type,v_fulfillment,p_price_cents,'usd',
    p_image_url,p_quantity,p_quantity,p_product_type='digital',false,false,false,'draft',
    jsonb_build_object('source','seller-workspace-v1'),clock_timestamp())
  on conflict(id) do nothing returning * into v_row;
  if not found then
   -- A lost response may retry the identical draft ID, never overwrite another product.
   select * into v_row from public.products where id=p_id and seller_id=v_owner and status='draft'
    and is_public=false and metadata->>'source'='seller-workspace-v1' and digital_file_url is null
    and avatar_item_key is null and not exists(select 1 from public.store_orders o where o.product_id=p_id)
    and title=p_title and description=p_description and category=p_category and product_type=p_product_type
    and fulfillment_type=v_fulfillment and price_cents=p_price_cents and currency='usd'
    and inventory_count=p_quantity and quantity=p_quantity and image_url is not distinct from p_image_url;
   if not found then raise exception 'Draft unavailable or changed; refresh' using errcode='42501';end if;
  end if;
 else
  update public.products p set title=p_title,description=p_description,category=p_category,
    product_type=p_product_type,fulfillment_type=v_fulfillment,price_cents=p_price_cents,
    image_url=p_image_url,inventory_count=p_quantity,quantity=p_quantity,is_digital=p_product_type='digital',
    updated_at=clock_timestamp()
  where p.id=p_id and p.seller_id=v_owner and p.status='draft' and p.is_public=false
    and p.metadata->>'source'='seller-workspace-v1' and p.digital_file_url is null and p.avatar_item_key is null
    and p.updated_at=p_expected_updated_at and p.currency='usd'
    and not exists(select 1 from public.store_orders o where o.product_id=p.id)
  returning * into v_row;
  if not found then raise exception 'Draft unavailable or changed; refresh' using errcode='42501'; end if;
 end if;
 return jsonb_build_object('id',v_row.id,'updated_at',v_row.updated_at,'status',v_row.status,'is_public',v_row.is_public);
end $$;
revoke all on function public.rb_store_save_private_draft(uuid,timestamptz,text,text,text,text,integer,integer,text) from public,anon,authenticated;
grant execute on function public.rb_store_save_private_draft(uuid,timestamptz,text,text,text,text,integer,integer,text) to authenticated;

-- The existing products insert trigger awards account XP. A private draft is
-- not a sale or a released listing. Preserve the existing trigger for every
-- other product insert; exclude only this new private workspace draft marker.
drop trigger if exists rb_xp_queue_products on public.products;
create trigger rb_xp_queue_products after insert on public.products
 for each row when (not (coalesce(new.status,'')='draft' and new.is_public is false
  and coalesce(new.metadata->>'source','')='seller-workspace-v1'))
 execute function public.rb_queue_bound_xp_event();
