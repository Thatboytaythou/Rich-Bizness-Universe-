insert into public.route_registry(
  route_key, route_path, page_type, section, auth_mode, canonical_file,
  rewrite_target, nav_label, is_home, is_enabled, metadata, created_at, updated_at
)
select
  'tap_in_html', '/tap-in.html', page_type, section, auth_mode, canonical_file,
  '/tap-in.html', nav_label, false, true,
  coalesce(metadata,'{}'::jsonb) || jsonb_build_object('canonical_alias_of','tap_in'),
  now(), now()
from public.route_registry
where route_key='tap_in'
on conflict (route_key) do update set
  route_path=excluded.route_path,
  page_type=excluded.page_type,
  section=excluded.section,
  auth_mode=excluded.auth_mode,
  canonical_file=excluded.canonical_file,
  rewrite_target=excluded.rewrite_target,
  nav_label=excluded.nav_label,
  is_enabled=true,
  metadata=excluded.metadata,
  updated_at=now();