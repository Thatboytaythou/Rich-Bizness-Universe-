-- Ranked Stage III: additive, versioned rules. Ranked Stage II has a 10s window and 24 Aura per correct guard to allow HTTP latency. v1/v2 matches and receipts stay intact.
begin;
alter table rb_samurai_net.competitive_duels drop constraint competitive_duels_rules_version_check;
alter table rb_samurai_net.competitive_duels add constraint competitive_duels_rules_version_check check(rules_version in (1,2,3));
alter table rb_samurai_net.competitive_duels
 add column awake_stage integer[] not null default array[0,0],
 add column awake_started integer[] not null default array[0,0],
 add column awake_until integer[] not null default array[0,0],
 add column awake_ready integer[] not null default array[0,0],
 add column ultimate_ready integer[] not null default array[0,0],
 add column ultimate_serial integer[] not null default array[0,0],
 add column ultimate_next integer[] not null default array[0,0],
 add column ultimate_total integer[] not null default array[0,0],
 add column ultimate_damage integer[] not null default array[0,0],
 add column ultimate_eligible boolean[] not null default array[false,false],
 add column stage3_at integer[] not null default array[-100,-100],
 add column stage3_wire jsonb[] not null default array[null::jsonb,null::jsonb];
create table rb_samurai_net.competitive_form_catalog(school text primary key check(school in ('earth','water','air','fire','light','dark','necromancer','summoner')),plan jsonb not null);
alter table rb_samurai_net.competitive_form_catalog enable row level security;
revoke all on rb_samurai_net.competitive_form_catalog from public,anon,authenticated;
insert into rb_samurai_net.competitive_form_catalog(school,plan) values
 ('earth','{"ultimate":{"name":"Titan Rupture","tip":"Two ground fault lines, with a short defensive brace.","recovery":470,"brace":580,"pulses":[{"delay":185,"damage":15,"reach":82,"target":"ground","push":6,"stun":230,"hitHeal":0},{"delay":410,"damage":20,"reach":108,"target":"ground","push":24,"stun":360,"hitHeal":0}]},"awake":{"name":"Titan Armor","tip":"Take 30% less strike damage, with heavier footing.","speed":0.86,"jump":1,"dash":0,"wind":1,"armor":0.7,"damage":0,"heal":0,"stagger":0,"zeroChip":false,"spirit":false},"evolve":{"name":"Mountain Colossus","tip":"Stage II: 50% strike armor, heavier hits, longer power stagger.","speed":0.94,"jump":1,"dash":0,"wind":1,"armor":0.5,"damage":2,"heal":0,"stagger":90,"zeroChip":false,"spirit":false,"powerDamage":0,"powerStagger":100,"powerHeal":0,"spiritPower":4,"spiritCadence":650},"third":null}'::jsonb),
 ('water','{"ultimate":{"name":"Leviathan Tide","tip":"Recover health, then wash the arena with two ground waves.","recovery":420,"heal":10,"pulses":[{"delay":150,"damage":11,"reach":92,"target":"ground","push":5,"stun":230,"hitHeal":6},{"delay":370,"damage":16,"reach":112,"target":"ground","push":18,"stun":290,"hitHeal":5}]},"awake":{"name":"Leviathan Flow","tip":"Recover 3 HP per clean melee hit; move faster.","speed":1.14,"jump":1,"dash":0,"wind":1,"armor":1,"damage":0,"heal":3,"stagger":0,"zeroChip":false,"spirit":false},"evolve":{"name":"Abyssal Leviathan","tip":"Stage II: heal 5 HP on clean melee, 2 HP on elemental contact, 22% faster.","speed":1.22,"jump":1,"dash":0,"wind":1,"armor":0.9,"damage":0,"heal":5,"stagger":0,"zeroChip":false,"spirit":false,"powerDamage":0,"powerStagger":0,"powerHeal":2,"spiritPower":4,"spiritCadence":650},"third":{"name":"Frozen Empress","push":2,"lift":0,"stun":480}}'::jsonb),
 ('air','{"ultimate":{"name":"Tempest Crown","tip":"Rise into the air and launch two wind rings around you.","recovery":410,"lift":600,"pulses":[{"delay":145,"damage":14,"reach":65,"target":"near","push":6,"stun":220,"hitHeal":0},{"delay":360,"damage":17,"reach":83,"target":"near","push":19,"stun":330,"hitHeal":0}]},"awake":{"name":"Tempest Form","tip":"Run 28% faster, jump higher and dash farther.","speed":1.28,"jump":1.25,"dash":12,"wind":1,"armor":1,"damage":0,"heal":0,"stagger":0,"zeroChip":false,"spirit":false},"evolve":{"name":"Storm Emperor","tip":"Stage II: 47% faster travel, higher leaps, longer dashes and faster attacks.","speed":1.47,"jump":1.4,"dash":21,"wind":0.92,"armor":1,"damage":0,"heal":0,"stagger":0,"zeroChip":false,"spirit":false,"powerDamage":0,"powerStagger":60,"powerHeal":0,"spiritPower":4,"spiritCadence":650},"third":{"name":"Celestial Tempest","push":8,"lift":236,"stun":325}}'::jsonb),
 ('fire','{"ultimate":{"name":"Solar Cataclysm","tip":"Step into a close shockwave, then unleash a second blast.","recovery":450,"step":18,"pulses":[{"delay":140,"damage":17,"reach":52,"target":"near","push":9,"stun":230,"hitHeal":0},{"delay":370,"damage":20,"reach":72,"target":"near","push":23,"stun":360,"hitHeal":0}]},"awake":{"name":"Inferno Form","tip":"Clean melee hits ignite for 3 extra damage.","speed":1.08,"jump":1,"dash":0,"wind":1,"armor":1,"damage":3,"heal":0,"stagger":0,"zeroChip":false,"spirit":false},"evolve":{"name":"Solar Dragon","tip":"Stage II: +5 melee damage, +2 fire contact damage, faster steps.","speed":1.24,"jump":1,"dash":0,"wind":0.9,"armor":1,"damage":5,"heal":0,"stagger":0,"zeroChip":false,"spirit":false,"powerDamage":2,"powerStagger":0,"powerHeal":0,"spiritPower":4,"spiritCadence":650},"third":{"name":"Inferno Dragon","push":23,"lift":175,"stun":290}}'::jsonb),
 ('light','{"ultimate":{"name":"Celestial Verdict","tip":"A brief parry protects a delayed pair of directed beams.","recovery":440,"parry":320,"pulses":[{"delay":160,"damage":14,"reach":84,"target":"forward","push":5,"stun":240,"hitHeal":0},{"delay":380,"damage":18,"reach":110,"target":"forward","push":21,"stun":320,"hitHeal":0}]},"awake":{"name":"Radiant Aegis","tip":"Correct blocks take no chip damage.","speed":1.06,"jump":1,"dash":0,"wind":1,"armor":1,"damage":0,"heal":0,"stagger":0,"zeroChip":true,"spirit":false},"evolve":{"name":"Seraph Ascendant","tip":"Stage II: zero chip on correct guard, 15% strike armor and radiant damage.","speed":1.16,"jump":1,"dash":0,"wind":0.9,"armor":0.85,"damage":2,"heal":0,"stagger":0,"zeroChip":true,"spirit":false,"powerDamage":1,"powerStagger":0,"powerHeal":0,"spiritPower":4,"spiritCadence":650},"third":null}'::jsonb),
 ('dark','{"ultimate":{"name":"Event Horizon","tip":"Phase backward and release an expanding singularity centered on you.","recovery":450,"phase":280,"step":-15,"pulses":[{"delay":175,"damage":15,"reach":65,"target":"near","push":9,"stun":240,"hitHeal":0},{"delay":405,"damage":18,"reach":90,"target":"near","push":20,"stun":320,"hitHeal":0}]},"awake":{"name":"Void Shade","tip":"20% faster attack startup and longer dashes.","speed":1,"jump":1,"dash":12,"wind":0.8,"armor":1,"damage":0,"heal":0,"stagger":0,"zeroChip":false,"spirit":false},"evolve":{"name":"Void Sovereign","tip":"Stage II: 36% faster windup, longer dashes, +1 shadow contact damage.","speed":1.19,"jump":1,"dash":24,"wind":0.64,"armor":1,"damage":0,"heal":0,"stagger":0,"zeroChip":false,"spirit":false,"powerDamage":1,"powerStagger":0,"powerHeal":0,"spiritPower":4,"spiritCadence":650},"third":null}'::jsonb),
 ('necromancer','{"ultimate":{"name":"Grave Sovereign","tip":"Mark the rival\u2019s ground position; two eruptions punish anyone who stays.","recovery":490,"pulses":[{"delay":275,"damage":17,"reach":26,"target":"spot","push":0,"stun":300,"hitHeal":0},{"delay":525,"damage":22,"reach":38,"target":"spot","push":22,"stun":380,"hitHeal":0}]},"awake":{"name":"Revenant Crown","tip":"Clean melee hits stagger rivals 120 ms longer.","speed":1,"jump":1,"dash":0,"wind":1,"armor":1,"damage":0,"heal":0,"stagger":120,"zeroChip":false,"spirit":false},"evolve":{"name":"Reaper Monarch","tip":"Stage II: +210 ms melee stagger, +2 melee damage, longer grave stagger and two puppets if none active.","speed":1,"jump":1,"dash":0,"wind":1,"armor":1,"damage":2,"heal":0,"stagger":210,"zeroChip":false,"spirit":false,"powerDamage":0,"powerStagger":110,"powerHeal":0,"spiritPower":4,"spiritCadence":650},"third":null}'::jsonb),
 ('summoner','{"ultimate":{"name":"Astral Legion","tip":"Three spirits strike at increasing radius as long as you stay nearby.","recovery":520,"pulses":[{"delay":120,"damage":9,"reach":48,"target":"near","push":4,"stun":160,"hitHeal":0},{"delay":300,"damage":10,"reach":60,"target":"near","push":7,"stun":200,"hitHeal":0},{"delay":510,"damage":17,"reach":80,"target":"near","push":23,"stun":340,"hitHeal":0}]},"awake":{"name":"Astral Host","tip":"Clean melee hits call a short-range spirit follow-up; 650 ms recharge.","speed":1.08,"jump":1,"dash":0,"wind":1,"armor":1,"damage":0,"heal":0,"stagger":0,"zeroChip":false,"spirit":true},"evolve":{"name":"Astral Dominion","tip":"Stage II: stronger spirit follow-ups, faster recharge and more speed.","speed":1.22,"jump":1,"dash":0,"wind":1,"armor":1,"damage":0,"heal":0,"stagger":0,"zeroChip":false,"spirit":true,"powerDamage":1,"powerStagger":0,"powerHeal":0,"spiritPower":6,"spiritCadence":420},"third":{"name":"Spirit Queen","push":14,"lift":-245,"stun":365}}'::jsonb);
