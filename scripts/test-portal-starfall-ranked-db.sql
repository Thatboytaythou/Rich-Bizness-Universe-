\set ON_ERROR_STOP on
do $$begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon;end if;if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated;end if;if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role;end if;end$$;
\ir ../supabase/recovery/20261230113000_starfall_ranked_career.sql
do $$begin
 if has_schema_privilege('authenticated','rb_starfall','usage') or has_schema_privilege('anon','rb_starfall','usage') then raise exception 'private schema exposed';end if;
 if has_function_privilege('authenticated','public.rb_starfall_ranked_v1(text,uuid,text,uuid,jsonb)','execute') or has_function_privilege('anon','public.rb_starfall_ranked_v1(text,uuid,text,uuid,jsonb)','execute') then raise exception 'client can forge server receipt';end if;
 if has_table_privilege('service_role','rb_starfall.runs','select,insert,update,delete,truncate') then raise exception 'service direct access';end if;
end$$;
set role service_role;
do $$
declare a uuid:='11111111-1111-4111-8111-111111111111';b uuid:='22222222-2222-4222-8222-222222222222';r jsonb;s jsonb;i uuid;payload jsonb:='{"score":1320,"wave":2,"kills":12,"won":false,"ticks":60}';
begin
 r:=public.rb_starfall_ranked_v1('start',a,'nova');i:=(r->>'id')::uuid;
 s:=public.rb_starfall_ranked_v1('start',b,'titan');if r->>'seed'<>s->>'seed' then raise exception 'daily seeds differ';end if;
 if (public.rb_starfall_ranked_v1('session',b,null,i)->>'ok')::bool then raise exception 'cross-account session';end if;
 if (public.rb_starfall_ranked_v1('finish',a,null,i,'{"score":1,"wave":1,"kills":1,"won":false,"ticks":7200}')->>'ok')::bool then raise exception 'fast-forward receipt';end if;
 if (public.rb_starfall_ranked_v1('finish',b,null,i,payload)->>'ok')::bool then raise exception 'cross-account finish';end if;
 r:=public.rb_starfall_ranked_v1('finish',a,null,i,payload);
 if not (r->>'finished')::bool then raise exception 'finish %',r;end if;
 s:=public.rb_starfall_ranked_v1('finish',a,null,i,payload||'{"score":999999}');
 if r<>s then raise exception 'duplicate changed result';end if;
 r:=public.rb_starfall_ranked_v1('career',a);s:=public.rb_starfall_ranked_v1('career',b);
 if r#>>'{career,best}'<>'1320' or r#>>'{career,flights}'<>'1' or s#>>'{career,flights}'<>'0' or jsonb_array_length(r->'board')<>1 then raise exception 'career or board % %',r,s;end if;
 if r::text like '%'||a::text||'%' or r::text like '%'||b::text||'%' then raise exception 'identity leak';end if;
end$$;
reset role;
select 'STARFALL_RANK_SQL_PASS: private service-only receipts, daily seed, cross-account denial, time bounds, duplicate protection and cloud career';
