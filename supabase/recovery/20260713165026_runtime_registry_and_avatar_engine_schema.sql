begin;
create extension if not exists pgcrypto;

create table if not exists public.app_runtime_modules (
  id uuid primary key default gen_random_uuid(),
  module_key text not null unique,
  section text not null,
  route_path text not null,
  runtime_type text not null default 'web',
  engine text,
  entry_file text,
  manifest_url text,
  bundle_url text,
  api_namespace text,
  requires_auth boolean not null default false,
  is_enabled boolean not null default true,
  is_ready boolean not null default false,
  version text not null default '0.1.0',
  capabilities jsonb not null default '{}'::jsonb,
  controls jsonb not null default '{}'::jsonb,
  env_requirements jsonb not null default '{}'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.app_runtime_modules enable row level security;
drop policy if exists "runtime modules public read" on public.app_runtime_modules;
create policy "runtime modules public read" on public.app_runtime_modules for select using (is_enabled = true);

create table if not exists public.route_registry (
  route_key text primary key,
  route_path text not null unique,
  page_type text not null,
  section text not null,
  auth_mode text not null default 'public' check (auth_mode in ('public','guest_only','authenticated','owner','admin')),
  canonical_file text,
  rewrite_target text,
  nav_label text,
  is_home boolean not null default false,
  is_enabled boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.route_registry enable row level security;
drop policy if exists "route registry public read" on public.route_registry;
create policy "route registry public read" on public.route_registry for select using (is_enabled = true);

insert into public.route_registry(route_key,route_path,page_type,section,auth_mode,canonical_file,rewrite_target,nav_label,is_home)
values
  ('portal','/','portal','home','public','index.html','/portal.html','PORTAL',true),
  ('tap_in','/tap-in.html','auth','auth','guest_only','tap-in.html',null,'TAP IN',false),
  ('profile','/profile.html','profile','profile','authenticated','profile.html',null,'PROFILE',false),
  ('messages','/features/messages.html','feature','messages','authenticated','features/messages.html',null,'MESSAGES',false),
  ('edit','/features/edit.html','feature','profile','authenticated','features/edit.html',null,'EDIT',false),
  ('settings','/features/settings.html','feature','settings','authenticated','features/settings.html',null,'SETTINGS',false),
  ('notifications','/features/notifications.html','feature','notifications','authenticated','features/notifications.html',null,'ALERTS',false)
on conflict (route_key) do update set
  route_path=excluded.route_path,page_type=excluded.page_type,section=excluded.section,
  auth_mode=excluded.auth_mode,canonical_file=excluded.canonical_file,
  rewrite_target=excluded.rewrite_target,nav_label=excluded.nav_label,
  is_home=excluded.is_home,updated_at=now();

create table if not exists public.avatar_models (
  id uuid primary key default gen_random_uuid(),
  model_key text not null unique,
  title text not null,
  body_type text not null check (body_type in ('male','female','neutral','custom')),
  model_format text not null check (model_format in ('glb','gltf','fbx','vrm')),
  model_url text not null,
  rig_type text not null default 'humanoid',
  skeleton_map jsonb not null default '{}'::jsonb,
  lod_config jsonb not null default '{}'::jsonb,
  collision_config jsonb not null default '{}'::jsonb,
  camera_config jsonb not null default '{}'::jsonb,
  physics_config jsonb not null default '{}'::jsonb,
  face_rig_config jsonb not null default '{}'::jsonb,
  material_config jsonb not null default '{}'::jsonb,
  thumbnail_url text,
  preview_url text,
  is_realistic boolean not null default true,
  is_controllable boolean not null default true,
  is_active boolean not null default true,
  version text not null default '1.0.0',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.avatar_animation_clips (
  id uuid primary key default gen_random_uuid(),
  clip_key text not null unique,
  title text not null,
  animation_url text not null,
  animation_format text not null check (animation_format in ('glb','gltf','fbx','bvh')),
  state_group text not null check (state_group in ('idle','locomotion','jump','combat','emote','smoke','vehicle','interaction','cinematic')),
  loop_mode text not null default 'repeat' check (loop_mode in ('once','repeat','pingpong')),
  blend_in_ms integer not null default 180,
  blend_out_ms integer not null default 180,
  root_motion boolean not null default false,
  speed_multiplier numeric not null default 1,
  compatible_rigs text[] not null default array['humanoid']::text[],
  event_markers jsonb not null default '[]'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.avatar_controller_profiles (
  id uuid primary key default gen_random_uuid(),
  controller_key text not null unique,
  title text not null,
  input_scheme text not null default 'dual-stick',
  move_speed numeric not null default 4.5,
  sprint_speed numeric not null default 7.5,
  jump_force numeric not null default 6.5,
  gravity numeric not null default 18,
  turn_speed numeric not null default 8,
  acceleration numeric not null default 16,
  deceleration numeric not null default 20,
  camera_mode text not null default 'third-person',
  camera_config jsonb not null default '{}'::jsonb,
  touch_config jsonb not null default '{}'::jsonb,
  keyboard_config jsonb not null default '{}'::jsonb,
  gamepad_config jsonb not null default '{}'::jsonb,
  animation_state_map jsonb not null default '{}'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_avatar_loadouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  model_id uuid references public.avatar_models(id) on delete set null,
  controller_profile_id uuid references public.avatar_controller_profiles(id) on delete set null,
  display_name text,
  outfit_config jsonb not null default '{}'::jsonb,
  accessory_config jsonb not null default '{}'::jsonb,
  aura_config jsonb not null default '{}'::jsonb,
  weapon_config jsonb not null default '{}'::jsonb,
  smoke_config jsonb not null default '{}'::jsonb,
  emote_config jsonb not null default '{}'::jsonb,
  animation_overrides jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  version integer not null default 1,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id)
);

create table if not exists public.avatar_motion_state (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  world_id uuid references public.meta_worlds(id) on delete set null,
  room_id uuid references public.meta_rooms(id) on delete set null,
  position jsonb not null default '{"x":0,"y":0,"z":0}'::jsonb,
  rotation jsonb not null default '{"x":0,"y":0,"z":0}'::jsonb,
  velocity jsonb not null default '{"x":0,"y":0,"z":0}'::jsonb,
  locomotion_state text not null default 'idle',
  action_state text not null default 'none',
  active_clip_key text,
  grounded boolean not null default true,
  in_vehicle boolean not null default false,
  vehicle_state jsonb not null default '{}'::jsonb,
  input_state jsonb not null default '{}'::jsonb,
  sequence integer not null default 0,
  client_timestamp timestamptz,
  server_timestamp timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

alter table public.avatar_models enable row level security;
alter table public.avatar_animation_clips enable row level security;
alter table public.avatar_controller_profiles enable row level security;
alter table public.user_avatar_loadouts enable row level security;
alter table public.avatar_motion_state enable row level security;

drop policy if exists "avatar models public read" on public.avatar_models;
create policy "avatar models public read" on public.avatar_models for select using (is_active = true);
drop policy if exists "avatar clips public read" on public.avatar_animation_clips;
create policy "avatar clips public read" on public.avatar_animation_clips for select using (is_active = true);
drop policy if exists "avatar controllers public read" on public.avatar_controller_profiles;
create policy "avatar controllers public read" on public.avatar_controller_profiles for select using (is_active = true);
drop policy if exists "avatar loadouts owner read" on public.user_avatar_loadouts;
create policy "avatar loadouts owner read" on public.user_avatar_loadouts for select using (auth.uid() = user_id);
drop policy if exists "avatar loadouts owner write" on public.user_avatar_loadouts;
create policy "avatar loadouts owner write" on public.user_avatar_loadouts for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "avatar motion owner read" on public.avatar_motion_state;
create policy "avatar motion owner read" on public.avatar_motion_state for select using (auth.uid() = user_id);
drop policy if exists "avatar motion owner write" on public.avatar_motion_state;
create policy "avatar motion owner write" on public.avatar_motion_state for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

alter table public.meta_avatars
  add column if not exists avatar_model_id uuid references public.avatar_models(id) on delete set null,
  add column if not exists controller_profile_id uuid references public.avatar_controller_profiles(id) on delete set null,
  add column if not exists active_loadout_id uuid references public.user_avatar_loadouts(id) on delete set null,
  add column if not exists rig_state jsonb not null default '{}'::jsonb,
  add column if not exists animation_state jsonb not null default '{}'::jsonb,
  add column if not exists movement_settings jsonb not null default '{}'::jsonb,
  add column if not exists combat_settings jsonb not null default '{}'::jsonb,
  add column if not exists vehicle_settings jsonb not null default '{}'::jsonb,
  add column if not exists voice_settings jsonb not null default '{}'::jsonb,
  add column if not exists character_type text not null default 'custom',
  add column if not exists is_realistic_3d boolean not null default false,
  add column if not exists is_controllable boolean not null default false;

create index if not exists avatar_motion_world_room_idx on public.avatar_motion_state(world_id,room_id,server_timestamp desc);
create index if not exists avatar_clips_group_idx on public.avatar_animation_clips(state_group,is_active);
commit;