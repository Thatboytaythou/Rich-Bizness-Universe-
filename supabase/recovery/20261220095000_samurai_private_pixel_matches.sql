-- Isolated invite admission. No shared game-room rights or scoring are changed.
begin;
create schema if not exists rb_samurai_net;
revoke all on schema rb_samurai_net from public, anon, authenticated;
create table if not exists rb_samurai_net.matches (
 id uuid primary key default gen_random_uuid(),
 code text not null unique check (code ~ '^[A-F0-9]{12}$'),
 host_id uuid not null,
 guest_id uuid,
 expires_at timestamptz not null default (now()+interval '30 minutes'),
 check (guest_id is distinct from host_id)
);
alter table rb_samurai_net.matches enable row level security;
revoke all on rb_samurai_net.matches from public, anon, authenticated;
create index if not exists samurai_match_host_idx on rb_samurai_net.matches(host_id,expires_at);
create or replace function public.rb_samurai_pixel_seat(p_action text,p_code text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare u uuid:=auth.uid(); m rb_samurai_net.matches%rowtype;
begin
 if u is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then
  return jsonb_build_object('error','signin_required');
 end if;
 if p_action='create' then
  perform pg_advisory_xact_lock(hashtextextended(u::text,20844));
  delete from rb_samurai_net.matches where host_id=u and expires_at<=now();
  select * into m from rb_samurai_net.matches where host_id=u and expires_at>now() order by expires_at desc limit 1;
  if not found then
   insert into rb_samurai_net.matches(code,host_id)
   values(upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)),u) returning * into m;
  end if;
 elsif p_action in ('join','seat') then
  if p_code is null or p_code !~ '^[A-F0-9]{12}$' then return jsonb_build_object('error','invalid_code'); end if;
  select * into m from rb_samurai_net.matches where code=p_code and expires_at>now() for update;
  if not found then return jsonb_build_object('error','unavailable'); end if;
  if m.host_id<>u and m.guest_id is distinct from u then
   if p_action<>'join' or m.guest_id is not null then return jsonb_build_object('error','unavailable'); end if;
   update rb_samurai_net.matches set guest_id=u where id=m.id returning * into m;
  end if;
 else
  return jsonb_build_object('error','invalid_action');
 end if;
 return jsonb_build_object('id',m.id,'code',m.code,'seat',case when m.host_id=u then 'host' else 'guest' end,'expires_at',m.expires_at);
end;
$fn$;
revoke all on function public.rb_samurai_pixel_seat(text,text) from public,anon;
grant execute on function public.rb_samurai_pixel_seat(text,text) to authenticated;
commit;
