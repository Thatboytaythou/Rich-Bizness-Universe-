-- Earned roster duels: use account checkpoint snapshots, never client-provided stats.
-- Keep the existing normalized practice mode; no account or financial records are migrated.
begin;
create or replace function rb_evolution_online.trained_team(ids text[],owner_id uuid)
returns jsonb language plpgsql stable security invoker set search_path=pg_catalog as $$
declare p jsonb;c jsonb;u jsonb;r jsonb:='[]';sid text;xp integer;stage integer;growth integer;lvl integer;hp integer;atk integer;def integer;spd integer;bond boolean;
begin
 if owner_id is null or owner_id is distinct from auth.uid() or array_ndims(ids) is distinct from 1 or cardinality(ids) not between 1 and 3 or (select count(distinct x) from unnest(ids) x)<>cardinality(ids) then return null;end if;
 select state->'progress' into p from rb_evolution_cloud.progress where user_id=owner_id;
 if p is null or p->>'levelCurve' is distinct from '2' then return null;end if;
 foreach sid in array ids loop
  if not (p->'xp' ? sid) then return null;end if;
  select meta into c from rb_evolution_online.catalog where catalog.id=sid;
  if c is null then return null;end if;
  xp:=(p->'xp'->>sid)::integer;lvl:=least(100,1+xp);
  stage:=case when xp>=90 then 4 when xp>=64 then 3 when xp>=36 then 2 when xp>=17 then 1 else 0 end;
  growth:=least(99-(array[0,17,36,64,90])[stage+1],greatest(0,xp-(array[0,17,36,64,90])[stage+1]));
  u:=c->'unit'; hp:=(u->>'maxHp')::integer+(stage-3)*32+growth;
  atk:=(u->>'attack')::integer+(stage-3)*8+least(6,growth/4);
  def:=(u->>'defense')::integer+(stage-3)*5+least(4,growth/6);
  spd:=(u->>'speed')::integer+(stage-3)*2;
  bond:=stage>=2 and coalesce(p->'paths'->>sid='guardian',false);
  if bond then hp:=hp+case when stage=2 then 22 else 35 end;def:=def+case when stage=2 then 9 else 14 end;atk:=atk-case when stage=2 then 4 else 5 end;spd:=spd-case when stage=2 then 2 else 3 end;end if;
  u:=u||jsonb_build_object('level',lvl,'stage',stage,'maxHp',hp,'hp',hp,'attack',atk,'defense',def,'speed',spd);
  if stage=4 then u:=u||'{"masterUsed":[]}'::jsonb;end if;
  if bond then u:=u||'{"path":"guardian"}'::jsonb;end if;
  r:=r||jsonb_build_array(u);
 end loop;
 return r;
end $$;
revoke all on function rb_evolution_online.trained_team(text[],uuid) from public,anon,authenticated;

