begin;
-- GitHub's disposable databases share one PostgreSQL role namespace.
-- Reuse roles from earlier fixtures without modifying their privileges.
do $$begin
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin;end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin;end if;
 if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin;end if;
end$$;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
create table public.products(
 id uuid primary key,seller_id uuid,title text not null,description text,category text,product_type text,fulfillment_type text,
 price_cents int,currency text,image_url text,cover_url text,inventory_count int,quantity int,status text,is_public bool,
 is_digital bool,is_local bool,is_featured bool,updated_at timestamptz,metadata jsonb,digital_file_url text,avatar_item_key text
);
create table public.store_orders(id uuid primary key,product_id uuid);
create table public.fixture_product_xp(product_id uuid);
create function public.rb_queue_bound_xp_event() returns trigger language plpgsql security definer as $$begin insert into public.fixture_product_xp values(new.id);return new;end$$;
create trigger rb_xp_queue_products after insert on public.products for each row execute function public.rb_queue_bound_xp_event();
alter table public.products enable row level security;
create policy public_only on public.products for select using (is_public and status='active');
grant select on public.products to anon,authenticated;
\ir ../supabase/migrations/20270102014657_v1_store_seller_draft_workspace.sql
insert into public.products(id,seller_id,title,status,is_public,metadata,digital_file_url,updated_at)
 values('aaaaaaa1-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','Protected existing draft','draft',false,'{}','secret-file',now()),
 ('aaaaaaa2-aaaa-4aaa-8aaa-aaaaaaaaaaaa','22222222-2222-4222-8222-222222222222','Other owner draft','draft',false,'{}','other-secret',now());
do $$begin
 if has_function_privilege('anon','public.rb_store_seller_workspace()','EXECUTE') or has_function_privilege('anon','public.rb_store_save_private_draft(uuid,timestamptz,text,text,text,text,integer,integer,text)','EXECUTE') then raise exception 'anonymous access'; end if;
end$$;
set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
select set_config('request.jwt.claims','{"is_anonymous":false}',true);
do $$declare r jsonb; rev timestamptz; begin
 r:=public.rb_store_seller_workspace();
 if jsonb_array_length(r)<>1 or r::text like '%secret-file%' or r::text like '%Other owner%' or (r->0->>'editable')::boolean is distinct from false then raise exception 'private workspace disclosure';end if;
 r:=public.rb_store_save_private_draft('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',null,'Fixture tee','Test','Apparel','physical',2500,3,null);
 if r->>'status'<>'draft' or (r->>'is_public')::boolean then raise exception 'draft exposed';end if;
 rev:=(r->>'updated_at')::timestamptz;
 if public.rb_store_save_private_draft('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',null,'Fixture tee','Test','Apparel','physical',2500,3,null) is distinct from r then raise exception 'retry duplicate'; end if;
 if (select count(*) from public.products)<>0 then raise exception 'unpublished products readable via catalog';end if;
 r:=public.rb_store_save_private_draft('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',rev,'Fixture jacket','Test','Apparel','physical',2700,4,null);
 if r->>'status'<>'draft' then raise exception 'edit not private';end if;
 begin perform public.rb_store_save_private_draft('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',rev,'Stale edit','Test','Apparel','physical',2700,4,null);raise exception 'stale edit permitted';exception when insufficient_privilege then null;end;
 begin perform public.rb_store_save_private_draft('aaaaaaa2-aaaa-4aaa-8aaa-aaaaaaaaaaaa',null,'Cross owner','Test','Apparel','physical',2700,4,null);raise exception 'cross owner write permitted';exception when insufficient_privilege then null;end;
 begin perform public.rb_store_save_private_draft('aaaaaaa1-aaaa-4aaa-8aaa-aaaaaaaaaaaa',null,'Protected edit','Test','Apparel','physical',2700,4,null);raise exception 'legacy write permitted';exception when insufficient_privilege then null;end;
 begin perform public.rb_store_save_private_draft('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',null,'Bad price','Test','Apparel','physical',0,4,null);raise exception 'bad price permitted';exception when invalid_parameter_value then null;end;
 begin perform public.rb_store_save_private_draft('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',null,'Bad URL','Test','Apparel','physical',2500,4,'javascript:test');raise exception 'unsafe URL permitted';exception when invalid_parameter_value then null;end;
end$$;
select set_config('request.jwt.claims','{"is_anonymous":true}',true);
do $$begin begin perform public.rb_store_seller_workspace();raise exception 'anonymous member allowed';exception when insufficient_privilege then null;end;end$$;
reset role;
do $$begin if (select count(*) from public.fixture_product_xp)<>2 or exists(select 1 from public.fixture_product_xp where product_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') then raise exception 'workspace draft awarded XP or existing trigger changed';end if;end$$;
insert into public.store_orders values('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
set local role authenticated;
select set_config('request.jwt.claims','{"is_anonymous":false}',true);
do $$declare r jsonb;begin
 r:=public.rb_store_seller_workspace();
 if exists(select 1 from jsonb_array_elements(r) x where (x->>'editable')::boolean) then raise exception 'order-linked draft editable'; end if;
end$$;
reset role;
select 'STORE_SELLER_WORKSPACE_DB_PASS' as receipt;
rollback;
