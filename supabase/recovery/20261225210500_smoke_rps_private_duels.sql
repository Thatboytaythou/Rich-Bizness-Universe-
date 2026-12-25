-- Isolated unranked RPS rooms. Does not alter the previous Smoke combat
-- invite tables, public game progress, Rich XP, Stripe, or existing records.
begin;
create schema if not exists rb_smoke_rps;
revoke all on schema rb_smoke_rps from public, anon, authenticated;
create table if not exists rb_smoke_rps.rooms (
  code text primary key check (code ~ '^[A-F0-9]{16}$'),
  host uuid not null,
  guest uuid check (guest <> host),
  made_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null default clock_timestamp()+interval '45 minutes',
  state jsonb not null
);
alter table rb_smoke_rps.rooms enable row level security;
revoke all on table rb_smoke_rps.rooms from public, anon, authenticated;
create index if not exists rb_smoke_rps_host on rb_smoke_rps.rooms(host,made_at desc);
create index if not exists rb_smoke_rps_guest on rb_smoke_rps.rooms(guest,made_at desc) where guest is not null;
create index if not exists rb_smoke_rps_expiry on rb_smoke_rps.rooms(expires_at);

create or replace function rb_smoke_rps.technique(k text) returns jsonb
language sql immutable strict set search_path=pg_catalog
as $$
select case k
 when 'granite-fist' then '{"sign":0,"kind":"charge","cost":0}'
 when 'meteor-crush' then '{"sign":0,"kind":"surge","cost":2}'
 when 'obsidian-fort' then '{"sign":0,"kind":"ward","cost":1}'
 when 'silk-spiral' then '{"sign":1,"kind":"charge","cost":0}'
 when 'solar-shroud' then '{"sign":1,"kind":"surge","cost":2}'
 when 'mirror-veil' then '{"sign":1,"kind":"ward","cost":1}'
 when 'razor-flash' then '{"sign":2,"kind":"charge","cost":0}'
 when 'eclipse-split' then '{"sign":2,"kind":"surge","cost":2}'
 when 'phantom-guard' then '{"sign":2,"kind":"ward","cost":1}'
 else null end::jsonb;
$$;

create or replace function rb_smoke_rps.start_round(s jsonb,t bigint) returns jsonb
language sql immutable set search_path=pg_catalog
as $$
select s||jsonb_build_object('status','choose','round',(s->>'round')::integer+1,
 'rev',(s->>'rev')::integer+1,'start',t+1000,'deadline',t+9000,
 'moves',jsonb_build_array(null,null),'ready',jsonb_build_array(false,false),'last',null);
$$;

