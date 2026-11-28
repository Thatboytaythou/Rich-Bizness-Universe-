-- DEVELOPMENT PROPOSAL ONLY. Never auto-apply or enable production checkout.
-- Positive-price USD digital orders only; existing keys and financial records remain untouched.
begin;
-- Refuse to activate a reserved namespace if an unexpected pre-existing row exists.
do $$begin if exists(select 1 from public.store_orders where metadata->>'checkout_key' like 'rb-store-v2:%' and (buyer_id is null or split_part(metadata->>'checkout_key',':',2)<>buyer_id::text)) then raise exception 'existing_checkout_namespace_conflict'; end if; end$$;
create or replace function public.rb_guard_store_checkout_v2()
returns trigger language plpgsql set search_path='' as $$
declare k text:=new.metadata->>'checkout_key'; old_key text;
begin
 if tg_op='UPDATE' then
   old_key:=old.metadata->>'checkout_key';
   if old_key like 'rb-store-v2:%' and (k is distinct from old_key or new.buyer_id is distinct from old.buyer_id) then
     raise exception 'immutable_checkout_identity' using errcode='42501';
   end if;
 end if;
 if k like 'rb-store-v2:%' then
   if new.buyer_id is null or k !~ '^rb-store-v2:[a-f0-9-]{36}:[a-f0-9-]{36}$' or split_part(k,':',2)<>new.buyer_id::text then
     raise exception 'checkout_buyer_mismatch' using errcode='42501';
   end if;
   if tg_op='INSERT' then
     if new.fulfillment_type is distinct from 'digital' or coalesce(lower(new.currency),'')<>'usd' or coalesce(new.amount_total,0)<=0 or not exists(select 1 from public.products p where p.id=new.product_id and p.is_digital is true) then
       raise exception 'unsupported_checkout_product';
     end if;
   end if;
 end if;
 return new;
end $$;
revoke all on function public.rb_guard_store_checkout_v2() from public,anon,authenticated;
create trigger rb_guard_store_checkout_v2 before insert or update of buyer_id,metadata on public.store_orders for each row execute function public.rb_guard_store_checkout_v2();
create or replace function public.rb_store_checkout_v2_ready()
returns text language sql stable set search_path='' as $$
 select case when exists(select 1 from pg_catalog.pg_trigger t where t.tgrelid='public.store_orders'::regclass and t.tgname='rb_guard_store_checkout_v2' and t.tgfoid='public.rb_guard_store_checkout_v2()'::regprocedure and t.tgenabled in ('O','A') and not t.tgisinternal) then 'owner-bound-digital-v2' else null end
$$;
revoke all on function public.rb_store_checkout_v2_ready() from public,anon,authenticated;
grant execute on function public.rb_store_checkout_v2_ready() to service_role;
commit;
