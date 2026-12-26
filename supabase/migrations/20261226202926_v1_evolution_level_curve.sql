-- New level scale, no data rewrites. Legacy checkpoints continue to validate.
-- A device may advance to curve 2 once, preserving every earned form and XP.
begin;
create or replace function rb_evolution_cloud.legacy_curve_xp(xp integer)
returns integer language sql immutable security invoker set search_path='' as $$
 select least(100000,case when xp>=90 then xp when xp>=15 then least(89,xp+49)
 when xp>=8 then 36+(xp-8)*4 when xp>=3 then 17+((xp-3)*19)/5 else xp*6 end);
$$;
revoke all on function rb_evolution_cloud.legacy_curve_xp(integer) from public,anon,authenticated;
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
 if p ? 'levelCurve' and p->'levelCurve' is distinct from '2'::jsonb then return false;end if;
 if jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(w) is distinct from 'object' or
    p-array['version','xp','party','wins','zone','cards','deck','questAwards','paths','levelCurve']<>'{}'::jsonb or w-array['version','records']<>'{}'::jsonb or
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
   if k not in ('pyre-drake','aqua-wyvern','dune-fang') or v is distinct from '"guardian"'::jsonb or not (x ? k) or not rb_evolution_cloud.valid_integer(x->k,case when p->>'levelCurve'='2' then 36 else 8 end,100000) then return false;end if;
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
declare p jsonb:=old_state->'progress';n jsonb:=new_state->'progress';k text;v jsonb;f text;required_xp int;
begin
 if p->>'levelCurve'='2' and n->>'levelCurve' is distinct from '2' then return false;end if;
 if (n->>'wins')::integer<(p->>'wins')::integer or (n->>'zone')::integer<(p->>'zone')::integer or not ((n->'questAwards') @> (p->'questAwards')) then return false;end if;
 for k,v in select key,value from jsonb_each(p->'xp') loop
  required_xp:=(v#>>'{}')::integer;
  if p->>'levelCurve' is distinct from '2' and n->>'levelCurve'='2' then required_xp:=rb_evolution_cloud.legacy_curve_xp(required_xp);end if;
  if not (n->'xp' ? k) or (n->'xp'->>k)::integer<required_xp then return false;end if;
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


create or replace function rb_evolution_online.trade(p_op text,p_code text default null,p_offer text default null,p_request text default null,p_revision integer default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare uid uuid:=auth.uid(); c text:=upper(trim(coalesce(p_code,''))); r rb_evolution_online.trades%rowtype; seat integer;
 own rb_evolution_cloud.progress%rowtype; h rb_evolution_cloud.progress%rowtype; g rb_evolution_cloud.progress%rowtype;
 hx jsonb;gx jsonb; hxp jsonb;gxp jsonb;
begin
 if uid is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then return '{"ok":false,"reason":"sign-in"}';end if;
 if p_op='health' then return '{"ok":true,"ready":true}';end if;
 if p_op is null or p_op not in ('create','join','resume','state','confirm','cancel') then return '{"ok":false,"reason":"invalid"}';end if;
 if p_op in ('create','join','resume') then
  perform pg_advisory_xact_lock(hashtextextended(uid::text,59302));
  select * into r from rb_evolution_online.trades where (host=uid or guest=uid) and expires_at>clock_timestamp() and status in ('waiting','confirm') order by created_at desc limit 1 for update;
  if found then
   if p_op='join' and c<>r.code then return '{"ok":false,"reason":"active-room"}';end if;
   return rb_evolution_online.trade_project(r,case when r.host=uid then 0 else 1 end);
  end if;
  if p_op='resume' then return '{"ok":false,"reason":"unavailable"}';end if;
  select * into own from rb_evolution_cloud.progress where user_id=uid;
  if not found then return '{"ok":false,"reason":"save-first"}';end if;
  if p_op='create' then
   if p_offer is null or p_request is null or p_offer=p_request or not exists(select 1 from rb_evolution_online.catalog where id=p_offer) or not exists(select 1 from rb_evolution_online.catalog where id=p_request) or not rb_evolution_online.eligible(own.state,p_offer,p_request) then return '{"ok":false,"reason":"ineligible"}';end if;
   if (select count(*) from rb_evolution_online.trades where host=uid and created_at>clock_timestamp()-interval '15 minutes')>=8 then return '{"ok":false,"reason":"rate-limit"}';end if;
   loop c:=upper(substr(replace(gen_random_uuid()::text,'-',''),1,16));
    insert into rb_evolution_online.trades(code,host,offered,requested,host_review_revision,offered_xp) values(c,uid,p_offer,p_request,own.revision,(own.state#>>array['progress','xp',p_offer])::integer) on conflict(code) do nothing returning * into r;exit when found;end loop;
   return rb_evolution_online.trade_project(r,0);
  end if;
 end if;
 if c !~ '^[A-F0-9]{16}$' then return '{"ok":false,"reason":"unavailable"}';end if;
 select * into r from rb_evolution_online.trades where code=c and expires_at>clock_timestamp() for update;
 if not found or r.expires_at<=clock_timestamp() then return '{"ok":false,"reason":"unavailable"}';end if;
 if p_op='join' and r.host<>uid and r.guest is null and r.status='waiting' then
  perform 1 from rb_evolution_cloud.progress where user_id in (r.host,uid) order by user_id for update;
  select * into h from rb_evolution_cloud.progress where user_id=r.host;
  select * into g from rb_evolution_cloud.progress where user_id=uid;
  if h.state#>>'{progress,levelCurve}' is distinct from g.state#>>'{progress,levelCurve}' then return '{"ok":false,"reason":"curve-mismatch"}';end if;
  if not rb_evolution_online.eligible(g.state,r.requested,r.offered) or not rb_evolution_online.eligible(h.state,r.offered,r.requested) then return '{"ok":false,"reason":"ineligible"}';end if;
  update rb_evolution_online.trades set guest=uid,status='confirm',revision=revision+1,host_review_revision=h.revision,guest_review_revision=g.revision,
   offered_xp=(h.state#>>array['progress','xp',r.offered])::integer,requested_xp=(g.state#>>array['progress','xp',r.requested])::integer where code=c returning * into r;
 elsif uid<>r.host and uid is distinct from r.guest then return '{"ok":false,"reason":"unavailable"}';end if;
 seat:=case when r.host=uid then 0 else 1 end;
 if p_op='cancel' and r.status in ('waiting','confirm') then
  update rb_evolution_online.trades set status='cancelled',revision=revision+1 where code=c returning * into r;
 elsif p_op='confirm' and r.status='confirm' and p_revision=r.revision then
  -- Deterministic lock ordering prevents two trades mutating the same save
  -- simultaneously. Save RPC uses the same row lock and revision contract.
  perform 1 from rb_evolution_cloud.progress where user_id in (r.host,r.guest) order by user_id for update;
  select * into h from rb_evolution_cloud.progress where user_id=r.host;
  select * into g from rb_evolution_cloud.progress where user_id=r.guest;
  if h.state#>>'{progress,levelCurve}' is distinct from g.state#>>'{progress,levelCurve}' then
   update rb_evolution_online.trades set status='cancelled',revision=revision+1 where code=c returning * into r;
   return rb_evolution_online.trade_project(r,seat)||'{"reason":"curve-mismatch"}'::jsonb;
  end if;
  if not rb_evolution_online.eligible(h.state,r.offered,r.requested) or not rb_evolution_online.eligible(g.state,r.requested,r.offered) then
   update rb_evolution_online.trades set status='cancelled',revision=revision+1 where code=c returning * into r;
   return rb_evolution_online.trade_project(r,seat)||'{"reason":"ineligible"}'::jsonb;
  end if;
  if r.host_review_revision<>h.revision or r.guest_review_revision<>g.revision then
   update rb_evolution_online.trades set host_revision=null,guest_revision=null,revision=revision+1,host_review_revision=h.revision,guest_review_revision=g.revision,
    offered_xp=(h.state#>>array['progress','xp',r.offered])::integer,requested_xp=(g.state#>>array['progress','xp',r.requested])::integer where code=c returning * into r;
   return rb_evolution_online.trade_project(r,seat)||'{"reason":"save-changed"}'::jsonb;
  end if;
  if (seat=0 and r.host_revision is null) or (seat=1 and r.guest_revision is null) then
   update rb_evolution_online.trades set host_revision=case when seat=0 then h.revision else host_revision end,
    guest_revision=case when seat=1 then g.revision else guest_revision end,revision=revision+1 where code=c returning * into r;
  end if;
  if r.host_revision is not null and r.guest_revision is not null then
   hx:=h.state#>'{progress,xp}';gx:=g.state#>'{progress,xp}';hxp:=hx->r.offered;gxp:=gx->r.requested;
   update rb_evolution_cloud.progress set state=jsonb_set(h.state,'{progress,xp}',(hx-r.offered)||jsonb_build_object(r.requested,gxp)),revision=h.revision+1 where user_id=r.host;
   update rb_evolution_cloud.progress set state=jsonb_set(g.state,'{progress,xp}',(gx-r.requested)||jsonb_build_object(r.offered,hxp)),revision=g.revision+1 where user_id=r.guest;
   insert into rb_evolution_cloud.trade_tombstone(user_id,species_id) values(r.host,r.offered),(r.guest,r.requested) on conflict do nothing;
   delete from rb_evolution_cloud.trade_tombstone where (user_id=r.host and species_id=r.requested) or (user_id=r.guest and species_id=r.offered);
   update rb_evolution_online.trades set status='complete',revision=revision+1 where code=c returning * into r;
  end if;
 end if;
 return rb_evolution_online.trade_project(r,seat);
end;
$$;

commit;
