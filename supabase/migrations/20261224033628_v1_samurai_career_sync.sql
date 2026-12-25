-- Only unranked Havoc career progression. Never writes XP, money, scores, or existing presets.
begin;
create schema if not exists rb_havoc_career;
revoke all on schema rb_havoc_career from public, anon, authenticated;
grant usage on schema rb_havoc_career to authenticated;

create table rb_havoc_career.progress (
 user_id uuid primary key references auth.users(id) on delete cascade,
 revision bigint not null default 0 check (revision>=0),
 state jsonb not null default '{"version":1,"focus":null,"schools":{}}'::jsonb
 check (jsonb_typeof(state)='object' and state->>'version'='1' and jsonb_typeof(state->'schools')='object')
);
create table rb_havoc_career.events (
 user_id uuid not null references auth.users(id) on delete cascade,
 event_id uuid not null,
 action text not null check(action in ('battle','learn','equip')),
 school text not null check(school in ('earth','water','air','fire','light','dark','necromancer','summoner')),
 node integer,
 primary key(user_id,event_id)
);
alter table rb_havoc_career.progress enable row level security;
alter table rb_havoc_career.events enable row level security;
revoke all on all tables in schema rb_havoc_career from public, anon, authenticated;

-- The only mutation boundary is a narrow RPC. The caller supplies no owner,
-- no trusted owner override, no masks, no battle totals, no XP; the server derives each transition.
-- CPU battles are still client-reported, unranked and have no redeemable value.
create function rb_havoc_career.apply_event(p_owner uuid,p_action text,p_school text,p_node integer,p_event_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid();
 curr jsonb:='{"version":1,"focus":null,"schools":{}}'::jsonb;
 rev bigint:=0;
 entry jsonb; focus text; battles integer; skills integer; slot integer; needs integer;
 count_skills integer; focus_mask integer; reason text:=''; previous rb_havoc_career.events%rowtype;
begin
 if uid is null or uid is distinct from p_owner then raise exception 'Rich ID scope mismatch' using errcode='42501'; end if;
 if p_action='read' then
  select p.state,p.revision into curr,rev from rb_havoc_career.progress p where p.user_id=uid;
  return jsonb_build_object('owner',uid,'state',coalesce(curr,'{"version":1,"focus":null,"schools":{}}'::jsonb),'revision',coalesce(rev,0),'accepted',true,'reason','');
 end if;
 if p_action is null or p_action not in ('battle','learn','equip') or p_school is null or p_school not in ('earth','water','air','fire','light','dark','necromancer','summoner') or p_event_id is null
  or (p_action='battle' and p_node is not null)
  or (p_action='learn' and (p_node is null or p_node not between 0 and 9))
  or (p_action='equip' and (p_node is null or p_node not between -1 and 9)) then
  raise exception 'Invalid career event' using errcode='22023';
 end if;
 insert into rb_havoc_career.progress(user_id) values(uid) on conflict do nothing;
 select p.state,p.revision into curr,rev from rb_havoc_career.progress p where p.user_id=uid for update;
 select * into previous from rb_havoc_career.events e where e.user_id=uid and e.event_id=p_event_id;
 if found then
  if previous.action<>p_action or previous.school<>p_school or previous.node is distinct from p_node then
   return jsonb_build_object('owner',uid,'state',curr,'revision',rev,'accepted',false,'reason','Event identity conflict');
  end if;
  return jsonb_build_object('owner',uid,'state',curr,'revision',rev,'accepted',true,'reason','Already saved');
 end if;
 entry:=coalesce(curr->'schools'->p_school,'{"battles":0,"skills":0,"slot":-1}'::jsonb);
 battles:=(entry->>'battles')::integer; skills:=(entry->>'skills')::integer; slot:=(entry->>'slot')::integer;
 count_skills:=bit_count(skills::bit(10));focus:=curr->>'focus';focus_mask:=coalesce((curr->'schools'->focus->>'skills')::integer,0);
 if p_action in ('battle','learn') and focus is not null and focus<>p_school and focus_mask<>1023 and skills<>1023 then
  reason:='Master the current school first';
 elsif p_action='battle' then
  if battles>=100 then reason:='School already has 100 battles'; else battles:=battles+1;focus:=p_school; end if;
 elsif p_action='learn' then
  needs:=case p_node when 0 then 0 when 1 then 1 when 2 then 1 when 3 then 2 when 4 then 2 when 5 then 4 when 6 then 4 when 7 then 48 when 8 then 72 when 9 then 72 end;
  if (skills & (1<<p_node))<>0 then
   -- A second device can select a node already learned without spending again.
   slot:=p_node;
  elsif (skills & needs)<>needs then reason:='Learn prerequisites first';
  elsif count_skills>=least(10,battles/10) then reason:='No earned skill points available';
  else skills:=skills | (1<<p_node);slot:=p_node;focus:=case when skills=1023 then null else p_school end;
  end if;
 elsif p_action='equip' then
  if p_node<>-1 and (skills & (1<<p_node))=0 then reason:='Skill not learned';else slot:=p_node;end if;
 end if;
 if reason<>'' then return jsonb_build_object('owner',uid,'state',curr,'revision',rev,'accepted',false,'reason',reason);end if;
 curr:=jsonb_set(curr,array['schools',p_school],jsonb_build_object('battles',battles,'skills',skills,'slot',slot),true);
 curr:=jsonb_set(curr,array['focus'],coalesce(to_jsonb(focus),'null'::jsonb),true);
 insert into rb_havoc_career.events(user_id,event_id,action,school,node) values(uid,p_event_id,p_action,p_school,p_node);
 update rb_havoc_career.progress set state=curr,revision=revision+1 where user_id=uid returning revision into rev;
 return jsonb_build_object('owner',uid,'state',curr,'revision',rev,'accepted',true,'reason','');
end $$;
revoke all on function rb_havoc_career.apply_event(uuid,text,text,integer,uuid) from public,anon,authenticated;
grant execute on function rb_havoc_career.apply_event(uuid,text,text,integer,uuid) to authenticated;
create function public.rb_samurai_career_sync(p_owner uuid,p_action text,p_school text default null,p_node integer default null,p_event_id uuid default null)
returns jsonb language sql security invoker set search_path='' as $$
 select rb_havoc_career.apply_event(p_owner,p_action,p_school,p_node,p_event_id)
$$;
revoke all on function public.rb_samurai_career_sync(uuid,text,text,integer,uuid) from public,anon,authenticated;
grant execute on function public.rb_samurai_career_sync(uuid,text,text,integer,uuid) to authenticated;
commit;