-- The private server owns all seal and energy calculations, using a row lock
-- in the RPC. Unrevealed choices never leave this schema.
create or replace function rb_smoke_rps.resolve(s jsonb,t bigint) returns jsonb
language plpgsql immutable set search_path=pg_catalog
as $$
declare p text:=s#>>'{moves,0}';r text:=s#>>'{moves,1}';
 pt jsonb:=rb_smoke_rps.technique(p);rt jsonb:=rb_smoke_rps.technique(r);
 e0 integer:=(s#>>'{energy,0}')::integer;e1 integer:=(s#>>'{energy,1}')::integer;
 a0 integer:=(s#>>'{score,0}')::integer;a1 integer:=(s#>>'{score,1}')::integer;
 w integer:=-1; seals integer:=0; sur boolean:=false;blocked boolean:=false;
 winner_move jsonb;loser_move jsonb;done boolean;
begin
 if s->>'status'<>'choose' or (p is null or r is null) and t<(s->>'deadline')::bigint then return s; end if;
 if p is not null then e0:=least(4,e0-(pt->>'cost')::integer+case when pt->>'kind'='charge' then 1 else 0 end);end if;
 if r is not null then e1:=least(4,e1-(rt->>'cost')::integer+case when rt->>'kind'='charge' then 1 else 0 end);end if;
 if p is null and r is not null then w:=1;
 elsif r is null and p is not null then w:=0;
 elsif p is not null and r is not null and (pt->>'sign')::integer<>(rt->>'sign')::integer then
  w:=case when (pt->>'sign')::integer=((rt->>'sign')::integer+1)%3 then 0 else 1 end;
 end if;
 if w>=0 then
  winner_move:=case when w=0 then pt else rt end;
  loser_move:=case when w=0 then rt else pt end;
  sur:=p is not null and r is not null and winner_move->>'kind'='surge';
  blocked:=sur and loser_move->>'kind'='ward';
  seals:=case when sur and not blocked then 2 else 1 end;
  if w=0 then seals:=least(seals,5-a0);a0:=a0+seals;else seals:=least(seals,5-a1);a1:=a1+seals;end if;
 end if;
 done:=a0>=5 or a1>=5;
 return s||jsonb_build_object('status',case when done then 'complete' else 'reveal' end,
  'rev',(s->>'rev')::integer+1,'score',jsonb_build_array(a0,a1),'energy',jsonb_build_array(e0,e1),
  'winner',case when done then w else null end,'ready',jsonb_build_array(false,false),
  'last',jsonb_build_object('round',(s->>'round')::integer,'moves',jsonb_build_array(p,r),
  'winner',w,'seals',seals,'blocked',blocked,'reason','round','at',t));
end
$$;

-- Explicit allowlist projection: neither opponent choice nor cost is projected
-- until both moves have been sealed or the shared server deadline expires.
create or replace function rb_smoke_rps.project(s jsonb,c text,i integer,joined boolean,t bigint) returns jsonb
language sql immutable set search_path=pg_catalog
as $$
select jsonb_build_object('ok',true,'code',c,'seat',i,'joined',joined,
 'status',s->>'status','rev',(s->>'rev')::integer,'round',(s->>'round')::integer,
 'score',s->'score','energy',s->'energy','start',s->'start','deadline',s->'deadline',
 'locked',jsonb_build_array(s#>>'{moves,0}' is not null,s#>>'{moves,1}' is not null),
 'ready',s->'ready','last',s->'last','winner',s->'winner','now',t);
$$;

create or replace function public.rb_smoke_rps_invite_v1(p_op text,p_code text default null,p_move text default null,p_round integer default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog
as $$
declare uid uuid:=auth.uid(); code_text text:=upper(trim(coalesce(p_code,'')));
 row_data rb_smoke_rps.rooms%rowtype; s jsonb; seat integer; t bigint; k jsonb;
begin
 if uid is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then return '{"ok":false,"reason":"sign-in"}';end if;
 if p_op='health' then return '{"ok":true,"ready":true}';end if;
 if p_op is null or p_op not in ('create','join','resume','state','move','ready','leave') then return '{"ok":false,"reason":"invalid"}';end if;
 -- Serialize this user's admission requests. No user can own/join multiple live rooms.
 if p_op in ('create','join','resume') then perform pg_advisory_xact_lock(hashtextextended(uid::text,58301));end if;
 if p_op in ('create','join','resume') then
  select * into row_data from rb_smoke_rps.rooms
   where (host=uid or guest=uid) and expires_at>clock_timestamp() and state->>'status'<>'complete'
   order by made_at desc limit 1 for update;
  if found then
   if p_op='join' and code_text<>row_data.code then return '{"ok":false,"reason":"active-room"}';end if;
   t:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
   s:=rb_smoke_rps.resolve(row_data.state,t);
   if s is distinct from row_data.state then update rb_smoke_rps.rooms set state=s where code=row_data.code;end if;
   seat:=case when row_data.host=uid then 0 else 1 end;
   return rb_smoke_rps.project(s,row_data.code,seat,row_data.guest is not null,t);
  end if;
  if p_op='resume' then return '{"ok":false,"reason":"unavailable"}';end if;
  if p_op='create' then
   -- Prevent an account creating unbounded abandoned rooms. Expired rows are
   -- inaccessible; clean only its own expired rooms, never historical results.
   delete from rb_smoke_rps.rooms where host=uid and expires_at<clock_timestamp() and state->>'status'='waiting';
   if (select count(*) from rb_smoke_rps.rooms where host=uid and made_at>clock_timestamp()-interval '15 minutes')>=15 then return '{"ok":false,"reason":"rate-limit"}';end if;
   s:='{"status":"waiting","rev":0,"round":0,"score":[0,0],"energy":[2,2],"moves":[null,null],"ready":[false,false],"start":null,"deadline":null,"last":null,"winner":null}'::jsonb;
   loop
    code_text:=upper(substr(replace(gen_random_uuid()::text,'-',''),1,16));
    insert into rb_smoke_rps.rooms(code,host,state) values(code_text,uid,s) on conflict(code) do nothing returning * into row_data;
    exit when found;
   end loop;
   t:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
   return rb_smoke_rps.project(s,row_data.code,0,false,t);
  end if;
 end if;
 if code_text !~ '^[A-F0-9]{16}$' then return '{"ok":false,"reason":"unavailable"}';end if;
 select * into row_data from rb_smoke_rps.rooms where code=code_text and expires_at>clock_timestamp() for update;
 if not found then return '{"ok":false,"reason":"unavailable"}';end if;
 -- Recheck expiry and time after acquiring the row lock, not before it.
 if row_data.expires_at<=clock_timestamp() then return '{"ok":false,"reason":"unavailable"}';end if;
 t:=floor(extract(epoch from clock_timestamp())*1000)::bigint;s:=row_data.state;
 if p_op='join' and row_data.host<>uid and row_data.guest is null and s->>'status'='waiting' then
  row_data.guest:=uid;s:=rb_smoke_rps.start_round(s,t);
  update rb_smoke_rps.rooms set guest=uid,state=s,expires_at=clock_timestamp()+interval '45 minutes' where code=code_text;
 elsif uid<>row_data.host and uid is distinct from row_data.guest then return '{"ok":false,"reason":"unavailable"}';
 end if;
 seat:=case when row_data.host=uid then 0 else 1 end;
 s:=rb_smoke_rps.resolve(s,t);
 if p_op='move' and s->>'status'='choose' and p_round=(s->>'round')::integer
    and t>=(s->>'start')::bigint and t<(s->>'deadline')::bigint
    and s->'moves'->>seat is null then
   k:=rb_smoke_rps.technique(p_move);
   if k is not null and (k->>'cost')::integer<=(s->'energy'->>seat)::integer then
    s:=jsonb_set(s,array['moves',seat::text],to_jsonb(p_move));
    s:=s||jsonb_build_object('rev',(s->>'rev')::integer+1);
    s:=rb_smoke_rps.resolve(s,t);
   end if;
 elsif p_op='ready' and s->>'status'='reveal' and p_round=(s->>'round')::integer then
  if not (s->'ready'->>seat)::boolean then
   s:=jsonb_set(s,array['ready',seat::text],'true');
   s:=s||jsonb_build_object('rev',(s->>'rev')::integer+1);
  end if;
  if (s#>>'{ready,0}')::boolean and (s#>>'{ready,1}')::boolean then s:=rb_smoke_rps.start_round(s,t);end if;
 elsif p_op='leave' and s->>'status'<>'complete' then
  -- Abandoned sealed choices are intentionally never revealed.
  s:=s||jsonb_build_object('status','complete','rev',(s->>'rev')::integer+1,
   'moves',jsonb_build_array(null,null),'ready',jsonb_build_array(false,false),
   'winner',case when row_data.guest is null then -1 else 1-seat end,
   'last',jsonb_build_object('round',(s->>'round')::integer,'moves',jsonb_build_array(null,null),
   'winner',case when row_data.guest is null then -1 else 1-seat end,'seals',0,'blocked',false,'reason','forfeit','at',t));
 end if;
 if s is distinct from row_data.state then update rb_smoke_rps.rooms set state=s where code=code_text;end if;
 return rb_smoke_rps.project(s,code_text,seat,row_data.guest is not null,t);
end
$$;
revoke all on all functions in schema rb_smoke_rps from public, anon, authenticated;
revoke all on function public.rb_smoke_rps_invite_v1(text,text,text,integer) from public, anon, authenticated;
grant execute on function public.rb_smoke_rps_invite_v1(text,text,text,integer) to authenticated;
notify pgrst, 'reload schema';
commit;
