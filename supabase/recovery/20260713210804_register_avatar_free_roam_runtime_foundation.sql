create unique index if not exists game_runtime_manifests_game_version_uidx
  on public.game_runtime_manifests (game_id, version);

insert into public.game_runtime_manifests (
  game_id,
  version,
  engine_type,
  entry_module,
  asset_manifest,
  controls,
  gameplay_rules,
  scoring_rules,
  save_schema,
  network_schema,
  mobile_config,
  required_env,
  checksum,
  is_active
)
select
  g.id,
  '0.1.0',
  'dom-canvas-hybrid',
  '/games/avatar-free-roam/game.ts',
  jsonb_build_object('entry','/games/avatar-free-roam/index.html','styles','/games/avatar-free-roam/styles.css','models',jsonb_build_array(),'animations',jsonb_build_array()),
  jsonb_build_object('keyboard',jsonb_build_array('W','A','S','D','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Shift','Space'),'touch',jsonb_build_object('planned',true),'gamepad',jsonb_build_object('planned',true)),
  jsonb_build_object('mode','solo-free-roam','movement',true,'jump',true,'sprint',true,'missions',false),
  jsonb_build_object('distance',true,'time',true,'missions',false),
  jsonb_build_object('namespace','avatar-free-roam:v1','fields',jsonb_build_array('position','play_seconds','best_distance')),
  jsonb_build_object('multiplayer',false),
  jsonb_build_object('orientation','landscape','safe_area',true,'virtual_joystick','planned'),
  jsonb_build_array('NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_ANON_KEY'),
  'runtime-foundation-0.1.0',
  true
from public.games g
where g.slug = 'avatar-free-roam'
on conflict (game_id, version) do update set
  engine_type = excluded.engine_type,
  entry_module = excluded.entry_module,
  asset_manifest = excluded.asset_manifest,
  controls = excluded.controls,
  gameplay_rules = excluded.gameplay_rules,
  scoring_rules = excluded.scoring_rules,
  save_schema = excluded.save_schema,
  network_schema = excluded.network_schema,
  mobile_config = excluded.mobile_config,
  required_env = excluded.required_env,
  checksum = excluded.checksum,
  is_active = excluded.is_active,
  updated_at = now();

update public.games
set
  runtime_key = 'avatar-free-roam',
  engine_type = 'dom-canvas-hybrid',
  manifest_url = '/games/avatar-free-roam/manifest.ts',
  bundle_url = '/games/avatar-free-roam/',
  module_path = '/games/avatar-free-roam/game.ts',
  version = '0.1.0',
  is_playable = false,
  runtime_status = 'runtime_foundation',
  controls = jsonb_build_object('keyboard',true,'touch','planned','gamepad','planned'),
  capabilities = coalesce(capabilities,'{}'::jsonb) || jsonb_build_object('solo',true,'movement',true,'jump',true,'sprint',true),
  save_schema = jsonb_build_object('namespace','avatar-free-roam:v1'),
  mobile_config = jsonb_build_object('orientation','landscape','safe_area',true),
  updated_at = now()
where slug = 'avatar-free-roam';