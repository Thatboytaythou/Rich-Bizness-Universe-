-- Additive, empty by default. No product, order, entitlement or payment changes.
begin;
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('rb-store-private-downloads','rb-store-private-downloads',false,20971520,array['application/zip'])
on conflict (id) do nothing;

-- Prevent accidental use of a public or misconfigured pre-existing asset bucket.
do $$ begin
  if not exists (
    select 1 from storage.buckets where id='rb-store-private-downloads'
      and public is false and file_size_limit=20971520
      and allowed_mime_types=array['application/zip']
  ) then raise exception 'Private Store asset bucket settings differ from the reviewed contract'; end if;
end $$;

create policy rb_store_private_downloads_no_client_objects on storage.objects
  as restrictive for all to anon, authenticated
  using (bucket_id is distinct from 'rb-store-private-downloads')
  with check (bucket_id is distinct from 'rb-store-private-downloads');

create table public.rb_store_private_download_files (
  product_id uuid primary key references public.products(id) on delete restrict,
  filename text not null check (filename ~ '^[A-Za-z0-9_-]{1,80}[.]zip$')
);
alter table public.rb_store_private_download_files enable row level security;
revoke all on table public.rb_store_private_download_files from public, anon, authenticated;
grant select, insert, update on table public.rb_store_private_download_files to service_role;

-- Only the server calls this with a buyer ID verified against Supabase Auth.
-- Invoker avoids elevated privileges; no private asset paths are exposed via the client API.
create function public.rb_store_resolve_private_download(p_buyer_id uuid,p_order_id uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('object_name',f.product_id::text || '/' || f.filename,'filename',f.filename)
 from public.store_orders o
 join public.rb_store_private_download_files f on f.product_id=o.product_id
 join storage.buckets b on b.id='rb-store-private-downloads' and b.public is false
 join storage.objects a on a.bucket_id=b.id and a.name=(f.product_id::text || '/' || f.filename)
 where o.id=p_order_id and o.buyer_id=p_buyer_id and o.payment_status='paid'
   and o.fulfillment_type='digital' and lower(o.currency)='usd' and o.amount_total>0
   and o.stripe_payment_intent_id ~ '^pi_[A-Za-z0-9_]+$'
   -- The webhook posts paid orders for all digital purchases, but
   -- user_product_unlocks is written only for products mapped to an avatar item.
   and o.stripe_checkout_session_id ~ '^cs_live_[A-Za-z0-9_]+$'
   and o.metadata->>'checkout_key' ~ ('^rb-store-v2:' || o.buyer_id::text || ':[a-f0-9-]{36}$')
   and not exists (select 1 from public.rb_stripe_refund_review r where r.payment_intent_id=o.stripe_payment_intent_id)
 limit 1;
$$;
revoke execute on function public.rb_store_resolve_private_download(uuid,uuid) from public, anon, authenticated;
grant execute on function public.rb_store_resolve_private_download(uuid,uuid) to service_role;
commit;
