-- Isolated, unranked mini golf invites. Never award XP, money or leaderboard points.
-- Store commands only: all standings derive from the same deterministic course replay.
begin;
create schema if not exists rb_golf_putt;
revoke all on schema rb_golf_putt from public,anon,authenticated;
create table if not exists rb_golf_putt.rooms(
 code text primary key check(code ~ '^[A-F0-9]{16}$'),
 host uuid not null, guest uuid check(guest<>host), course integer not null check(course between 0 and 6),
 made_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null default clock_timestamp()+interval '2 hours',
 closed boolean not null default false,
 commands jsonb not null default '[[],[]]'::jsonb
);
alter table rb_golf_putt.rooms enable row level security;
revoke all on rb_golf_putt.rooms from public,anon,authenticated;
create index if not exists rb_golf_putt_host on rb_golf_putt.rooms(host,made_at desc);
create index if not exists rb_golf_putt_guest on rb_golf_putt.rooms(guest,made_at desc) where guest is not null;
create or replace function public.rb_golf_putt_invite_v1(p_op text,p_code text default null,p_course integer default null,p_index integer default null,p_angle integer default null,p_power integer default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog
as $$
declare u uuid:=auth.uid(); r rb_golf_putt.rooms%rowtype; c text:=upper(trim(coalesce(p_code,''))); seat integer; n integer; path text[];
begin
 if u is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then return '{"ok":false,"reason":"sign-in"}';end if;
 if p_op='health' then return '{"ok":true,"ready":true}';end if;
 if p_op is null or p_op not in ('create','join','resume','state','shot','leave') then return '{"ok":false,"reason":"invalid"}'; end if;
 if p_op in ('create','join','resume') then
  perform pg_advisory_xact_lock(hashtextextended(u::text,71383));
  select * into r from rb_golf_putt.rooms where (host=u or guest=u) and not closed and expires_at>clock_timestamp() order by made_at desc limit 1 for update;
  if found and p_op='join' and r.code<>c then return '{"ok":false,"reason":"active-room"}';end if;
 end if;
 if p_op='create' and r.code is null then
  if p_course is null or p_course not between 0 and 6 then return '{"ok":false,"reason":"invalid"}';end if;
  if (select count(*) from rb_golf_putt.rooms where host=u and made_at>clock_timestamp()-interval '15 minutes')>=8 then return '{"ok":false,"reason":"rate-limit"}';end if;
  insert into rb_golf_putt.rooms(code,host,course) values(upper(substr(replace(gen_random_uuid()::text,'-',''),1,16)),u,p_course) returning * into r;
 elsif p_op='join' and r.code is null then
  select * into r from rb_golf_putt.rooms where code=c and not closed and expires_at>clock_timestamp() for update;
  if not found or r.guest is not null or r.host=u then return '{"ok":false,"reason":"unavailable"}';end if;
  update rb_golf_putt.rooms set guest=u where code=c returning * into r;
 elsif p_op='resume' and r.code is null then return '{"ok":false,"reason":"unavailable"}';
 elsif p_op in ('state','shot','leave') then
  select * into r from rb_golf_putt.rooms where code=c and (host=u or guest=u) and expires_at>clock_timestamp() for update;
  if not found then return '{"ok":false,"reason":"unavailable"}'; end if;
 end if;
 if r.code is null or (r.host<>u and r.guest is distinct from u) then return '{"ok":false,"reason":"unavailable"}';end if;
 seat:=case when r.host=u then 0 else 1 end;path:=array[seat::text];n:=jsonb_array_length(r.commands->seat);
 if p_op='leave' then update rb_golf_putt.rooms set closed=true where code=r.code returning * into r;
 elsif p_op='shot' then
  if r.closed or r.guest is null or p_index is null or p_index<0 or p_index>35 or p_angle is null or p_angle not between -3142 and 3142 or p_power is null or p_power not between 40 and 1000 then return '{"ok":false,"reason":"invalid"}';end if;
  -- Idempotent retries after a lost response; reject edits or skipped strokes.
  if p_index<n then
   if r.commands->seat->p_index<>jsonb_build_object('a',p_angle,'p',p_power) then return '{"ok":false,"reason":"stale-shot"}';end if;
  elsif p_index=n then
   update rb_golf_putt.rooms set commands=jsonb_set(commands,path,(commands->seat)||jsonb_build_array(jsonb_build_object('a',p_angle,'p',p_power))) where code=r.code returning * into r;
  else return '{"ok":false,"reason":"stale-shot"}'; end if;
 end if;
 return jsonb_build_object('ok',true,'code',r.code,'seat',seat,'course',r.course,'joined',r.guest is not null,'closed',r.closed,'commands',r.commands);
end $$;
revoke all on function public.rb_golf_putt_invite_v1(text,text,integer,integer,integer,integer) from public,anon;
grant execute on function public.rb_golf_putt_invite_v1(text,text,integer,integer,integer,integer) to authenticated;
commit;