-- Derive unlocked arts from the frozen server snapshot; normalized modes keep the original catalog.
create or replace function rb_evolution_online.trained_move(u jsonb,c jsonb,cmd text)
returns jsonb language plpgsql immutable security invoker set search_path=pg_catalog as $$
declare st integer:=(u->>'stage')::integer;lvl integer:=(u->>'level')::integer;ti integer;ro text;pow integer;title text;name text;effects jsonb:='[]';pierce boolean:=false;heal integer:=0;shield integer:=0;echo integer:=0;m jsonb;
begin
 if cmd ~ '^master:[1-3]$' then
  ti:=right(cmd,1)::integer;
  if st<>4 or lvl<(array[91,95,100])[ti] or coalesce(u->'masterUsed','[]') @> jsonb_build_array(ti) then return null;end if;
  ro:=case when u->>'path'='guardian' then 'guardian' else c->>'role' end;
  pow:=38+ti*12;
  case ro
   when 'striker' then title:=(array['Razor Edge','Rend Armor','Cataclysm Break'])[ti];pow:=pow+(array[8,13,20])[ti];pierce:=ti>=2;effects:=case ti when 1 then '["mark"]'::jsonb when 3 then '["stagger"]'::jsonb else '[]'::jsonb end;
   when 'guardian' then title:=(array['Iron Will','Citadel Guard','Immortal Aegis'])[ti];shield:=(array[18,30,48])[ti];heal:=case when ti=3 then 20 else 0 end;effects:='["cleanse"]';
   when 'mystic' then title:=(array['Soul Renewal','Astral Pact','Celestial Rebirth'])[ti];heal:=(array[16,24,35])[ti];echo:=case when ti>=2 then ti else 0 end;effects:='["drain"]';
   when 'swift' then title:=(array['Flash Impact','Phantom Step','Eclipse Rush'])[ti];effects:=case when ti=2 then '["evade","stagger"]'::jsonb else '["evade"]'::jsonb end;pow:=pow+case when ti=3 then 12 else 0 end;
   else return null;
  end case;
  return jsonb_build_object('name','Mastery · '||title,'cost',3+ti,'power',pow,'pierce',pierce,'effects',effects,'heal',heal,'shield',shield,'echo',echo,'master',ti);
 end if;
 if cmd ~ '^art:[1-3]$' and st<right(cmd,1)::integer then return null;end if;
 if cmd='move:3' and st<1 or cmd='move:4' and st<2 then return null;end if;
 if cmd='art:3' and (u->>'megaUsed')::boolean then return null;end if;
 m:=c->'moves'->cmd;
 if m is null then return null;end if;
 if u->>'path'='guardian' and cmd in ('art:2','art:3','move:4') then
  ti:=right(cmd,1)::integer;
  name:=case u->>'id' when 'pyre-drake' then (array['Magma Fortress','Volcanic Sovereign','Ember Rampart'])[ti-1] when 'aqua-wyvern' then (array['Pearl Bastion','Abyssal Citadel','Tidal Bulwark'])[ti-1] when 'dune-fang' then (array['Geode Sentinel','Desert Aegis','Amber Rampart'])[ti-1] end;
  if name is null then return null;end if;
  if cmd='move:4' then m:=m||jsonb_build_object('name',name,'power',29,'pierce',false,'effects','["shield","cleanse"]'::jsonb);
  else m:=m||jsonb_build_object('name',name,'power',case ti when 2 then 34 else 43 end,'pierce',false,'effects',case ti when 2 then '["shield","cleanse"]'::jsonb else '["shield","heal","cleanse"]'::jsonb end);end if;
 end if;
 return m;
end $$;
revoke all on function rb_evolution_online.trained_move(jsonb,jsonb,text) from public,anon,authenticated;

create or replace function rb_evolution_online.act(s jsonb,seat integer,cmd text,t bigint) returns jsonb
language plpgsql stable set search_path=pg_catalog as $$
declare
 other integer:=1-seat; ai integer:=(s->'active'->>seat)::integer; di integer:=(s->'active'->>other)::integer;
 team jsonb:=s->'teams'->seat; rivals jsonb:=s->'teams'->other;
 a jsonb:=team->ai; d jsonb:=rivals->di; cat jsonb; enemycat jsonb; m jsonb; e text;
 focus integer:=(s->'focus'->>seat)::integer; cost integer; power integer; damage integer:=0; absorbed integer;
 heal integer:=0; shield integer:=0; burn boolean:=false; drain boolean:=false; mark boolean:=false;
 stagger boolean:=false; nextidx integer; n integer; hp integer; previous_hp integer; action_label text;
 source_id text:=a->>'id'; target_id text:=d->>'id'; result jsonb; actions jsonb:='[]'::jsonb; done boolean:=false; winner integer;
