-- Preserve every existing checkpoint. Guardian branches are optional, earned and permanently bonded. No rows or grants are expanded.
begin;
create or replace function rb_evolution_cloud.valid_state(p_state jsonb)
returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare
 p jsonb; x jsonb; w jsonb; v jsonb; k text; stage integer; card_count integer;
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
    p-array['version','xp','party','wins','zone','cards','deck','questAwards','paths']<>'{}'::jsonb or w-array['version','records']<>'{}'::jsonb or
    p->'version' is distinct from '1'::jsonb or w->'version' is distinct from '1'::jsonb or
    not rb_evolution_cloud.valid_integer(p->'wins',0,100000) or not rb_evolution_cloud.valid_integer(p->'zone',0,19) then return false;end if;
 x:=p->'xp';
 if jsonb_typeof(x) is distinct from 'object' or x='{}'::jsonb then return false;end if;
 for k,v in select key,value from jsonb_each(x) loop
  if not (k=any(roster)) or not rb_evolution_cloud.valid_integer(v,0,100000) then return false;end if;
 end loop;
 if p ? 'paths' then
  if jsonb_typeof(p->'paths') is distinct from 'object' or p->'paths'='{}'::jsonb then return false;end if;
  for k,v in select key,value from jsonb_each(p->'paths') loop
   if k not in ('pyre-drake','aqua-wyvern','dune-fang') or v is distinct from '"guardian"'::jsonb or not (x ? k) or not rb_evolution_cloud.valid_integer(x->k,8,100000) then return false;end if;
  end loop;
 end if;
 if jsonb_typeof(p->'party') is distinct from 'array' or jsonb_typeof(p->'cards') is distinct from 'array' or jsonb_typeof(p->'deck') is distinct from 'array' or jsonb_typeof(p->'questAwards') is distinct from 'array' or jsonb_typeof(w->'records') is distinct from 'object' then return false;end if;
 if jsonb_array_length(p->'party') not between 1 and 3 or (select count(distinct value) from jsonb_array_elements(p->'party'))<>jsonb_array_length(p->'party') then return false;end if;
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

create or replace function rb_evolution_cloud.monotonic(old_state jsonb,new_state jsonb)
returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare p jsonb:=old_state->'progress';n jsonb:=new_state->'progress';k text;v jsonb;f text;
begin
 if (n->>'wins')::integer<(p->>'wins')::integer or (n->>'zone')::integer<(p->>'zone')::integer or not ((n->'questAwards') @> (p->'questAwards')) then return false;end if;
 for k,v in select key,value from jsonb_each(p->'xp') loop
  if not (n->'xp' ? k) or (n->'xp'->>k)::integer<(v#>>'{}')::integer then return false;end if;
 end loop;
 for k,v in select key,value from jsonb_each(coalesce(p->'paths','{}'::jsonb)) loop
  if n->'paths'->k is distinct from v then return false;end if;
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

create or replace function rb_evolution_online.eligible(p jsonb,own_species text,incoming_species text) returns boolean
language sql immutable set search_path=pg_catalog as $$
select coalesce(own_species not in ('gold-sentinel','storm-heir','pyre-drake') and
 incoming_species not in ('gold-sentinel','storm-heir','pyre-drake') and own_species<>incoming_species and
 (p#>'{progress,xp}') ? own_species and not ((p#>'{progress,xp}') ? incoming_species) and
 not ((p#>'{progress,party}') ? own_species) and not coalesce((p#>'{progress,paths}') ? own_species,false),false);
$$;


commit;
