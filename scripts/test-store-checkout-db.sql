\set ON_ERROR_STOP on
-- Disposable CI database only; no production credentials, records, or external connections.
do $rb_fixture$ begin if not exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then create role service_role nologin; end if; end $rb_fixture$;
create table public.products(id uuid primary key,is_digital boolean);
create table public.store_orders(id uuid primary key,buyer_id uuid,product_id uuid,fulfillment_type text,currency text,amount_total integer,metadata jsonb,payment_status text);
insert into public.products values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
\ir ../supabase/migrations/20261212000858_v1_store_checkout_v2_guard.sql
do $$begin
 if public.rb_store_checkout_v2_ready() is distinct from 'owner-bound-digital-v2' then raise exception 'guard not active'; end if;
 if has_function_privilege('anon','public.rb_store_checkout_v2_ready()','execute') or has_function_privilege('authenticated','public.rb_store_checkout_v2_ready()','execute') or not has_function_privilege('service_role','public.rb_store_checkout_v2_ready()','execute') then raise exception 'incorrect readiness permissions'; end if;
end$$;
insert into public.store_orders values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','digital','usd',500,'{"checkout_key":"rb-store-v2:11111111-1111-4111-8111-111111111111:22222222-2222-4222-8222-222222222222"}','pending');
do $$begin
 begin
 insert into public.store_orders values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','33333333-3333-4333-8333-333333333333','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','digital','usd',500,'{"checkout_key":"rb-store-v2:11111111-1111-4111-8111-111111111111:22222222-2222-4222-8222-222222222222"}','pending');
 raise exception 'cross-owner key was accepted'; exception when insufficient_privilege then null; end;
 begin
 update public.store_orders set metadata='{"checkout_key":"legacy-key"}' where id='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
 raise exception 'checkout key could be changed'; exception when insufficient_privilege then null; end;
 begin
 insert into public.store_orders values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','11111111-1111-4111-8111-111111111111','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','digital','usd',500,'{"checkout_key":"rb-store-v2:11111111-1111-4111-8111-111111111111:33333333-3333-4333-8333-333333333333"}','pending');
 raise exception 'physical product admitted'; exception when raise_exception then if sqlerrm<>'unsupported_checkout_product' then raise; end if; end;
 begin
 insert into public.store_orders values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','digital','usd',0,'{"checkout_key":"rb-store-v2:11111111-1111-4111-8111-111111111111:33333333-3333-4333-8333-333333333333"}','pending');
 raise exception 'zero-cost order admitted'; exception when raise_exception then if sqlerrm<>'unsupported_checkout_product' then raise; end if; end;
end$$;
update public.store_orders set payment_status='paid',metadata=metadata||'{"settlement_contract":"fixture"}'::jsonb where id='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
insert into public.store_orders values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','33333333-3333-4333-8333-333333333333','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','shipping','usd',0,'{"checkout_key":"legacy-fixture"}','pending');
alter table public.store_orders disable trigger rb_guard_store_checkout_v2;
do $$begin if public.rb_store_checkout_v2_ready() is not null then raise exception 'disabled guard reported ready'; end if; end$$;
\echo 'Isolated Store guard: owner binding, immutable keys, digital-only admission, legacy compatibility and disabled-contract detection passed.'
