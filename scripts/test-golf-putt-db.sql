\set ON_ERROR_STOP on
do $$ begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon;end if;if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated;end if;end $$;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
grant usage on schema auth to authenticated,anon;
grant execute on all functions in schema auth to authenticated,anon;
\ir ../supabase/recovery/20261230003000_golf_putt_invite.sql
do $$begin
 if has_schema_privilege('authenticated','rb_golf_putt','USAGE') then raise exception 'private schema exposed';end if;
 if has_function_privilege('anon','public.rb_golf_putt_invite_v1(text,text,integer,integer,integer,integer)','EXECUTE') then raise exception 'anonymous RPC exposed';end if;
 if has_table_privilege('authenticated','rb_golf_putt.rooms','SELECT,INSERT,UPDATE,DELETE,TRUNCATE') then raise exception 'direct room access';end if;
end$$;
set role authenticated;
do $$
declare h uuid:='11111111-1111-4111-8111-111111111111';g uuid:='22222222-2222-4222-8222-222222222222';x uuid:='33333333-3333-4333-8333-333333333333';c text;r jsonb;i int;
begin
 perform set_config('request.jwt.claim.sub',h::text,false);
 perform set_config('request.jwt.claims','{"is_anonymous":true}',false);
 if (public.rb_golf_putt_invite_v1('health')->>'ok')::bool then raise exception 'anonymous session';end if;
 perform set_config('request.jwt.claims','{}',false);
 r:=public.rb_golf_putt_invite_v1('create',null,2);c:=r->>'code';
 if r->>'seat'<>'0' or (r->>'joined')::bool then raise exception 'create';end if;
 if (public.rb_golf_putt_invite_v1('shot',c,null,0,0,100)->>'ok')::bool then raise exception 'solo invite stroke';end if;
 perform set_config('request.jwt.claim.sub',g::text,false);
 r:=public.rb_golf_putt_invite_v1('join',c);
 if r->>'seat'<>'1' or r->>'course'<>'2' then raise exception 'join';end if;
 perform set_config('request.jwt.claim.sub',x::text,false);
 if (public.rb_golf_putt_invite_v1('state',c)->>'ok')::bool or (public.rb_golf_putt_invite_v1('join',c)->>'ok')::bool then raise exception 'outsider';end if;
 perform set_config('request.jwt.claim.sub',h::text,false);
 if (public.rb_golf_putt_invite_v1('shot',c,null,0,0,1001)->>'ok')::bool then raise exception 'power bounds';end if;
 r:=public.rb_golf_putt_invite_v1('shot',c,null,0,0,100);
 if jsonb_array_length(r#>'{commands,0}')<>1 then raise exception 'first shot';end if;
 r:=public.rb_golf_putt_invite_v1('shot',c,null,0,0,100);
 if jsonb_array_length(r#>'{commands,0}')<>1 then raise exception 'duplicate shot';end if;
 if (public.rb_golf_putt_invite_v1('shot',c,null,0,0,200)->>'ok')::bool or (public.rb_golf_putt_invite_v1('shot',c,null,2,0,100)->>'ok')::bool then raise exception 'edit or skipped index';end if;
 perform set_config('request.jwt.claim.sub',g::text,false);
 r:=public.rb_golf_putt_invite_v1('shot',c,null,0,0,100);
 if jsonb_array_length(r#>'{commands,1}')<>1 or jsonb_array_length(r#>'{commands,0}')<>1 then raise exception 'independent rival shot';end if;
 r:=public.rb_golf_putt_invite_v1('resume');if r->>'code'<>c then raise exception 'resume';end if;
 for i in 1..35 loop r:=public.rb_golf_putt_invite_v1('shot',c,null,i,0,100);if not (r->>'ok')::bool then raise exception 'bounded shot %',i;end if;end loop;
 if (public.rb_golf_putt_invite_v1('shot',c,null,36,0,100)->>'ok')::bool then raise exception 'unbounded shot log';end if;
 r:=public.rb_golf_putt_invite_v1('leave',c);if not (r->>'closed')::bool then raise exception 'leave';end if;
 perform set_config('request.jwt.claim.sub',h::text,false);
 if (public.rb_golf_putt_invite_v1('shot',c,null,1,0,100)->>'ok')::bool then raise exception 'closed room shot';end if;
end $$;
reset role;
select 'GOLF_PUTT_SQL_PASS: scoped membership, anonymous and outsider denial, 2 seats, bounds, idempotency, resume, close';
