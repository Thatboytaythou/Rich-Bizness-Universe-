-- Game 09: personal, nonredeemable campaign save checkpoints. No shared XP or money.
begin;
create schema if not exists rb_evolution_cloud;
revoke all on schema rb_evolution_cloud from public, anon, authenticated;
grant usage on schema rb_evolution_cloud to authenticated;

create table rb_evolution_cloud.progress (
 user_id uuid primary key references auth.users(id) on delete cascade,
 revision bigint not null check (revision>=1 and revision<=9007199254740991),
 state jsonb not null check (jsonb_typeof(state)='object' and octet_length(state::text)<=32768)
);
-- A traded-away creature cannot be introduced by a stale, client-authored campaign save.
-- An accepted trade explicitly clears the incoming species' tombstone.
create table rb_evolution_cloud.trade_tombstone (
 user_id uuid not null references auth.users(id) on delete cascade,
 species_id text not null check(length(species_id) between 1 and 40),
 primary key(user_id,species_id)
);
alter table rb_evolution_cloud.progress enable row level security;
alter table rb_evolution_cloud.trade_tombstone enable row level security;
revoke all on all tables in schema rb_evolution_cloud from public, anon, authenticated;

create function rb_evolution_cloud.valid_integer(v jsonb, minimum integer, maximum integer)
returns boolean language sql immutable security invoker set search_path='' as $$
 select case when jsonb_typeof(v)='number' and (v#>>'{}') ~ '^(0|[1-9][0-9]*)$' then (v#>>'{}')::numeric between minimum and maximum else false end
$$;
revoke all on function rb_evolution_cloud.valid_integer(jsonb,integer,integer) from public,anon,authenticated;

-- Match the expedition map geometry: a reflected path tile or seeded interior grass.
create function rb_evolution_cloud.valid_tile(z integer,x integer,y integer)
returns boolean language sql immutable security invoker set search_path='' as $$
 select case when x not between 0 and 8 or y not between 0 and 6 then false
 else exists(select 1 from (values (1,5),(2,5),(3,5),(4,5),(5,5),(5,4),(5,3),(3,4),(3,3),(4,3),(6,3),(7,3),(7,2),(7,1),(1,4),(2,4),(2,3),(3,2),(4,2),(5,2),(6,2),(6,1),(7,4),(7,5),(6,5)) as path(px,py)
 where x=case when z%2=1 then 8-px else px end and y=case when z%4>=2 then 6-py else py end)
 or (x between 1 and 7 and y between 1 and 5 and (x*73+y*47+z*113+x*y*13)%13<4) end
$$;
revoke all on function rb_evolution_cloud.valid_tile(integer,integer,integer) from public,anon,authenticated;

create function rb_evolution_cloud.valid_state(p_state jsonb)
returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare
 p jsonb; x jsonb; w jsonb; v jsonb; k text; stage integer; card_count integer;
 starters text[]:=array['gold-sentinel','storm-heir','pyre-drake'];
 cards text[]:=array['arc','aegis','mend','rupture','drain','rush','ward','nova'];
 roster text[]:=array[
 'gold-sentinel','iron-vesper','cinder-marshal','azure-oath','dusk-paladin','storm-heir','lumen-scribe','mire-oracle','coral-seer','ash-prophet',
 'smoke-wraith','wind-needle','quartz-fox','neon-shade','moon-veil','void-tyrant','helio-circuit','rust-titan','plasma-pilot','glacier-core',
 'aether-valkyr','dawn-herald','inferno-harrier','spectral-courier','tempest-regent','verdant-keeper','marrow-sage','tide-guardian','gloom-shepherd','blaze-anchor',
 'pyre-drake','aqua-wyvern','zephyr-horn','ivory-wyrm','grave-drake','dune-fang','frost-prowler','spark-jackal','spirit-hound','coal-stalker',
 'basalt-bastion','prism-colossus','cobalt-construct','vapor-monolith','obsidian-idol','riptide-coil','thorn-naga','solar-seraph','umbra-coil','spectral-asp',
 'amber-mantis','jade-beetle','storm-wasp','pearl-moth','gale-scarab','nacre-leviathan','nimbus-ray','ember-kraken','void-nautilus','astral-whale'];
 flags text[]:=array['accepted','relic','wild','dungeon','boss','claimed'];
begin
 if p_state is null or jsonb_typeof(p_state) is distinct from 'object' or octet_length(p_state::text)>32768 or p_state-array['progress','expedition']<>'{}'::jsonb then return false;end if;
 p:=p_state->'progress';w:=p_state->'expedition';
 if jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(w) is distinct from 'object' or
    p-array['version','xp','party','wins','zone','cards','deck','questAwards']<>'{}'::jsonb or w-array['version','records']<>'{}'::jsonb or
    p->'version' is distinct from '1'::jsonb or w->'version' is distinct from '1'::jsonb or
    not rb_evolution_cloud.valid_integer(p->'wins',0,100000) or not rb_evolution_cloud.valid_integer(p->'zone',0,19) then return false;end if;
 x:=p->'xp';
 if jsonb_typeof(x) is distinct from 'object' or not (x ?& starters) then return false;end if;
 for k,v in select key,value from jsonb_each(x) loop
  if not (k=any(roster)) or not rb_evolution_cloud.valid_integer(v,0,100000) then return false;end if;
 end loop;
 if jsonb_typeof(p->'party') is distinct from 'array' or jsonb_typeof(p->'cards') is distinct from 'array' or jsonb_typeof(p->'deck') is distinct from 'array' or jsonb_typeof(p->'questAwards') is distinct from 'array' or jsonb_typeof(w->'records') is distinct from 'object' then return false;end if;
 if jsonb_array_length(p->'party')<>3 or (select count(distinct value) from jsonb_array_elements(p->'party'))<>3 then return false;end if;
 for v in select value from jsonb_array_elements(p->'party') loop
  if jsonb_typeof(v)<>'string' or not (x ? (v#>>'{}')) then return false;end if;
 end loop;
 card_count:=least(8,4+(p->>'wins')::integer/2);
 if p->'cards'<>to_jsonb(cards[1:card_count]) or jsonb_array_length(p->'deck') not between 4 and 5 or
   (select count(distinct value) from jsonb_array_elements(p->'deck'))<>jsonb_array_length(p->'deck') then return false;end if;
 for v in select value from jsonb_array_elements(p->'deck') loop
  if jsonb_typeof(v)<>'string' or not (p->'cards' ? (v#>>'{}')) then return false;end if;
 end loop;
 if (select count(distinct value) from jsonb_array_elements(p->'questAwards'))<>jsonb_array_length(p->'questAwards') then return false;end if;
 stage:=(p->>'zone')::integer;
 for v in select value from jsonb_array_elements(p->'questAwards') loop
  if not rb_evolution_cloud.valid_integer(v,0,stage) then return false;end if;
 end loop;
 for k,v in select key,value from jsonb_each(w->'records') loop
  if k !~ '^(0|[1-9][0-9]?)$' then return false;end if;
  if k::integer>stage or jsonb_typeof(v)<>'object' or v-array['x','y','accepted','relic','wild','dungeon','boss','claimed']<>'{}'::jsonb or
     not rb_evolution_cloud.valid_integer(v->'x',0,8) or not rb_evolution_cloud.valid_integer(v->'y',0,6) then return false;end if;
  if not rb_evolution_cloud.valid_tile(k::integer,(v->>'x')::integer,(v->>'y')::integer) or exists(select 1 from unnest(flags) as f where jsonb_typeof(v->f) is distinct from 'boolean') then return false;end if;
  if ((v->>'relic')::boolean or (v->>'wild')::boolean) and not (v->>'accepted')::boolean or
     (v->>'dungeon')::boolean and not (v->>'wild')::boolean or
     (v->>'boss')::boolean and not ((v->>'dungeon')::boolean and (v->>'relic')::boolean) or
     (v->>'claimed')::boolean and not (v->>'boss')::boolean then return false;end if;
 end loop;
 return true;
end $$;
revoke all on function rb_evolution_cloud.valid_state(jsonb) from public,anon,authenticated;

create function rb_evolution_cloud.monotonic(old_state jsonb,new_state jsonb)
returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare p jsonb:=old_state->'progress';n jsonb:=new_state->'progress';k text;v jsonb;f text;
begin
 if (n->>'wins')::integer<(p->>'wins')::integer or (n->>'zone')::integer<(p->>'zone')::integer or not ((n->'questAwards') @> (p->'questAwards')) then return false;end if;
 for k,v in select key,value from jsonb_each(p->'xp') loop
  if not (n->'xp' ? k) or (n->'xp'->>k)::integer<(v#>>'{}')::integer then return false;end if;
 end loop;
 for k,v in select key,value from jsonb_each(old_state#>'{expedition,records}') loop
  if not (new_state#>'{expedition,records}' ? k) then return false;end if;
  foreach f in array array['accepted','relic','wild','dungeon','boss','claimed'] loop
   if (v->>f)::boolean and not (new_state#>>array['expedition','records',k,f])::boolean then return false;end if;
  end loop;
 end loop;
 return true;
end $$;
revoke all on function rb_evolution_cloud.monotonic(jsonb,jsonb) from public,anon,authenticated;

-- Internal privileged operation; the public wrapper is invoker-only. The expected owner is
-- checked against the authenticated subject, and mutation requires an exact revision CAS.
-- This protects device continuity, not proof of a CPU victory. No ranked or cash rewards.
create function rb_evolution_cloud.sync(p_owner uuid,p_expected_revision bigint,p_state jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();curr jsonb;rev bigint;accepted boolean:=true;reason text:='';blocked jsonb;
begin
 if u is null or u is distinct from p_owner or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'Rich ID scope mismatch' using errcode='42501';end if;
 if p_state is null then
  -- Hold the row until the tombstone list is read so a concurrent trade cannot
  -- return a pre-trade checkpoint with post-trade tombstones.
  select p.state,p.revision into curr,rev from rb_evolution_cloud.progress p where p.user_id=u for share;
 else
  if p_expected_revision is null or p_expected_revision<0 or not rb_evolution_cloud.valid_state(p_state) then raise exception 'Invalid Evolution save' using errcode='22023';end if;
  -- Serialize initial insert races without creating empty placeholder records. Trade commits
  -- update the same row and increment the same revision, invalidating stale device writes.
  if p_expected_revision=0 then
   if not exists(select 1 from rb_evolution_cloud.trade_tombstone t where t.user_id=u and p_state#>'{progress,xp}' ? t.species_id) then
    insert into rb_evolution_cloud.progress(user_id,revision,state) values(u,1,p_state) on conflict do nothing;
    if found then curr:=p_state;rev:=1;end if;
   end if;
  end if;
  if rev is null then
   select p.state,p.revision into curr,rev from rb_evolution_cloud.progress p where p.user_id=u for update;
   if coalesce(rev,0)<>p_expected_revision then accepted:=false;reason:='Another device or trade updated your save';
   elsif exists(select 1 from rb_evolution_cloud.trade_tombstone t where t.user_id=u and p_state#>'{progress,xp}' ? t.species_id) then accepted:=false;reason:='A traded-away creature must be traded back before use';
   elsif curr is null then accepted:=false;reason:='Cloud save missing; reload before retrying';
   elsif not rb_evolution_cloud.monotonic(curr,p_state) then accepted:=false;reason:='Save would remove earned progression';
   elsif curr<>p_state then
    update rb_evolution_cloud.progress p set revision=p.revision+1,state=p_state where p.user_id=u returning p.state,p.revision into curr,rev;
   end if;
  end if;
 end if;
 select coalesce(jsonb_agg(t.species_id order by t.species_id),'[]'::jsonb) into blocked from rb_evolution_cloud.trade_tombstone t where t.user_id=u;
 return jsonb_build_object('owner',u,'state',curr,'revision',coalesce(rev,0),'accepted',accepted,'reason',reason,'blocked_species',blocked);
end $$;
revoke all on function rb_evolution_cloud.sync(uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function rb_evolution_cloud.sync(uuid,bigint,jsonb) to authenticated;

create function public.rb_evolution_cloud_sync(p_owner uuid,p_expected_revision bigint default null,p_state jsonb default null)
returns jsonb language sql security invoker set search_path='' as $$
 select rb_evolution_cloud.sync(p_owner,p_expected_revision,p_state)
$$;
revoke all on function public.rb_evolution_cloud_sync(uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.rb_evolution_cloud_sync(uuid,bigint,jsonb) to authenticated;
commit;
