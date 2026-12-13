update public.games
set
  runtime_status = 'runtime_alpha',
  version = '0.2.0',
  module_path = '/games/avatar-free-roam/game.ts',
  manifest_url = '/games/avatar-free-roam/manifest.ts',
  controls = jsonb_build_object(
    'keyboard', jsonb_build_object('move','WASD or arrows','sprint','Shift','jump','Space'),
    'touch', jsonb_build_object('move','direction pad','sprint','button','jump','button')
  ),
  capabilities = jsonb_build_object(
    'standalone', true,
    'missions', true,
    'local_save', true,
    'mobile_controls', true,
    'supabase_progress_ready', true,
    'real_3d_assets_loaded', false
  ),
  save_schema = jsonb_build_object(
    'namespace','rb.avatar-free-roam.save.v1',
    'version',1,
    'fields',jsonb_build_array('position','completedMissionIds','bestScore','totalDistance','totalPlaySeconds','updatedAt')
  ),
  mobile_config = jsonb_build_object('enabled',true,'layout','dual-action-dpad','safe_area',true),
  updated_at = now()
where slug = 'avatar-free-roam';

insert into public.game_runtime_manifests (
  game_id, version, engine_type, entry_module, asset_manifest, controls,
  gameplay_rules, scoring_rules, save_schema, network_schema, mobile_config,
  required_env, checksum, is_active
)
select
  g.id,
  '0.2.0',
  'standalone-canvas-runtime',
  '/games/avatar-free-roam/game.ts',
  jsonb_build_object(
    'files', jsonb_build_array(
      '/games/avatar-free-roam/index.html',
      '/games/avatar-free-roam/manifest.ts',
      '/games/avatar-free-roam/game.ts',
      '/games/avatar-free-roam/scene.ts',
      '/games/avatar-free-roam/controls.ts',
      '/games/avatar-free-roam/mobile.ts',
      '/games/avatar-free-roam/rules.ts',
      '/games/avatar-free-roam/missions.ts',
      '/games/avatar-free-roam/scoring.ts',
      '/games/avatar-free-roam/save-schema.ts',
      '/games/avatar-free-roam/assets.ts',
      '/games/avatar-free-roam/styles.css'
    ),
    'status','coded-foundation'
  ),
  g.controls,
  jsonb_build_object('world_bounds',28,'walk_speed',5,'sprint_speed',10,'jump_velocity',7,'gravity',18,'checkpoint_radius',1.8),
  jsonb_build_object('distance_multiplier',10,'checkpoint_points',500,'time_bonus_start',1200),
  g.save_schema,
  jsonb_build_object('mode','solo','multiplayer',false),
  g.mobile_config,
  jsonb_build_array('NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_ANON_KEY'),
  'avatar-free-roam-0.2.0-runtime-alpha',
  true
from public.games g
where g.slug = 'avatar-free-roam'
on conflict (game_id, version)
do update set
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