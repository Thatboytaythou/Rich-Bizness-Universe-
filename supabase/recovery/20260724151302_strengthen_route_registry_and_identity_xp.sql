begin;

update public.route_registry
set route_path = '/portal.html',
    canonical_file = 'apps/web/portal.html',
    rewrite_target = '/portal.html',
    auth_mode = 'authenticated',
    nav_label = coalesce(nav_label,'Portal'),
    metadata = coalesce(metadata,'{}'::jsonb) || jsonb_build_object('canonical',true,'legacy_root_alias','/'),
    updated_at = now()
where route_key = 'portal';

insert into public.route_registry(route_key,route_path,page_type,section,auth_mode,canonical_file,rewrite_target,nav_label,is_home,is_enabled,metadata)
values
('home','/','page','home','public','apps/web/index.html','/','Home',true,true,jsonb_build_object('canonical',true)),
('avatar_characters','/avatar-characters.html','page','avatar','authenticated','apps/web/avatar-characters.html','/avatar-characters.html','3D Avatar Lobby',false,true,jsonb_build_object('canonical',true))
on conflict (route_key) do update set
route_path=excluded.route_path,page_type=excluded.page_type,section=excluded.section,auth_mode=excluded.auth_mode,canonical_file=excluded.canonical_file,rewrite_target=excluded.rewrite_target,nav_label=excluded.nav_label,is_home=excluded.is_home,is_enabled=excluded.is_enabled,metadata=public.route_registry.metadata||excluded.metadata,updated_at=now();

insert into public.xp_events(event_key,title,section,xp_amount,coins_amount,rich_points_amount,cooldown_seconds,daily_limit,is_active,metadata)
values
('avatar_selected','Avatar Identity Selected','avatar',8,0,3,30,20,true,jsonb_build_object('source','avatar_selector')),
('profile_updated','Rich ID Updated','profile',10,0,3,60,10,true,jsonb_build_object('source','profile_editor')),
('settings_updated','Universe Settings Updated','settings',6,0,2,60,10,true,jsonb_build_object('source','settings'))
on conflict (event_key) do update set
title=excluded.title,section=excluded.section,xp_amount=excluded.xp_amount,coins_amount=excluded.coins_amount,rich_points_amount=excluded.rich_points_amount,cooldown_seconds=excluded.cooldown_seconds,daily_limit=excluded.daily_limit,is_active=true,metadata=public.xp_events.metadata||excluded.metadata,updated_at=now();

create index if not exists route_registry_enabled_path_idx on public.route_registry(is_enabled,route_path);
create index if not exists route_registry_section_idx on public.route_registry(section,auth_mode);
create index if not exists meta_avatars_active_runtime_idx on public.meta_avatars(user_id,is_active,is_controllable,is_realistic_3d);
create index if not exists avatar_motion_state_runtime_idx on public.avatar_motion_state(user_id,server_timestamp desc);
create index if not exists user_xp_ledger_user_created_idx on public.user_xp_ledger(user_id,created_at desc);
create index if not exists xp_event_queue_status_created_idx on public.xp_event_queue(status,created_at);

commit;