create or replace function rb_samurai_net.competitive_core(
 p_rules integer, p_action text, p_match uuid, p_seq integer, p_axis integer,
 p_guard integer, p_move text, p_fighter text, p_school text
) returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 u uuid:=auth.uid(); m rb_samurai_net.matches%rowtype; d rb_samurai_net.competitive_duels%rowtype;
 ts timestamptz; target integer; i integer; j integer; idx integer; move_name text; reach integer; damage integer; lane integer; lift integer;
 damage_taken integer[]; hit_side boolean[]; blocked boolean; height integer[]; dx integer[]; oldx integer[]; oldhp integer[];
 plan jsonb; pulse jsonb; entry jsonb; next_pulses jsonb; summon jsonb; next_summons jsonb;
 skill_slot integer; face integer; cost integer; delay_tick integer; span_tick integer; idx_ready integer;
 elapsed integer; cursor_x integer; radius integer; prior_cursor integer; hit_left integer; hit_right integer; kind text; hit boolean; move_id text; is_summon boolean;
 healed integer[]; pushed integer[]; struck integer[]; oldheight integer[]; reflected integer;
 fusion_partner text; fusion_primary text; pulse_school text; fusion_move text; branch text; is_fusion boolean; is_finisher boolean; fusion_chain_clean boolean;
 form_plans jsonb[]; mods jsonb[]; third jsonb; is_ultimate boolean; stage_pending boolean[]; stage_anchor jsonb[];
 status text:='ok'; accepted boolean:=false; fresh_join boolean:=false; readonly_join boolean:=false; day date; receipt_created boolean; out jsonb;
