-- Private-by-default user-owned visual replay archive, independent of combat
-- authority, standings, XP, and payments. Never proves a match result.
begin;
create table if not exists rb_samurai_net.cloud_replays(
 owner_id uuid not null,
 id uuid not null,
 created_at timestamptz not null default clock_timestamp(),
 duration_ms integer not null check(duration_ms between 1 and 240000),
 partial boolean not null,
 payload text not null check(octet_length(payload) between 4 and 1800000 and payload ~ '^[A-Za-z0-9+/]+={0,2}$'),
 share_digest bytea unique check(share_digest is null or octet_length(share_digest)=32),
 primary key(owner_id,id)
);
alter table rb_samurai_net.cloud_replays enable row level security;
revoke all on rb_samurai_net.cloud_replays from public,anon,authenticated;

-- Account boundary and fixed four-replay quota. Saving never evicts an
-- existing replay, and deleting a replay also revokes its share link.
create or replace function public.rb_samurai_cloud_replays(
 p_action text,p_id uuid default null,p_payload text default null,
 p_duration integer default null,p_partial boolean default null
) returns jsonb language plpgsql security definer set search_path='' as $fn$
declare u uuid:=auth.uid(); r rb_samurai_net.cloud_replays%rowtype; token text; output jsonb;
begin
 if u is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then return jsonb_build_object('error','signin_required');end if;
 if p_action='list' then
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'created_at',created_at,'duration_ms',duration_ms,'partial',partial,'shared',share_digest is not null) order by created_at desc,id),'[]'::jsonb)
   into output from rb_samurai_net.cloud_replays where owner_id=u;
  return jsonb_build_object('items',output);
 end if;
 if p_action is null or p_action not in ('save','get','delete','share','revoke') or p_id is null then return jsonb_build_object('error','invalid');end if;
 if p_action='save' then
  if p_payload is null or p_duration is null or p_duration not between 1 and 240000 or p_partial is null or octet_length(p_payload) not between 4 and 1800000 or p_payload !~ '^[A-Za-z0-9+/]+={0,2}$' then
   return jsonb_build_object('error','invalid');
  end if;
  -- Lock the account, not the entire archive; concurrent saves respect quota.
  perform pg_advisory_xact_lock(hashtextextended(u::text,20846));
  select * into r from rb_samurai_net.cloud_replays where owner_id=u and id=p_id;
  if found then
   if (r.payload,r.duration_ms,r.partial) is distinct from (p_payload,p_duration,p_partial) then return jsonb_build_object('error','conflict');end if;
   return jsonb_build_object('saved',true);
  end if;
  if (select count(*) from rb_samurai_net.cloud_replays where owner_id=u)>=4 then return jsonb_build_object('error','quota');end if;
  insert into rb_samurai_net.cloud_replays(owner_id,id,payload,duration_ms,partial) values(u,p_id,p_payload,p_duration,p_partial);
  return jsonb_build_object('saved',true);
 end if;
 if p_action='get' then
  select * into r from rb_samurai_net.cloud_replays where owner_id=u and id=p_id;
  if not found then return jsonb_build_object('error','unavailable');end if;
  return jsonb_build_object('payload',r.payload);
 elsif p_action='delete' then
  delete from rb_samurai_net.cloud_replays where owner_id=u and id=p_id;
  if not found then return jsonb_build_object('error','unavailable'); end if;
  return jsonb_build_object('deleted',true);
 elsif p_action='revoke' then
  update rb_samurai_net.cloud_replays set share_digest=null where owner_id=u and id=p_id;
  if not found then return jsonb_build_object('error','unavailable'); end if;
  return jsonb_build_object('revoked',true);
 elsif p_action='share' then
  -- New explicit link replaces any previous one. The database never stores
  -- plaintext capabilities and does not return a user identity to viewers.
  token:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
  update rb_samurai_net.cloud_replays set share_digest=sha256(convert_to(token,'UTF8')) where owner_id=u and id=p_id;
  if not found then return jsonb_build_object('error','unavailable');end if;
  return jsonb_build_object('token',token);
 end if;
 return jsonb_build_object('error','invalid');
end;
$fn$;
revoke all on function public.rb_samurai_cloud_replays(text,uuid,text,integer,boolean) from public,anon;
grant execute on function public.rb_samurai_cloud_replays(text,uuid,text,integer,boolean) to authenticated;

-- Only a revocable 244-bit random capability can read a shared replay.
-- No ID listing, metadata, account identity or authorization information leaks.
create or replace function public.rb_samurai_shared_replay(p_token text)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare payload text;
begin
 if p_token is null or p_token !~ '^[a-f0-9]{64}$' then return jsonb_build_object('error','unavailable');end if;
 select r.payload into payload from rb_samurai_net.cloud_replays r where r.share_digest=sha256(convert_to(p_token,'UTF8'));
 if not found then return jsonb_build_object('error','unavailable');end if;
 return jsonb_build_object('payload',payload);
end;
$fn$;
revoke all on function public.rb_samurai_shared_replay(text) from public;
grant execute on function public.rb_samurai_shared_replay(text) to anon,authenticated;
commit;