begin
 if s->>'status'<>'playing' or cmd is null or length(cmd)>20 or (s->>'turn')::integer<>seat then return s;end if;
 if cmd ~ '^swap:[0-2]$' then
  nextidx:=right(cmd,1)::integer;
  if nextidx>=jsonb_array_length(team) or nextidx=ai or (team->nextidx->>'hp')::integer<=0 then return s; end if;
  if (a->>'stagger')::boolean then
   a:=a||'{"stagger":false}'::jsonb;team:=jsonb_set(team,array[ai::text],a);action_label:='Staggered';
  else
   a:=a||'{"guard":false}'::jsonb;team:=jsonb_set(team,array[ai::text],a);ai:=nextidx;a:=team->ai;
   action_label:='Switch to '||(a->>'id');
  end if;
 else
  select meta into cat from rb_evolution_online.catalog where id=a->>'id';
  select meta into enemycat from rb_evolution_online.catalog where id=d->>'id';
  m:=case when s->>'format'='trained' then rb_evolution_online.trained_move(a,cat,cmd) else cat->'moves'->cmd end;
  if m is null or (m->>'cost')::integer>focus or cmd='art:3' and (a->>'megaUsed')::boolean then return s;end if;
  action_label:=m->>'name';
  a:=a||'{"guard":false}'::jsonb;
  if (a->>'stagger')::boolean and cmd<>'guard' then
   a:=a||'{"stagger":false}'::jsonb;action_label:='Staggered';
  elsif cmd='guard' then
   a:=a||'{"guard":true}'::jsonb;focus:=least(6,focus+2);
  else
   cost:=(m->>'cost')::integer;power:=(m->>'power')::integer;
   focus:=greatest(0,focus-cost);if cmd='strike' then focus:=least(6,focus+1);end if;
   if cmd='art:3' then a:=a||'{"megaUsed":true}'::jsonb;end if;
   if m ? 'master' then
    a:=a||jsonb_build_object('masterUsed',coalesce(a->'masterUsed','[]')||jsonb_build_array((m->>'master')::integer));
   end if;
   for e in select jsonb_array_elements_text(m->'effects') loop
    case e
      when 'burn' then burn:=true;
      when 'mark' then mark:=true;
      when 'drain' then drain:=true;
      when 'stagger' then stagger:=true;
      when 'heal' then heal:=case when cmd='signature' then 48 when cmd like 'art:%' then 20+right(cmd,1)::integer*9 when cmd='move:4' then 32 when cmd='move:3' then 24 else 16 end;
      when 'shield' then shield:=case when cmd='signature' then 48 when cmd like 'art:%' then 18+right(cmd,1)::integer*9 when cmd='move:4' then 33 when cmd='move:3' then 24 else 15 end;
      when 'evade' then a:=a||'{"evade":1}'::jsonb;
      when 'cleanse' then a:=a||'{"burn":0,"mark":0,"stagger":false}'::jsonb;
      when 'echo' then a:=a||jsonb_build_object('echo',greatest((a->>'echo')::integer,case when cmd in ('art:3','move:4') then 3 else 2 end));
      else null;
    end case;
   end loop;
   if m ? 'master' then
    heal:=(m->>'heal')::integer;shield:=(m->>'shield')::integer;
    a:=a||jsonb_build_object('echo',greatest((a->>'echo')::integer,(m->>'echo')::integer));
   end if;
   if heal>0 then a:=a||jsonb_build_object('hp',least((a->>'maxHp')::integer,(a->>'hp')::integer+heal));end if;
   if shield>0 then a:=a||jsonb_build_object('shield',least(100,(a->>'shield')::integer+shield));end if;
   damage:=greatest(5,round((power+(a->>'attack')::numeric*.65-(d->>'defense')::numeric*.42)*rb_evolution_online.affinity(cat->>'element',enemycat->>'element'))::integer);
   if (d->>'mark')::integer>0 then damage:=round(damage*1.2)::integer;d:=d||jsonb_build_object('mark',(d->>'mark')::integer-1);end if;
   if (d->>'evade')::integer>0 then damage:=greatest(2,ceil(damage*.45)::integer);d:=d||'{"evade":0}'::jsonb;end if;
   if (d->>'guard')::boolean then damage:=greatest(2,ceil(damage*.45)::integer);end if;
   if not (m->>'pierce')::boolean then absorbed:=least((d->>'shield')::integer,damage);d:=d||jsonb_build_object('shield',(d->>'shield')::integer-absorbed);damage:=damage-absorbed;end if;
   damage:=least(damage,(d->>'hp')::integer);d:=d||jsonb_build_object('hp',(d->>'hp')::integer-damage);
   if drain then a:=a||jsonb_build_object('hp',least((a->>'maxHp')::integer,(a->>'hp')::integer+ceil(damage*.55)::integer));end if;
   if damage>0 and not (d->>'guard')::boolean then
    if burn then d:=d||jsonb_build_object('burn',greatest(2,(d->>'burn')::integer));end if;
    if mark then d:=d||jsonb_build_object('mark',greatest(2,(d->>'mark')::integer));end if;
    if stagger then d:=d||'{"stagger":true}'::jsonb;end if;
   end if;
   actions:=actions||jsonb_build_array(jsonb_build_object('kind','hit','target',other,'damage',damage));
  end if;
 end if;
 -- Status effects resolve after the acting trainer's own turn.
 if (a->>'burn')::integer>0 and (a->>'hp')::integer>0 then
  hp:=least(8,(a->>'hp')::integer);a:=a||jsonb_build_object('hp',(a->>'hp')::integer-hp,'burn',(a->>'burn')::integer-1);
  actions:=actions||jsonb_build_array(jsonb_build_object('kind','burn','target',seat,'damage',hp));
 end if;
 if (a->>'echo')::integer>0 and (a->>'hp')::integer>0 then
  hp:=least(16,(d->>'hp')::integer);d:=d||jsonb_build_object('hp',(d->>'hp')::integer-hp);
  a:=a||jsonb_build_object('echo',(a->>'echo')::integer-1);
  actions:=actions||jsonb_build_array(jsonb_build_object('kind','echo','target',other,'damage',hp));
 end if;
 team:=jsonb_set(team,array[ai::text],a);rivals:=jsonb_set(rivals,array[di::text],d);
 if (a->>'hp')::integer<=0 then
  select min(ord::integer)-1 into nextidx from jsonb_array_elements(team) with ordinality q(u,ord) where (u->>'hp')::integer>0;
  if nextidx is null then done:=true;winner:=other;else ai:=nextidx;end if;
 end if;
 if (d->>'hp')::integer<=0 then
  select min(ord::integer)-1 into nextidx from jsonb_array_elements(rivals) with ordinality q(u,ord) where (u->>'hp')::integer>0;
  if nextidx is null then if done then winner:=-1;else done:=true;winner:=seat;end if;else di:=nextidx;end if;
 end if;
 result:=jsonb_set(jsonb_set(s,array['teams',seat::text],team),array['teams',other::text],rivals);
 result:=jsonb_set(jsonb_set(result,array['active',seat::text],to_jsonb(ai)),array['active',other::text],to_jsonb(di));
 result:=jsonb_set(result,array['focus',seat::text],to_jsonb(focus));
 n:=(s->>'rev')::integer+1;
 if n>=201 and not done then
  done:=true;winner:=-1; -- bounded draw, no fake result or rewards
 end if;
 return result||jsonb_build_object('status',case when done then 'complete' else 'playing' end,'rev',n,'turn',other,'deadline',t+30000,
  'winner',winner,'last',jsonb_build_object('actor',seat,'source',source_id,'target',target_id,'skipped',action_label='Staggered','move',cmd,'label',action_label,'events',actions,'at',t));
