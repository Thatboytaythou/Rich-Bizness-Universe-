\set ON_ERROR_STOP on
-- Earlier disposable databases create cluster-wide roles without BYPASSRLS.
-- Match Supabase's actual server role only in this isolated CI fixture.
do $$begin
 if current_database() <> 'rb_crown_connect_four_fixture' then raise exception 'Crown Connect Four test requires its disposable database';end if;
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon;end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated;end if;
 if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role bypassrls;else alter role service_role bypassrls;end if;
 if exists(select 1 from pg_roles where rolname in ('anon','authenticated') and (rolbypassrls or rolsuper)) then raise exception 'client fixture role has elevated privileges';end if;
end$$;
create schema if not exists auth;
create table if not exists auth.users(id uuid primary key);
insert into auth.users(id) values('a0000000-0000-4000-8000-000000000001');
\ir ../supabase/recovery/20270101161500_crown_connect_four_private_rooms.sql
do $$declare actor text; privilege text;begin
 if not (select relrowsecurity from pg_class where oid='public.crown_connect_four_rooms'::regclass) then raise exception 'RLS missing';end if;
 foreach actor in array array['anon','authenticated'] loop
  foreach privilege in array array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE'] loop
   if has_table_privilege(actor,'public.crown_connect_four_rooms',privilege) then raise exception 'client role exposed % %',actor,privilege;end if;
  end loop;
 end loop;
 if not has_table_privilege('service_role','public.crown_connect_four_rooms','SELECT,INSERT,UPDATE') or has_table_privilege('service_role','public.crown_connect_four_rooms','DELETE,TRUNCATE') then raise exception 'service grant mismatch';end if;
end$$;
insert into public.crown_connect_four_rooms(code,owner_id,state,expires_at) values ('AABBCCDDEEFF','a0000000-0000-4000-8000-000000000001','{}',now()+interval '4 hours');
do $$declare n int;begin
 update public.crown_connect_four_rooms set version=1 where code='AABBCCDDEEFF' and version=0;get diagnostics n=row_count;if n<>1 then raise exception 'first update failed';end if;
 update public.crown_connect_four_rooms set version=1 where code='AABBCCDDEEFF' and version=0;get diagnostics n=row_count;if n<>0 then raise exception 'stale writer accepted';end if;
 begin insert into public.crown_connect_four_rooms(code,owner_id,state,expires_at) values ('FFEEDDCCBBAA','a0000000-0000-4000-8000-000000000001','{}',now()+interval '4 hours');raise exception 'duplicate host accepted';exception when unique_violation then null;end;
end$$;
insert into public.crown_connect_four_rooms(code,owner_id,arena,state,expires_at) values ('123456ABCDEF','a0000000-0000-4000-8000-000000000001','extreme','{}',now()+interval '4 hours');
do $$begin if (select count(*) from public.crown_connect_four_rooms where owner_id='a0000000-0000-4000-8000-000000000001')<>2 then raise exception 'arena separation failed';end if;end$$;
select 'CROWN_CONNECT_FOUR_SQL_PASS: RLS, client roles denied, scoped service grants, single host room, concurrent version guard';
\ir ../supabase/migrations/20270101000600_v1_crown_private_spectators.sql
\ir test-crown-spectator-db.sql
