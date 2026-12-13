update public.game_runtime_manifests grm
set gameplay_rules = jsonb_build_object(
      'world_bounds', 28,
      'walk_speed', 5,
      'sprint_speed', 10,
      'jump_velocity', 7,
      'gravity', 18,
      'checkpoint_radius', 1.8,
      'mission_time_limit_seconds', 120
    ),
    scoring_rules = jsonb_build_object(
      'distance_multiplier', 10,
      'checkpoint_value', 500,
      'time_bonus_max', 1200
    ),
    save_schema = jsonb_build_object(
      'version', 1,
      'namespace', 'avatar-free-roam',
      'fields', jsonb_build_array(
        'position',
        'completedMissionIds',
        'bestScore',
        'totalDistance',
        'totalPlaySeconds',
        'updatedAt'
      )
    ),
    asset_manifest = coalesce(asset_manifest, '{}'::jsonb) || jsonb_build_object(
      'runtime_files', jsonb_build_array(
        'index.html',
        'manifest.ts',
        'controls.ts',
        'rules.ts',
        'missions.ts',
        'scoring.ts',
        'save-schema.ts',
        'game.ts',
        'styles.css'
      )
    ),
    updated_at = now()
where grm.game_id = (
  select g.id from public.games g where g.slug = 'avatar-free-roam' limit 1
);