end;
$$;

create or replace function rb_evolution_online.duel(p_op text,p_code text default null,p_team text[] default null,p_move text default null,p_revision integer default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare uid uuid:=auth.uid(); c text:=upper(trim(coalesce(p_code,''))); r rb_evolution_online.duels%rowtype;
 s jsonb; team jsonb; seat integer;t bigint;trained boolean:=coalesce(left(p_op,8)='trained-',false);op text:=case when left(p_op,8)='trained-' then substr(p_op,9) else p_op end;
begin
 if uid is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then return '{"ok":false,"reason":"sign-in"}';end if;
 if op='health' then return '{"ok":true,"ready":true}';end if;
 if op is null or op not in ('create','join','resume','state','move','leave') then return '{"ok":false,"reason":"invalid"}';end if;
 if op in ('create','join','resume') then
  perform pg_advisory_xact_lock(hashtextextended(uid::text,59301));
  select * into r from rb_evolution_online.duels where (host=uid or guest=uid) and expires_at>clock_timestamp() and state->>'status'<>'complete' order by created_at desc limit 1 for update;
  if found then
   if coalesce(r.state->>'format','practice')<>(case when trained then 'trained' else 'practice' end) then return '{"ok":false,"reason":"active-other-mode"}'::jsonb;end if;
   if op='join' and c<>r.code then return '{"ok":false,"reason":"active-room"}';end if;
   t:=floor(extract(epoch from clock_timestamp())*1000)::bigint;s:=rb_evolution_online.timeout(r.state,t);
   if s is distinct from r.state then update rb_evolution_online.duels set state=s where code=r.code;end if;
   return rb_evolution_online.project(s,r.code,case when r.host=uid then 0 else 1 end,r.guest is not null,t);
  end if;
  if op='resume' then return '{"ok":false,"reason":"unavailable"}';end if;
  team:=case when trained then rb_evolution_online.trained_team(p_team,uid) else rb_evolution_online.make_team(p_team) end;
  if team is null then return jsonb_build_object('ok',false,'reason',case when trained then 'invalid-trained-team' else 'invalid-team' end);end if;
  if op='create' then
   if (select count(*) from rb_evolution_online.duels where host=uid and created_at>clock_timestamp()-interval '15 minutes')>=8 then return '{"ok":false,"reason":"rate-limit"}';end if;
   s:=jsonb_build_object('status','waiting','rev',0,'turn',0,'teams',jsonb_build_array(team,null),'active',jsonb_build_array(0,0),'focus',jsonb_build_array(3,3),'winner',null,'last',null,'deadline',null);
   if trained then s:=s||'{"format":"trained"}'::jsonb;end if;
   loop c:=upper(substr(replace(gen_random_uuid()::text,'-',''),1,16));
    insert into rb_evolution_online.duels(code,host,state) values(c,uid,s) on conflict(code) do nothing returning * into r;exit when found;end loop;
   return rb_evolution_online.project(s,c,0,false,floor(extract(epoch from clock_timestamp())*1000)::bigint);
  end if;
 end if;
 if c !~ '^[A-F0-9]{16}$' then return '{"ok":false,"reason":"unavailable"}';end if;
 select * into r from rb_evolution_online.duels where code=c and expires_at>clock_timestamp() for update;
 if not found or r.expires_at<=clock_timestamp() then return '{"ok":false,"reason":"unavailable"}';end if;
 if coalesce(r.state->>'format','practice')<>(case when trained then 'trained' else 'practice' end) then return '{"ok":false,"reason":"wrong-format"}'::jsonb;end if;
 t:=floor(extract(epoch from clock_timestamp())*1000)::bigint;s:=r.state;
 if op='join' and r.host<>uid and r.guest is null and s->>'status'='waiting' then
  r.guest:=uid;s:=jsonb_set(s,'{teams,1}',team)||jsonb_build_object('status','playing','rev',1,'turn',floor(random()*2)::integer,'deadline',t+30000);
  update rb_evolution_online.duels set guest=uid,state=s where code=c;
 elsif uid<>r.host and uid is distinct from r.guest then return '{"ok":false,"reason":"unavailable"}';end if;
 seat:=case when r.host=uid then 0 else 1 end;
 s:=rb_evolution_online.timeout(s,t);
 if op='move' and p_revision=(s->>'rev')::integer then s:=rb_evolution_online.act(s,seat,p_move,t);
 elsif op='leave' and s->>'status'<>'complete' then
  s:=s||jsonb_build_object('status','complete','rev',(s->>'rev')::integer+1,'winner',case when r.guest is null then -1 else 1-seat end,
   'last',jsonb_build_object('actor',seat,'move','leave','label','Trainer forfeited','events','[]'::jsonb,'at',t));
 end if;
 if s is distinct from r.state then update rb_evolution_online.duels set state=s where code=c;end if;
 return rb_evolution_online.project(s,c,seat,r.guest is not null,t);
end;
$$;

-- Existing private function grant is retained, helpers remain inaccessible.
revoke all on function rb_evolution_online.act(jsonb,integer,text,bigint),rb_evolution_online.trained_team(text[],uuid),rb_evolution_online.trained_move(jsonb,jsonb,text) from public,anon,authenticated;
commit;
