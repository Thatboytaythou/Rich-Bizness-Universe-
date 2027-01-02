-- Rich Bizness • 2027-01-01 • isolated database rehearsal only
-- Controller reference bc06117452fd94ec260ee60dde39e0fe1e2fc372
-- No payments, XP policy, room permissions, eligibility flags or saved progress changes.
-- Controls are interface descriptions. They do not grant access to a mode.
-- Reconcile any version labels with the release owner before a live migration.
begin;
set local lock_timeout = '3s';
create temporary table control_plan(slug text primary key, previous jsonb not null, controls jsonb not null) on commit drop;
insert into control_plan values
('aura-shinobi-clash', '{"touch":true,"keyboard":["A","S","D","F","J","K","L","I"],"local_two_player":true}'::jsonb, '{"touch":true,"mobile":["clashTap","clashTap2","pause","resign"],"keyboard":["Space","A","Enter","U"],"local_two_player":true}'::jsonb),
('diamond-bat-flip', '{"touch":true,"keyboard":["arrows","a","d","space","q","p","shift"]}'::jsonb, '{"touch":true,"mobile":["diamondStick","swing","power","take","pitch","dive","kind","steal","throw","pause","exit"],"keyboard":["Arrows","WASD","Space","Q","T","P","Shift","C","E","F"]}'::jsonb),
('rich-court-king', '{"touch":true,"keyboard":["WASD","ARROWS","SPACE","SHIFT","E"]}'::jsonb, '{"touch":true,"mobile":["moveStick","shoot","dash","defend","dunk","layup","counter","fake","spin","takeover","pause","exit"],"keyboard":["Arrows","WASD","Space","Shift","E","F","Q","R","V","C","T"]}'::jsonb),
('smoke-city-hustle', '{"touch":true,"keyboard":["WASD","ARROWS","SPACE","Q","SHIFT","E"]}'::jsonb, '{"touch":true,"mobile":["joystick","ride","dash","attack","power","pause","resume","abort"],"keyboard":["Arrows","WASD","Space","Q","Shift","E","Escape"]}'::jsonb),
('studio-showdown', '{"touch":true,"keyboard":["A","S","K","L","Arrow Keys","Q","Space"]}'::jsonb, '{"touch":true,"mobile":["lane0","lane1","lane2","lane3","ability","finisher","pause","resume","abort"],"keyboard":["A","S","K","L","Arrows","Q","Space","Escape"]}'::jsonb),
('treehouse-ride', '{"touch":true,"keyboard":["WASD","arrows","space","Q","E"]}'::jsonb, '{"touch":true,"mobile":["joystick","left","right","up","down","fire","dash","ultimate","pause","resume","abort"],"keyboard":["Arrows","WASD","Space","Q","E"]}'::jsonb);

do $check$
declare n integer;
begin
  if (select count(*) from public.games g join control_plan p on p.slug=g.slug
      join public.game_runtime_manifests m on m.game_id=g.id and m.is_active) <> 6 then
    raise exception 'Active manifest count changed';
  end if;
  perform 1 from public.games g join control_plan p on p.slug=g.slug
  join public.game_runtime_manifests m on m.game_id=g.id and m.is_active
  where g.is_active and g.is_playable and g.version='1.0.0' and m.version=g.version
    and g.engine_type=m.engine_type and g.controls='{}'::jsonb and m.controls=p.previous
    and (p.slug='aura-shinobi-clash' or g.capabilities='{}'::jsonb)
    and (p.slug<>'smoke-city-hustle' or g.metadata->>'controls'='tilt')
  for update of g,m;
  get diagnostics n = row_count;
  if n <> 6 then raise exception 'Expected six unchanged records, found %', n; end if;

  update public.games g set controls=p.controls,
    metadata=case when g.slug='smoke-city-hustle' then jsonb_set(g.metadata,'{controls}','"joystick"'::jsonb) else g.metadata end,
    capabilities=case when g.slug='aura-shinobi-clash' then g.capabilities
      else '{"solo":true,"rooms":true,"scores":true,"persistent_progress":true}'::jsonb end
  from control_plan p where p.slug=g.slug and g.controls='{}'::jsonb;
  get diagnostics n = row_count;
  if n <> 6 then raise exception 'Unexpected game count %', n; end if;

  update public.game_runtime_manifests m set controls=p.controls
  from public.games g join control_plan p on p.slug=g.slug
  where m.game_id=g.id and m.is_active and m.version=g.version and m.controls=p.previous;
  get diagnostics n = row_count;
  if n <> 6 then raise exception 'Unexpected manifest count %', n; end if;
  select count(distinct g.slug) into n from public.games g join control_plan p on p.slug=g.slug
    join public.game_runtime_manifests m on m.game_id=g.id and m.is_active
    where m.controls=p.controls and g.controls=p.controls and g.capabilities<>'{}'::jsonb;
  if n <> 6 then raise exception 'Verification failed for staged controls'; end if;
end $check$;
select g.slug, g.controls, g.capabilities from public.games g join control_plan p on p.slug=g.slug order by 1;
rollback;
