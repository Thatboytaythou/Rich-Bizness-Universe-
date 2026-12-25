\set ON_ERROR_STOP on
do $$ begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon;end if;if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated;end if;end $$;
create schema auth;
create table auth.users(id uuid primary key);
insert into auth.users values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to authenticated,anon;
grant execute on function auth.uid() to authenticated,anon;
\ir ../supabase/migrations/20261224033628_v1_samurai_career_sync.sql
do $$
begin
 if has_function_privilege('anon','public.rb_samurai_career_sync(uuid,text,text,integer,uuid)','EXECUTE') then raise exception 'anon RPC';end if;
 if has_table_privilege('authenticated','rb_havoc_career.progress','INSERT,UPDATE,DELETE,SELECT,TRUNCATE') then raise exception 'direct career access';end if;
 if has_table_privilege('anon','rb_havoc_career.events','SELECT,INSERT,UPDATE,DELETE,TRUNCATE') then raise exception 'anon event access';end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$
declare r jsonb; id uuid; i integer; j integer; e integer:=0;
begin
 r:=public.rb_samurai_career_sync(auth.uid(),'read');if r->>'owner'<>'00000000-0000-4000-8000-000000000001' or (r->>'revision')::int<>0 then raise exception 'initial';end if;
 r:=public.rb_samurai_career_sync(auth.uid(),'learn','fire',0,gen_random_uuid());if (r->>'accepted')::bool then raise exception 'free learning';end if;
 for i in 1..9 loop
  id:=gen_random_uuid();r:=public.rb_samurai_career_sync(auth.uid(),'battle','fire',null,id);
  if not (r->>'accepted')::bool or (r#>>'{state,schools,fire,battles}')::int<>i then raise exception 'battle %',i;end if;
  r:=public.rb_samurai_career_sync(auth.uid(),'battle','fire',null,id);if (r#>>'{state,schools,fire,battles}')::int<>i then raise exception 'duplicate credited';end if;
 end loop;
 r:=public.rb_samurai_career_sync(auth.uid(),'learn','fire',0,gen_random_uuid());if (r->>'accepted')::bool then raise exception '9 battles';end if;
 r:=public.rb_samurai_career_sync(auth.uid(),'battle','water',null,gen_random_uuid());if (r->>'accepted')::bool then raise exception 'parallel school';end if;
 r:=public.rb_samurai_career_sync(auth.uid(),'battle','fire',null,gen_random_uuid());
 r:=public.rb_samurai_career_sync(auth.uid(),'learn','fire',9,gen_random_uuid());if (r->>'accepted')::bool then raise exception 'skipped prerequisites';end if;
 r:=public.rb_samurai_career_sync(auth.uid(),'learn','fire',0,gen_random_uuid());if (r#>>'{state,schools,fire,skills}')::int<>1 then raise exception 'first point';end if;
 r:=public.rb_samurai_career_sync(auth.uid(),'learn','fire',1,gen_random_uuid());if (r->>'accepted')::bool then raise exception 'double spent';end if;
 r:=public.rb_samurai_career_sync(auth.uid(),'equip','fire',9,gen_random_uuid());if (r->>'accepted')::bool then raise exception 'unearned slot';end if;
 -- Complete all 100 earned battles and ten skills, not any free masks.
 for i in 1..9 loop
  for j in 1..10 loop r:=public.rb_samurai_career_sync(auth.uid(),'battle','fire',null,gen_random_uuid());end loop;
  r:=public.rb_samurai_career_sync(auth.uid(),'learn','fire',i,gen_random_uuid());
  if (r#>>'{state,schools,fire,skills}')::int<>(1<<(i+1))-1 then raise exception 'skill %',i;end if;
 end loop;
 if r#>>'{state,focus}' is not null or (r#>>'{state,schools,fire,battles}')::int<>100 then raise exception 'mastery';end if;
 r:=public.rb_samurai_career_sync(auth.uid(),'battle','water',null,gen_random_uuid());if r#>>'{state,focus}'<>'water' then raise exception 'next school';end if;
 id:=gen_random_uuid();r:=public.rb_samurai_career_sync(auth.uid(),'battle','water',null,id);
 r:=public.rb_samurai_career_sync(auth.uid(),'battle','earth',null,id);if (r->>'accepted')::bool then raise exception 'event reuse';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
do $$ declare r jsonb;begin
 begin perform public.rb_samurai_career_sync('00000000-0000-4000-8000-000000000001','read');raise exception 'scope mismatch allowed';exception when insufficient_privilege then null;end;
 r:=public.rb_samurai_career_sync(auth.uid(),'read');if r->>'revision'<>'0' or r#>'{state,schools}'<>'{}'::jsonb then raise exception 'account leak';end if;
 r:=public.rb_samurai_career_sync(auth.uid(),'battle','air',null,gen_random_uuid());if r#>>'{state,focus}'<>'air' then raise exception 'second owner';end if;
end $$;
reset role;
set role anon;
do $$ begin
 begin perform public.rb_samurai_career_sync(auth.uid(),'read');raise exception 'anon call allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
select 'SAMURAI_CAREER_DB_PASS 10 battles per point, mastery, prerequisites, duplicate events, owner isolation and private table grants' as result;