begin
 if u is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then return jsonb_build_object('error','signin_required'); end if;
 if p_action='board' then
  select jsonb_build_object('standings',coalesce((select jsonb_agg(to_jsonb(b)) from (
   select alias,wins,losses,draws,wins::bigint*3+draws as points,user_id=u as mine from rb_samurai_net.competitive_players
   where wins+losses+draws>0 order by wins::bigint*3+draws desc,wins desc,losses,alias limit 50) b),'[]'::jsonb)) into out;
  return out;
 end if;
 if p_action is null or p_action not in ('join','input') or p_match is null then return jsonb_build_object('error','invalid_action'); end if;
 if p_action='join' and (p_fighter is null or p_fighter not in ('original','rival','style:flash','style:iron','style:comet','element:earth','element:water','element:air','element:fire','element:light','element:dark','element:necromancer','element:summoner') or p_school is null or p_school not in ('earth','water','air','fire','light','dark','necromancer','summoner') or p_seq is not null or p_axis is not null or p_guard is not null or p_move is not null) then return jsonb_build_object('error','invalid_build'); end if;
 if p_action='input' and (p_seq is null or p_seq<1 or p_seq>10000000 or p_axis is null or p_axis not between -1 and 1 or p_guard is null or p_guard not between 0 and 2 or p_move is null or (p_move not in ('none','quick','heavy','low-strike','low-kick','jump','dash','special','ultimate') and not (p_rules>=2 and (p_move ~ '^skill-[0-9]$' or p_move ~ '^fusion-(earth|water|air|fire|light|dark|necromancer|summoner)$' or (p_rules=3 and p_move='awaken')))) or p_fighter is not null or p_school is not null) then return jsonb_build_object('error','invalid_input'); end if;
 -- Existing joined seats receive a read-only recovery snapshot, without row
 -- locks, heartbeat, sequence, sim advance or write amplification by rejoin.
 select * into m from rb_samurai_net.matches where id=p_match and guest_id is not null and expires_at>clock_timestamp() and (host_id=u or guest_id=u);
 if not found then return jsonb_build_object('error','unavailable'); end if;
 idx:=case when m.host_id=u then 1 else 2 end;
 if p_action='join' then
  select * into d from rb_samurai_net.competitive_duels where match_id=m.id and host_id=m.host_id and guest_id=m.guest_id;
  if found and d.rules_version<>p_rules then return jsonb_build_object('error','rules_mismatch');end if;
  readonly_join:=found and d.joined[idx];
 end if;
 if not readonly_join then
  -- Mutating requests lock the canonical room first and recheck admission.
  select * into m from rb_samurai_net.matches where id=p_match and guest_id is not null and expires_at>clock_timestamp() and (host_id=u or guest_id=u) for update;
  if not found then return jsonb_build_object('error','unavailable'); end if;
  if p_action='join' then
   insert into rb_samurai_net.competitive_duels(match_id,host_id,guest_id,rules_version) values(m.id,m.host_id,m.guest_id,p_rules) on conflict(match_id) do nothing;
  end if;
  select * into d from rb_samurai_net.competitive_duels where match_id=m.id and host_id=m.host_id and guest_id=m.guest_id for update;
  if not found then return jsonb_build_object('error','unavailable'); end if;
 end if;
 ts:=clock_timestamp();
 if p_action='join' and not d.joined[idx] and d.phase='waiting' then
  fresh_join:=true;d.joined[idx]:=true;d.fighter[idx]:=p_fighter;d.school[idx]:=p_school;
  if d.joined[1] and d.joined[2] then
   d.started_at:=ts+interval '2 seconds';d.phase:='live';d.seen:=array[0,0];
  end if;
 end if;
 if d.rules_version<>p_rules then return jsonb_build_object('error','rules_mismatch');end if;
 if not d.joined[idx] then return jsonb_build_object('error','not_joined'); end if;
 if p_rules=3 then select array_agg(c.plan order by gs.n) into form_plans from generate_series(1,2) gs(n) left join rb_samurai_net.competitive_form_catalog c on c.school=d.school[gs.n];end if;
 -- Early duplicate / rate checks don't refresh heartbeat or advance state.
 if p_action='input' then
  if p_seq<>d.seq[idx]+1 then status:='stale';
  elsif d.request_at[idx] is not null and ts<d.request_at[idx]+interval '150 milliseconds' then status:='rate_limited';
  else accepted:=true;d.request_at[idx]:=ts;d.seq[idx]:=p_seq; end if;
 end if;
 -- A join/reload returns saved progress and cannot submit another seat's inputs.
 -- Server clock determines all discrete 100ms simulation steps.
 if d.phase='live' and accepted then
  target:=greatest(0,least(900,floor(extract(epoch from ts-d.started_at)*10)::integer));
  while d.tick<target and d.phase='live' loop
   d.tick:=d.tick+1;
   -- A gone client cannot keep holding movement/guard. A disconnected trial is
   -- abandoned rather than handed to a farmless opponent for ranking points.
   if d.tick>=100 and (d.tick-d.seen[1]>100 or d.tick-d.seen[2]>100) then
    d.phase:='abandoned';d.outcome:='abandoned';exit;
   end if;
   oldx:=d.x;oldhp:=d.hp;dx:=array[0,0];height:=array[0,0];damage_taken:=array[0,0];hit_side:=array[false,false];healed:=array[0,0];pushed:=array[0,0];struck:=array[0,0];
   stage_pending:=array[false,false];stage_anchor:=array[null::jsonb,null::jsonb];
   mods:=array['{}'::jsonb,'{}'::jsonb];
   if p_rules=3 then
    for i in 1..2 loop
     if d.awake_until[i]>d.tick then mods[i]:=coalesce(form_plans[i]->case when d.awake_stage[i]=2 then 'evolve' else 'awake' end,'{}'::jsonb);
     else d.awake_stage[i]:=0;end if;
    end loop;
   end if;
   for i in 1..2 loop
    if d.lease[i]<d.tick then d.axis[i]:=0;d.guard_lane[i]:=0; end if;
    if d.jumped[i]>d.tick or d.flight_until[i]>d.tick then height[i]:=1; end if;
    if d.stun[i]<=d.tick and d.contact[i]<=d.tick and d.guard_lane[i]=0 and d.busy[i]<=d.tick then
     dx[i]:=d.axis[i]*round(9*coalesce((mods[i]->>'speed')::numeric,1))::int;
    elsif d.dash[i]>d.tick and d.stun[i]<=d.tick then
     dx[i]:=d.axis[i]*(17+coalesce((mods[i]->>'dash')::int,0)/3);
    end if;
    d.x[i]:=greatest(16,least(368,oldx[i]+dx[i]));
   end loop;
   -- Solid body separation; no attack direction/range is supplied by clients.
   if d.x[2]-d.x[1]<23 then
    d.x[1]:=greatest(16,least(345,(d.x[1]+d.x[2]-23)/2));d.x[2]:=d.x[1]+23;
   end if;
   for i in 1..2 loop
    j:=3-i;
    if d.attack[i]='none' or d.contact[i]<>d.tick then continue; end if;
    move_name:=d.attack[i];d.attack[i]:='none';
    if d.stun[i]>d.tick then continue; end if;
    reach:=case move_name when 'quick' then 43 when 'heavy' then 51 when 'low-strike' then 39 when 'low-kick' then 48 when 'ultimate' then 132 else case d.school[i] when 'air' then 112 when 'water' then 100 when 'light' then 116 when 'fire' then 90 when 'earth' then 76 when 'dark' then 96 when 'necromancer' then 87 else 104 end end;
    damage:=case move_name when 'quick' then 7 when 'heavy' then 13 when 'low-strike' then 8 when 'low-kick' then 11 when 'ultimate' then 27 else case d.school[i] when 'earth' then 19 when 'fire' then 18 when 'dark' then 17 when 'water' then 16 when 'necromancer' then 18 else 15 end end;
    lane:=case when move_name in ('low-strike','low-kick') then 2 when move_name in ('special','ultimate') and d.school[i] in ('earth','water','necromancer') then 2 else 1 end;
    if abs(d.x[i]-d.x[j])>reach or (lane=2 and height[j]>0) or (lane=1 and height[i]<>height[j] and move_name not in ('special','ultimate')) then
     d.event_id:=d.event_id+1;d.events:=d.events||jsonb_build_array(jsonb_build_object('id',d.event_id,'tick',d.tick,'side',i-1,'move',move_name,'damage',0,'kind','miss','school',d.school[i]));
     continue;
    end if;
    if p_rules>=2 and d.phase_until[j]>d.tick then
     d.event_id:=d.event_id+1;d.events:=d.events||jsonb_build_array(jsonb_build_object('id',d.event_id,'tick',d.tick,'side',i-1,'move',move_name,'damage',0,'kind','miss','school',d.school[i]));continue;
    end if;
    if p_rules>=2 and d.parry_until[j]>d.tick then
     d.parry_until[j]:=d.tick;damage_taken[i]:=damage_taken[i]+8;hit_side[i]:=true;d.hits[j]:=d.hits[j]+1;
     d.event_id:=d.event_id+1;d.events:=d.events||jsonb_build_array(jsonb_build_object('id',d.event_id,'tick',d.tick,'side',j-1,'move','skill-0','damage',8,'kind','hit','school','light','slot',0,'pulse',0,'x',d.x[i]));
     continue;
    end if;
    blocked:=d.guard_lane[j]=lane and d.stun[j]<=d.tick;
    if p_rules>=2 and d.brace_until[j]>d.tick then damage:=greatest(1,damage*65/100);end if;
    if p_rules=3 then
     if move_name not in ('special','ultimate') then
      damage:=damage+coalesce((mods[i]->>'damage')::int,0);
      if not blocked then
       healed[i]:=healed[i]+coalesce((mods[i]->>'heal')::int,0);
       struck[j]:=greatest(struck[j],2+ceil(coalesce((mods[i]->>'stagger')::numeric,0)/100)::int);
      end if;
     end if;
     damage:=greatest(1,round(damage*coalesce((mods[j]->>'armor')::numeric,1))::int);
    end if;
    damage:=case when blocked and coalesce((mods[j]->>'zeroChip')::boolean,false) then 0 when blocked then greatest(1,damage/5) else damage end;
    damage_taken[j]:=damage_taken[j]+damage;
    if not blocked then hit_side[j]:=true;d.hits[i]:=d.hits[i]+1;d.aura[i]:=least(100,d.aura[i]+case when p_rules=3 and d.awake_stage[i]=2 then 12 else 8 end);else d.aura[j]:=least(100,d.aura[j]+case when p_rules=3 and d.awake_stage[j]=2 then 24 when p_rules=3 and d.awake_stage[j]=1 then 9 else 5 end); end if;
    d.event_id:=d.event_id+1;
    d.events:=d.events||jsonb_build_array(jsonb_build_object('id',d.event_id,'tick',d.tick,'side',i-1,'move',move_name,'damage',damage,'kind',case when blocked then 'guard' else 'hit' end,'school',d.school[i]));
   end loop;
   if p_rules>=2 then
    -- Each entry schedules its canonical individual pulse windows. No client
    -- can supply damage, positions, hit regions, cooldowns or health.
    next_pulses:='[]'::jsonb;
    for entry in select value from jsonb_array_elements(d.skill_pulses) loop
     i:=(entry->>'side')::integer+1;j:=3-i;skill_slot:=(entry->>'slot')::integer;
     if d.tick<(entry->>'due')::int then next_pulses:=next_pulses||jsonb_build_array(entry);continue;end if;
     pulse:=entry->'pulse';plan:=entry->'motion';reach:=(pulse->>'reach')::int;
     is_ultimate:=p_rules=3 and entry ? 'ultimateSerial';
     pulse_school:=coalesce(entry->>'school',d.school[i]);is_fusion:=(entry->>'fusion') is not null;is_finisher:=coalesce((entry->>'finisher')::boolean,false);
     fusion_primary:=coalesce(entry->>'primary',d.school[i]);fusion_partner:=entry->>'catalyst';blocked:=false;
     face:=(entry->>'face')::int;kind:=plan->>'kind';
     elapsed:=least(100,greatest(0,(d.tick-(entry->>'due')::int)*100/greatest(1,(entry->>'until')::int-(entry->>'due')::int)));
     lane:=case when pulse->>'laneOverride'='high' then 1 when pulse->>'laneOverride'='low' then 2 when pulse->>'target' in ('ground','spot') then 2 when pulse->>'target'='forward' and pulse_school<>'air' then 1 else 0 end;
     prior_cursor:=null;
     if pulse->>'target'='spot' then cursor_x:=(entry->>'mark')::int;radius:=greatest(8,reach*(70+elapsed*30/100)/100);
     elsif pulse->>'target'='near' then cursor_x:=d.x[i];radius:=greatest(16,round(reach*(.72+.28*elapsed/100.0)*(plan->>'radius')::numeric)::int);
     elsif kind in ('beam','prism') then cursor_x:=(entry->>'origin')::int+face*(reach/2);radius:=reach/2;
     elsif kind in ('boulder','fault','tide','crescent','spray','gust','ember','flame','meteor','ray','void','jet') or pulse->>'target'='ground' then
      cursor_x:=(entry->>'origin')::int+face*(10+greatest(10,reach-10)*elapsed/100);
      prior_cursor:=(entry->>'origin')::int+face*(10+greatest(10,reach-10)*greatest(0,elapsed-100/greatest(1,(entry->>'until')::int-(entry->>'due')::int))/100);
      radius:=round((case kind when 'boulder' then 16 when 'meteor' then 19 when 'spray' then 13 when 'fault' then 15 else 12 end)*(plan->>'radius')::numeric)::int;
     else cursor_x:=(entry->>'origin')::int+face*reach/2;radius:=reach/2;end if;
     hit_left:=least(cursor_x,coalesce(prior_cursor,cursor_x))-radius-7;hit_right:=greatest(cursor_x,coalesce(prior_cursor,cursor_x))+radius+7;
     hit:=d.x[j] between hit_left and hit_right and not(lane=2 and height[j]=1) and not(lane=1 and height[j]<>height[i]) and d.phase_until[j]<=d.tick;
     if not hit and d.tick<(entry->>'until')::int then next_pulses:=next_pulses||jsonb_build_array(entry);continue;end if;
     move_id:=coalesce(entry->>'move','skill-'||skill_slot);damage:=0;
     if hit then
      damage:=(pulse->>'damage')::int+case when p_rules=3 then coalesce((mods[i]->>'powerDamage')::int,0) else 0 end;
      if d.parry_until[j]>d.tick then
       d.parry_until[j]:=d.tick;damage_taken[i]:=damage_taken[i]+8;hit_side[i]:=true;d.hits[j]:=d.hits[j]+1;
       d.event_id:=d.event_id+1;d.events:=d.events||jsonb_build_array(jsonb_build_object('id',d.event_id,'tick',d.tick,'side',j-1,'move','skill-0','damage',8,'kind','hit','school','light','slot',0,'pulse',0,'x',d.x[i]));
       hit:=false;damage:=0;
      else
       blocked:=d.guard_lane[j]<>0 and (lane=0 or d.guard_lane[j]=lane) and d.stun[j]<=d.tick;
       if d.brace_until[j]>d.tick then damage:=greatest(1,damage*65/100);end if;
       if p_rules=3 then damage:=greatest(1,round(damage*coalesce((mods[j]->>'armor')::numeric,1))::int);end if;
       damage:=case when blocked and coalesce((mods[j]->>'zeroChip')::boolean,false) then 0 when blocked then greatest(1,damage/5) else damage end;damage_taken[j]:=damage_taken[j]+damage;
       if not blocked then
        hit_side[j]:=true;struck[j]:=greatest(struck[j],ceil(((pulse->>'stun')::numeric+coalesce((mods[i]->>'powerStagger')::numeric,0))/100)::int);
        d.hits[i]:=d.hits[i]+1;d.aura[i]:=least(100,d.aura[i]+5);healed[i]:=healed[i]+(pulse->>'hitHeal')::int+coalesce((mods[i]->>'powerHeal')::int,0);
        pushed[j]:=pushed[j]+face*case when (plan->>'pull')::int>0 then -(plan->>'pull')::int else (pulse->>'push')::int end;
        if (plan->>'lift')::int>0 then d.flight_until[j]:=greatest(d.flight_until[j],d.tick+ceil((plan->>'lift')::numeric/100)::int);end if;
        if is_finisher and (entry->>'index')::int=1 then
         if move_id='fusion-sky' then d.flight_until[j]:=greatest(d.flight_until[j],d.tick+5);
         else d.flight_until[j]:=0;d.jumped[j]:=0;end if;
        end if;
       else d.aura[j]:=least(100,d.aura[j]+case when p_rules=3 and d.awake_stage[j]=2 then 24 when p_rules=3 and d.awake_stage[j]=1 then 9 else 4 end);end if;
      end if;
     end if;
     d.event_id:=d.event_id+1;
     d.events:=d.events||jsonb_build_array(jsonb_build_object('id',d.event_id,'tick',d.tick,'side',i-1,'move',move_id,'damage',damage,'kind',case when not hit then 'miss' when blocked then 'guard' else 'hit' end,'school',pulse_school,'pulse',(entry->>'index')::int,'x',case when hit then d.x[j] else cursor_x end)||
      case when skill_slot>=0 then jsonb_build_object('slot',skill_slot) when is_fusion then jsonb_build_object('primary',fusion_primary,'catalyst',fusion_partner) else '{}'::jsonb end);
     if is_ultimate and (entry->>'ultimateSerial')::int=d.ultimate_serial[i] then
      if d.ultimate_eligible[i] and hit and not blocked and d.ultimate_next[i]=(entry->>'index')::int and d.awake_stage[i]=2 and d.awake_until[i]>d.tick then
       d.ultimate_next[i]:=d.ultimate_next[i]+1;d.ultimate_damage[i]:=d.ultimate_damage[i]+damage;
       if d.ultimate_next[i]=d.ultimate_total[i] then
        stage_pending[i]:=true;
        stage_anchor[i]:=jsonb_build_array(i-1,array_position(array['earth','water','air','fire','light','dark','necromancer','summoner'],d.school[i])-1,d.x[j],case when height[j]=1 then 48 else 0 end,face,d.ultimate_total[i],least(100,d.ultimate_damage[i]));
       end if;
      else d.ultimate_eligible[i]:=false;end if;
     end if;
     if is_fusion and not is_finisher and (entry->>'fusion')::int=d.fusion_serial[i] and d.fusion_total[i]>0 then
      if hit and not blocked and d.fusion_next[i]=(entry->>'index')::int then
       d.fusion_next[i]:=d.fusion_next[i]+1;
       if d.fusion_next[i]=d.fusion_total[i] then d.fusion_until[i]:=d.tick+15;end if; -- competitive transport allowance
      else d.fusion_total[i]:=0;d.fusion_until[i]:=0;end if;
     end if;
    end loop;
    d.skill_pulses:=next_pulses;
    -- Independent, timed necromancer puppets chase/strike in server ticks.
    next_summons:='[]'::jsonb;
    for summon in select value from jsonb_array_elements(d.skill_summons) loop
     if (summon->>'end')::int<=d.tick then continue;end if;
     i:=(summon->>'side')::int+1;j:=3-i;cursor_x:=(summon->>'x')::int;skill_slot:=(summon->>'slot')::int;
     face:=case when d.x[j]>=cursor_x then 1 else -1 end;
     if abs(d.x[j]-cursor_x)>18 then cursor_x:=greatest(16,least(368,cursor_x+face*least(7,abs(d.x[j]-cursor_x)-18)));end if;
     summon:=jsonb_set(summon,'{x}',to_jsonb(cursor_x));
     if (summon->>'next')::int<=d.tick then
      if abs(d.x[j]-cursor_x)<=31 and d.phase_until[j]<=d.tick and height[j]=0 then
       damage:=case when skill_slot=9 then 4 else 3 end;
       blocked:=d.guard_lane[j]=2 or d.brace_until[j]>d.tick;damage:=case when blocked then 1 else damage end;
       damage_taken[j]:=damage_taken[j]+damage;
       if not blocked then d.hits[i]:=d.hits[i]+1;end if;
       d.event_id:=d.event_id+1;d.events:=d.events||jsonb_build_array(jsonb_build_object('id',d.event_id,'tick',d.tick,'side',i-1,'move','skill-'||skill_slot,'damage',damage,'kind',case when blocked then 'guard' else 'hit' end,'school','necromancer','slot',skill_slot,'pulse',3,'x',d.x[j]));
       summon:=jsonb_set(summon,'{strike}',to_jsonb(d.tick+2));
      end if;
      summon:=jsonb_set(summon,'{next}',to_jsonb(d.tick+16));
     end if;
     next_summons:=next_summons||jsonb_build_array(summon);
    end loop;
    d.skill_summons:=next_summons;
   end if;
   if p_rules=3 then
    for i in 1..2 loop
     j:=3-i;
     if damage_taken[i]>0 then d.ultimate_eligible[i]:=false;end if;
     if stage_pending[i] and d.ultimate_eligible[i] and damage_taken[i]=0 then
      third:=form_plans[i]->'third';
      if third is not null and third<>'null'::jsonb then
       d.stage3_at[i]:=d.tick;d.stage3_wire[i]:=stage_anchor[i];d.ultimate_eligible[i]:=false;
       face:=case when i=1 then 1 else -1 end;
       pushed[j]:=face*(third->>'push')::int;
       struck[j]:=greatest(struck[j],ceil((third->>'stun')::numeric/100)::int);
       if (third->>'lift')::int>0 then d.flight_until[j]:=greatest(d.flight_until[j],d.tick+case when d.school[i]='air' then 6 else 4 end);
       else d.flight_until[j]:=0;d.jumped[j]:=0;end if;
      end if;
     end if;
    end loop;
   end if;
   for i in 1..2 loop
    if p_rules>=2 and (damage_taken[i]>0 or d.fusion_until[i]>0 and d.fusion_until[i]<=d.tick) then
     d.fusion_total[i]:=0;d.fusion_until[i]:=0;
    end if;
    if damage_taken[i]>0 or healed[i]>0 then d.hp[i]:=greatest(0,least(100,oldhp[i]+healed[i]-damage_taken[i])); end if;
    if pushed[i]<>0 then d.x[i]:=greatest(16,least(368,d.x[i]+pushed[i]));end if;
    if hit_side[i] then
     d.stun[i]:=greatest(d.stun[i],d.tick+greatest(2,struck[i]));d.attack[i]:='none';d.pose[i]:='hit';d.pose_until[i]:=d.tick+3;
     d.x[i]:=greatest(16,least(368,d.x[i]+case when i=1 then -7 else 7 end));d.aura[i]:=least(100,d.aura[i]+3);
    end if;
   end loop;
   if d.x[2]-d.x[1]<23 then d.x[1]:=greatest(16,least(345,(d.x[1]+d.x[2]-23)/2));d.x[2]:=d.x[1]+23;end if;
   while jsonb_array_length(d.events)>(case when p_rules>=2 then 24 else 12 end) loop d.events:=d.events-0; end loop;
   if d.hp[1]<=0 or d.hp[2]<=0 or d.tick>=900 then
    d.phase:='done';d.outcome:=case when d.hp[1]=d.hp[2] then 'draw' when d.hp[1]>d.hp[2] then 'host' else 'guest' end;
   end if;
  end loop;
 end if;
 if accepted and d.phase='live' and ts>=d.started_at then
  d.seen[idx]:=d.tick;d.axis[idx]:=p_axis;d.lease[idx]:=d.tick+5;
  d.guard_lane[idx]:=case when d.stun[idx]<=d.tick and d.busy[idx]<=d.tick then p_guard else 0 end;
  mods:=array['{}'::jsonb,'{}'::jsonb];
  if p_rules=3 and d.awake_until[idx]>d.tick then mods[idx]:=coalesce(form_plans[idx]->case when d.awake_stage[idx]=2 then 'evolve' else 'awake' end,'{}'::jsonb);end if;
  if p_move<>'none' and d.busy[idx]<=d.tick and d.stun[idx]<=d.tick and p_guard=0 then
   if p_rules=3 and p_move='awaken' then
    hit:=false;
    if d.jumped[idx]<=d.tick and d.flight_until[idx]<=d.tick then
     if d.awake_until[idx]>d.tick and d.awake_stage[idx]=1 and d.tick>=d.awake_started[idx]+6 and d.aura[idx]>=30 then
      d.aura[idx]:=d.aura[idx]-30;d.awake_stage[idx]:=2;d.awake_until[idx]:=d.tick+100;d.awake_ready[idx]:=d.tick+120;hit:=true;
     elsif d.awake_until[idx]<=d.tick and d.awake_ready[idx]<=d.tick and d.aura[idx]>=60 then
      d.aura[idx]:=d.aura[idx]-60;d.awake_stage[idx]:=1;d.awake_started[idx]:=d.tick;d.awake_until[idx]:=d.tick+60;d.awake_ready[idx]:=d.tick+120;hit:=true;
     else d.awake_stage[idx]:=case when d.awake_until[idx]>d.tick then d.awake_stage[idx] else 0 end;end if;
     if hit then
      d.busy[idx]:=d.tick+3;d.pose[idx]:='special';d.pose_until[idx]:=d.busy[idx];d.inputs[idx]:=d.inputs[idx]+1;
      d.event_id:=d.event_id+1;d.events:=d.events||jsonb_build_array(jsonb_build_object('id',d.event_id,'tick',d.tick,'side',idx-1,'move','awaken','damage',0,'kind','cast','school',d.school[idx],'x',d.x[idx],'stage',d.awake_stage[idx]));
      if d.school[idx]='necromancer' and d.awake_stage[idx]=2 and not exists(select 1 from jsonb_array_elements(d.skill_summons) q where (q->>'side')::int=idx-1 and (q->>'end')::int>d.tick) then
       for i in 1..2 loop d.skill_summons:=d.skill_summons||jsonb_build_array(jsonb_build_object('side',idx-1,'slot',1,'x',greatest(16,least(368,d.x[idx]+(i-2)*11)),'end',d.tick+50,'next',d.tick+5+i*4,'strike',0));end loop;
      end if;
     end if;
    end if;
   elsif p_rules=3 and p_move='ultimate' then
    plan:=form_plans[idx]->'ultimate';
    if d.aura[idx]>=80 and d.ultimate_ready[idx]<=d.tick and d.skill_global[idx]<=d.tick then
     d.aura[idx]:=d.aura[idx]-80;d.ultimate_ready[idx]:=d.tick+65;d.skill_global[idx]:=d.tick+7;d.inputs[idx]:=d.inputs[idx]+1;
     d.ultimate_serial[idx]:=d.event_id+1;d.ultimate_next[idx]:=0;d.ultimate_total[idx]:=jsonb_array_length(plan->'pulses');d.ultimate_damage[idx]:=0;
     d.ultimate_eligible[idx]:=d.awake_stage[idx]=2 and d.awake_until[idx]>d.tick and d.fighter[idx]='element:'||d.school[idx] and form_plans[idx]->'third'<>'null'::jsonb;
     face:=case when idx=1 then 1 else -1 end;j:=3-idx;
     d.x[idx]:=case when idx=1 then greatest(16,least(d.x[j]-23,d.x[idx]+face*coalesce((plan->>'step')::int,0))) else least(368,greatest(d.x[j]+23,d.x[idx]+face*coalesce((plan->>'step')::int,0))) end;
     d.hp[idx]:=least(100,d.hp[idx]+coalesce((plan->>'heal')::int,0));
     d.brace_until[idx]:=greatest(d.brace_until[idx],d.tick+ceil(coalesce((plan->>'brace')::numeric,0)/100)::int);
     d.parry_until[idx]:=greatest(d.parry_until[idx],d.tick+ceil(coalesce((plan->>'parry')::numeric,0)/100)::int);
     d.phase_until[idx]:=greatest(d.phase_until[idx],d.tick+ceil(coalesce((plan->>'phase')::numeric,0)/100)::int);
     d.flight_until[idx]:=greatest(d.flight_until[idx],d.tick+ceil(coalesce((plan->>'lift')::numeric,0)/100)::int);
     elapsed:=0;span_tick:=greatest(4,ceil((plan->>'recovery')::numeric/100)::int);
     for pulse in select value from jsonb_array_elements(plan->'pulses') loop
      delay_tick:=greatest(1,ceil((pulse->>'delay')::numeric/100)::int);span_tick:=greatest(span_tick,delay_tick+2);
      d.skill_pulses:=d.skill_pulses||jsonb_build_array(jsonb_build_object('side',idx-1,'slot',-2,'due',d.tick+delay_tick,'until',d.tick+delay_tick+2,'index',elapsed,'origin',d.x[idx],'mark',greatest(d.x[idx]-108,least(d.x[idx]+108,d.x[j])),'face',face,'pulse',pulse,'motion',rb_samurai_net.competitive_fusion_motion(pulse||jsonb_build_object('kind',d.school[idx])),'school',d.school[idx],'move','ultimate','ultimateSerial',d.ultimate_serial[idx]));
      elapsed:=elapsed+1;
     end loop;
     d.busy[idx]:=d.tick+span_tick;d.pose[idx]:='special';d.pose_until[idx]:=d.busy[idx];
     d.event_id:=d.event_id+1;d.events:=d.events||jsonb_build_array(jsonb_build_object('id',d.event_id,'tick',d.tick,'side',idx-1,'move','ultimate','damage',0,'kind','cast','school',d.school[idx],'x',d.x[idx],'mark',d.x[j],'originY',case when d.flight_until[idx]>d.tick then 48 else 0 end));
    end if;
   elsif p_move='jump' and d.jumped[idx]<=d.tick then
    d.jumped[idx]:=d.tick+7;d.busy[idx]:=d.tick+2;d.pose[idx]:='jump';d.pose_until[idx]:=d.tick+7;d.inputs[idx]:=d.inputs[idx]+1;
   elsif p_move='dash' and p_axis<>0 then
    d.dash[idx]:=d.tick+3;d.busy[idx]:=d.tick+5;d.pose[idx]:='dash';d.pose_until[idx]:=d.tick+3;d.inputs[idx]:=d.inputs[idx]+1;
   elsif p_rules>=2 and (p_move ~ '^fusion-' or (p_move in ('heavy','low-kick') and d.fusion_until[idx]>d.tick and d.fusion_total[idx]>0 and d.fusion_next[idx]=d.fusion_total[idx])) then
    is_finisher:=p_move in ('heavy','low-kick');fusion_primary:=d.school[idx];
    fusion_partner:=case when is_finisher then d.fusion_catalyst[idx] else substring(p_move from 8) end;
    select f.plan into plan from rb_samurai_net.competitive_fusion_catalog f where f.lo=least(fusion_primary,fusion_partner) and f.hi=greatest(fusion_primary,fusion_partner);
    if plan is not null then
     if is_finisher then
      branch:=case when p_move='heavy' then 'sky' else 'ground' end;
      fusion_move:='fusion-'||branch;plan:=plan#>array['finishers',fusion_primary,branch];cost:=0;
     else fusion_move:=p_move;cost:=(plan->>'cost')::int;end if;
     if plan is not null and (is_finisher or (d.aura[idx]>=cost and d.tick>=d.fusion_ready_at[idx] and d.tick>=d.skill_global[idx])) then
      if is_finisher then
       -- Only a clean, uninterrupted sequence opens this one-use confirm.
       d.fusion_total[idx]:=0;d.fusion_until[idx]:=0;
      else
       d.aura[idx]:=d.aura[idx]-cost;d.fusion_ready_at[idx]:=d.tick+ceil((plan->>'cooldown')::numeric/100)::int;d.skill_global[idx]:=d.tick+7;
       d.fusion_catalyst[idx]:=fusion_partner;d.fusion_serial[idx]:=d.event_id+1;d.fusion_total[idx]:=jsonb_array_length(plan->'pulses');d.fusion_next[idx]:=0;d.fusion_until[idx]:=0;
      end if;
      d.inputs[idx]:=d.inputs[idx]+1;face:=case when idx=1 then 1 else -1 end;j:=3-idx;
      d.x[idx]:=case when idx=1 then greatest(16,least(d.x[j]-23,d.x[idx]+face*coalesce((plan->>'step')::int,0))) else least(368,greatest(d.x[j]+23,d.x[idx]+face*coalesce((plan->>'step')::int,0))) end;
      d.hp[idx]:=least(100,d.hp[idx]+coalesce((plan->>'heal')::int,0));
      d.brace_until[idx]:=greatest(d.brace_until[idx],d.tick+ceil(coalesce((plan->>'brace')::numeric,0)/100)::int);
      d.parry_until[idx]:=greatest(d.parry_until[idx],d.tick+ceil(coalesce((plan->>'parry')::numeric,0)/100)::int);
      d.phase_until[idx]:=greatest(d.phase_until[idx],d.tick+ceil(coalesce((plan->>'phase')::numeric,0)/100)::int);
      d.flight_until[idx]:=greatest(d.flight_until[idx],d.tick+ceil(coalesce((plan->>'lift')::numeric,0)/100)::int);
      if is_finisher and branch='ground' then d.flight_until[idx]:=0;d.jumped[idx]:=0;end if;
      span_tick:=greatest(4,ceil((plan->>'recovery')::numeric/100)::int);elapsed:=0;
      for pulse in select value from jsonb_array_elements(plan->'pulses') loop
       delay_tick:=greatest(1,ceil((pulse->>'delay')::numeric/100)::int);span_tick:=greatest(span_tick,delay_tick+2);
       d.skill_pulses:=d.skill_pulses||jsonb_build_array(jsonb_build_object('side',idx-1,'slot',-1,'due',d.tick+delay_tick,'until',d.tick+delay_tick+2,
        'index',elapsed,'origin',d.x[idx],'mark',greatest(d.x[idx]-108,least(d.x[idx]+108,d.x[j])),'face',face,'pulse',pulse,
        'motion',rb_samurai_net.competitive_fusion_motion(pulse),'school',pulse->>'kind','move',fusion_move,'primary',fusion_primary,'catalyst',fusion_partner,'fusion',d.fusion_serial[idx],'finisher',is_finisher));
       elapsed:=elapsed+1;
      end loop;
      d.busy[idx]:=d.tick+span_tick;d.pose[idx]:=case when is_finisher then fusion_move else 'fusion-cast' end;d.pose_until[idx]:=d.busy[idx];
      d.event_id:=d.event_id+1;d.events:=d.events||jsonb_build_array(jsonb_build_object('id',d.event_id,'tick',d.tick,'side',idx-1,'move',fusion_move,'damage',0,'kind','cast','school',fusion_primary,'primary',fusion_primary,'catalyst',fusion_partner,'pulse',0,'x',d.x[idx],'mark',d.x[j],'originY',case when d.flight_until[idx]>d.tick then 48 else 0 end));
     end if;
    end if;
   elsif p_rules>=2 and p_move ~ '^skill-[0-9]$' then
    skill_slot:=right(p_move,1)::int;idx_ready:=(idx-1)*10+skill_slot+1;
    select s.plan into plan from rb_samurai_net.competitive_skill_catalog s where s.school=d.school[idx] and s.slot=skill_slot;
    cost:=(plan->>'cost')::int;
    if plan is not null and d.aura[idx]>=cost and d.tick>=d.skill_ready[idx_ready] and d.tick>=d.skill_global[idx] then
     d.aura[idx]:=d.aura[idx]-cost;d.skill_ready[idx_ready]:=d.tick+ceil((plan->>'cooldown')::numeric/100)::int;d.skill_global[idx]:=d.tick+7;
     d.inputs[idx]:=d.inputs[idx]+1;
     face:=case when idx=1 then 1 else -1 end;j:=3-idx;
     d.x[idx]:=case when idx=1 then greatest(16,least(d.x[j]-23,d.x[idx]+face*coalesce((plan->>'step')::int,0))) else least(368,greatest(d.x[j]+23,d.x[idx]+face*coalesce((plan->>'step')::int,0))) end;
     d.hp[idx]:=least(100,d.hp[idx]+coalesce((plan->>'heal')::int,0));
     d.brace_until[idx]:=greatest(d.brace_until[idx],d.tick+ceil(coalesce((plan->>'brace')::numeric,0)/100)::int);
     d.parry_until[idx]:=greatest(d.parry_until[idx],d.tick+ceil(coalesce((plan->>'parry')::numeric,0)/100)::int);
     d.phase_until[idx]:=greatest(d.phase_until[idx],d.tick+ceil(coalesce((plan->>'phase')::numeric,0)/100)::int);
     d.flight_until[idx]:=greatest(d.flight_until[idx],d.tick+ceil(coalesce((plan->>'lift')::numeric,0)/100)::int);
     span_tick:=4;elapsed:=0;
     for pulse in select value from jsonb_array_elements(plan->'pulses') loop
      delay_tick:=greatest(1,ceil((pulse->>'delay')::numeric/100)::int);
      span_tick:=greatest(span_tick,delay_tick+greatest(1,ceil((plan#>>'{motion,window}')::numeric/100)::int)+1);
      d.skill_pulses:=d.skill_pulses||jsonb_build_array(jsonb_build_object('side',idx-1,'slot',skill_slot,'due',d.tick+delay_tick,'until',d.tick+delay_tick+greatest(1,ceil((plan#>>'{motion,window}')::numeric/100)::int),'index',elapsed,'origin',d.x[idx],'mark',d.x[j],'face',face,'pulse',pulse,'motion',plan->'motion'));
      elapsed:=elapsed+1;
     end loop;
     d.busy[idx]:=d.tick+span_tick;d.pose[idx]:='special';d.pose_until[idx]:=d.busy[idx];
     if d.school[idx]='necromancer' and skill_slot in (1,9) then
      -- Recasting replaces only this seat's own puppets; total bounded to eight.
      select coalesce(jsonb_agg(value),'[]'::jsonb) into next_summons from jsonb_array_elements(d.skill_summons) where (value->>'side')::int<>idx-1;
      d.skill_summons:=next_summons;
      for i in 1..(case when skill_slot=1 then 2 else 4 end) loop
       d.skill_summons:=d.skill_summons||jsonb_build_array(jsonb_build_object('side',idx-1,'slot',skill_slot,'x',greatest(16,least(368,d.x[idx]+(i-2)*11)),'end',d.tick+case when skill_slot=1 then 50 else 300 end,'next',d.tick+5+i*4,'strike',0));
      end loop;
     end if;
     d.event_id:=d.event_id+1;
     d.events:=d.events||jsonb_build_array(jsonb_build_object('id',d.event_id,'tick',d.tick,'side',idx-1,'move',p_move,'damage',0,'kind','cast','school',d.school[idx],'slot',skill_slot,'pulse',0,'x',d.x[idx],'mark',d.x[j],'originY',case when d.flight_until[idx]>d.tick then 48 else 0 end));
    end if;
   elsif p_move in ('quick','heavy','low-strike','low-kick','special','ultimate') and (p_move not in ('special','ultimate') or d.aura[idx]>=case when p_move='ultimate' then 60 else 25 end) then
    d.attack[idx]:=p_move;d.contact[idx]:=d.tick+greatest(1,ceil((case when p_move in ('quick','low-strike') then 2 when p_move='ultimate' then 5 else 3 end)*coalesce((mods[idx]->>'wind')::numeric,1))::int);
    d.busy[idx]:=d.contact[idx]+case when p_move in ('quick','low-strike') then 2 when p_move='ultimate' then 7 else 4 end;
    d.pose[idx]:=case when p_move='ultimate' then 'special' else p_move end;d.pose_until[idx]:=d.busy[idx];d.inputs[idx]:=d.inputs[idx]+1;
    if p_move in ('special','ultimate') then d.aura[idx]:=d.aura[idx]-case when p_move='ultimate' then 60 else 25 end;end if;
   end if;
  end if;
 elsif accepted and d.phase='waiting' then
  null; -- no pre-start actions, no client movement before mutual opt-in
 end if;
 if accepted and d.phase in ('done','abandoned') and not exists(select 1 from rb_samurai_net.competitive_receipts where match_id=d.match_id) then
  perform pg_advisory_xact_lock(hashtextextended(least(d.host_id,d.guest_id)::text||greatest(d.host_id,d.guest_id)::text,20846));
  day:=(ts at time zone 'UTC')::date;
  -- Public one-per-pair/day with both sides actually landing a hit. No idle
  -- or abandoned fight counts; still not protection against deliberate collusion.
  d.counted:=d.phase='done' and m.queue_kind='public' and d.tick>=80 and d.hits[1]>0 and d.hits[2]>0 and not exists(select 1 from rb_samurai_net.competitive_receipts r where r.counted and least(r.host_id,r.guest_id)=least(d.host_id,d.guest_id) and greatest(r.host_id,r.guest_id)=greatest(d.host_id,d.guest_id) and r.day=(ts at time zone 'UTC')::date);
  insert into rb_samurai_net.competitive_receipts(match_id,host_id,guest_id,tick,host_hp,guest_hp,outcome,counted,day) values(d.match_id,d.host_id,d.guest_id,d.tick,d.hp[1],d.hp[2],d.outcome,d.counted,day) on conflict do nothing returning true into receipt_created;
  if receipt_created and d.counted then
   insert into rb_samurai_net.competitive_players(user_id) values(least(d.host_id,d.guest_id)),(greatest(d.host_id,d.guest_id)) on conflict do nothing;
   perform 1 from rb_samurai_net.competitive_players where user_id in (d.host_id,d.guest_id) order by user_id for update;
   update rb_samurai_net.competitive_players set wins=wins+case when (d.outcome='host' and user_id=d.host_id) or (d.outcome='guest' and user_id=d.guest_id) then 1 else 0 end,
    losses=losses+case when (d.outcome='host' and user_id=d.guest_id) or (d.outcome='guest' and user_id=d.host_id) then 1 else 0 end,draws=draws+case when d.outcome='draw' then 1 else 0 end where user_id in(d.host_id,d.guest_id);
  end if;
 end if;
 if accepted or fresh_join then
 while jsonb_array_length(d.events)>(case when p_rules>=2 then 24 else 12 end) loop d.events:=d.events-0;end loop;
 update rb_samurai_net.competitive_duels x set awake_stage=d.awake_stage,awake_started=d.awake_started,awake_until=d.awake_until,awake_ready=d.awake_ready,ultimate_ready=d.ultimate_ready,ultimate_serial=d.ultimate_serial,ultimate_next=d.ultimate_next,ultimate_total=d.ultimate_total,ultimate_damage=d.ultimate_damage,ultimate_eligible=d.ultimate_eligible,stage3_at=d.stage3_at,stage3_wire=d.stage3_wire,fusion_ready_at=d.fusion_ready_at,fusion_catalyst=d.fusion_catalyst,fusion_serial=d.fusion_serial,fusion_next=d.fusion_next,fusion_total=d.fusion_total,fusion_until=d.fusion_until,skill_ready=d.skill_ready,skill_global=d.skill_global,skill_pulses=d.skill_pulses,skill_summons=d.skill_summons,brace_until=d.brace_until,parry_until=d.parry_until,phase_until=d.phase_until,flight_until=d.flight_until,joined=d.joined,fighter=d.fighter,school=d.school,started_at=d.started_at,tick=d.tick,phase=d.phase,x=d.x,hp=d.hp,aura=d.aura,axis=d.axis,guard_lane=d.guard_lane,seq=d.seq,lease=d.lease,seen=d.seen,request_at=d.request_at,jumped=d.jumped,dash=d.dash,busy=d.busy,stun=d.stun,attack=d.attack,contact=d.contact,pose=d.pose,pose_until=d.pose_until,inputs=d.inputs,hits=d.hits,event_id=d.event_id,events=d.events,outcome=d.outcome,counted=d.counted where x.match_id=d.match_id;
 end if;
 select jsonb_build_object('status',status,'phase',d.phase,'seat',idx-1,'tick',d.tick,'remaining',greatest(0,90-d.tick/10),'countdown',case when d.started_at is null then 0 else greatest(0,ceil(extract(epoch from d.started_at-ts))::integer) end,
 'ack',d.seq[idx],'joined',to_jsonb(d.joined),'outcome',d.outcome,'counted',d.counted,'events',d.events,'rules',p_rules,'fusionReady',greatest(0,greatest(d.fusion_ready_at[idx],d.skill_global[idx],d.busy[idx],d.stun[idx])-d.tick),'finisherReady',d.fusion_until[idx]>d.tick and d.fusion_total[idx]>0 and d.fusion_next[idx]=d.fusion_total[idx] and d.busy[idx]<=d.tick and d.stun[idx]<=d.tick,'skillReady',(select jsonb_agg(greatest(0,greatest(d.skill_ready[(idx-1)*10+s],d.skill_global[idx],d.busy[idx],d.stun[idx])-d.tick) order by s) from generate_series(1,10) s),'puppets',(select coalesce(jsonb_agg(jsonb_build_object('side',(v->>'side')::int,'x',(v->>'x')::int,'face',case when d.x[2-(v->>'side')::int]>=(v->>'x')::int then 1 else -1 end,'strike',(v->>'strike')::int>d.tick,'remaining',greatest(0,((v->>'end')::int-d.tick)*100))),'[]'::jsonb) from jsonb_array_elements(d.skill_summons) v),
 'fighters',(select jsonb_agg(jsonb_build_object('id',d.fighter[s],'school',d.school[s],'x',d.x[s],'hp',d.hp[s],'aura',d.aura[s],
 'y',case when d.flight_until[s]>d.tick then 48 when d.jumped[s]>d.tick then greatest(0,round(50*sin(pi()*(7-(d.jumped[s]-d.tick))/7.0)))::integer else 0 end,
 'pose',case when d.hp[s]=0 then 'knockdown' when d.pose_until[s]>d.tick then d.pose[s] when d.guard_lane[s]=1 then 'guard' when d.guard_lane[s]=2 then 'guard-low' when d.jumped[s]>d.tick then 'jump' when d.axis[s]<>0 and d.busy[s]<=d.tick then 'walk' else 'idle' end)
 ||case when p_rules=3 then jsonb_build_object('awakeStage',case when d.awake_until[s]>d.tick then d.awake_stage[s] else 0 end,'awakeRemaining',greatest(0,d.awake_until[s]-d.tick),'stage3',d.stage3_wire[s] is not null and d.tick-d.stage3_at[s]<10) else '{}'::jsonb end order by s) from generate_series(1,2) s)) into out;
 if p_rules=3 then
  out:=out||jsonb_build_object('awakeReady',greatest(0,greatest(case when d.awake_stage[idx]=1 and d.awake_until[idx]>d.tick then d.awake_started[idx]+6 else d.awake_ready[idx] end,d.busy[idx],d.stun[idx])-d.tick),
   'ultimateReady',greatest(0,greatest(d.ultimate_ready[idx],d.skill_global[idx],d.busy[idx],d.stun[idx])-d.tick),
   'finishers',(select coalesce(jsonb_agg(d.stage3_wire[gs.n]||jsonb_build_array((d.tick-d.stage3_at[gs.n])*10) order by gs.n),'[]'::jsonb) from generate_series(1,2) gs(n) where d.stage3_wire[gs.n] is not null and d.tick-d.stage3_at[gs.n]<10));
 end if;
 return out;
end;
$fn$;
revoke all on function rb_samurai_net.competitive_core(integer,text,uuid,integer,integer,integer,text,text,text) from public,anon,authenticated;
create or replace function public.rb_samurai_competitive_v3(p_action text,p_match uuid default null,p_seq integer default null,p_axis integer default null,p_guard integer default null,p_move text default null,p_fighter text default null,p_school text default null) returns jsonb language sql security definer set search_path='' as $$ select rb_samurai_net.competitive_core(3,p_action,p_match,p_seq,p_axis,p_guard,p_move,p_fighter,p_school) $$;
revoke all on function public.rb_samurai_competitive_v3(text,uuid,integer,integer,integer,text,text,text) from public,anon;
grant execute on function public.rb_samurai_competitive_v3(text,uuid,integer,integer,integer,text,text,text) to authenticated;
commit;
