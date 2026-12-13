update public.games
set
  play_url = '/' || slug,
  module_path = case
    when module_path is null or btrim(module_path) = '' or module_path like '/games/%/' then '/src/pages/games/' || slug || '.page.ts'
    when module_path like 'apps/web/%' then '/' || regexp_replace(module_path, '^apps/web/', '')
    else module_path
  end,
  manifest_url = coalesce(manifest_url, '/' || slug || '.html'),
  bundle_url = coalesce(bundle_url, '/src/pages/games/' || slug || '.page.ts'),
  engine_type = coalesce(nullif(engine_type,''), 'vite-typescript'),
  is_active = true,
  is_playable = true,
  runtime_status = 'production_ready',
  metadata = coalesce(metadata,'{}'::jsonb) || jsonb_build_object(
    'canonical_route','/' || slug,
    'html_entry','/' || slug || '.html',
    'runtime_owner','/src/pages/games/' || slug || '.page.ts',
    'route_enabled',true,
    'runtime_manifest_active',true
  ),
  updated_at = now()
where slug in (
'diamond-bat-flip','portal-dash','studio-showdown','smoke-burst-arena','vault-unlock','treehouse-ride','empire-builder','cash-rain-catcher','market-flip','smoke-city-hustle','aura-shinobi-clash','bizness-party-room','rich-samurais-son-ninja','money-road-runner','smoke-room-cards','portal-room-rush','rich-chess','rich-court-king','dj-radio-run','hero-villain-showdown','boss-walk-battle','gym-grind-reps','avatar-free-roam','golf-green-gold','crown-connect-four','rich-spades-royale','rich-color-clash','rich-checkers-elite'
);