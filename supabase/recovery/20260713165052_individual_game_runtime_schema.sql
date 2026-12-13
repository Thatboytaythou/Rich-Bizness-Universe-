begin;
alter table public.games
  add column if not exists runtime_key text,
  add column if not exists engine_type text,
  add column if not exists manifest_url text,
  add column if not exists bundle_url text,
  add column if not exists module_path text,
  add column if not exists version text not null default '0.1.0',
  add column if not exists is_playable boolean not null default false,
  add column if not exists runtime_status text not null default 'catalog_only',
  add column if not exists controls jsonb not null default '{}'::jsonb,
  add column if not exists capabilities jsonb not null default '{}'::jsonb,
  add column if not exists save_schema jsonb not null default '{}'::jsonb,
  add column if not exists netcode_config jsonb not null default '{}'::jsonb,
  add column if not exists anti_cheat_config jsonb not null default '{}'::jsonb,
  add column if not exists mobile_config jsonb not null default '{}'::jsonb;

update public.games
set runtime_key = coalesce(runtime_key, slug),
    module_path = coalesce(module_path, '/games/' || slug || '/'),
    runtime_status = case when is_playable then 'playable' else 'catalog_only' end,
    updated_at = now();

create unique index if not exists games_runtime_key_unique on public.games(runtime_key);

create table if not exists public.game_runtime_manifests (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  version text not null,
  engine_type text not null,
  entry_module text not null,
  asset_manifest jsonb not null default '{}'::jsonb,
  controls jsonb not null default '{}'::jsonb,
  gameplay_rules jsonb not null default '{}'::jsonb,
  scoring_rules jsonb not null default '{}'::jsonb,
  save_schema jsonb not null default '{}'::jsonb,
  network_schema jsonb not null default '{}'::jsonb,
  mobile_config jsonb not null default '{}'::jsonb,
  required_env jsonb not null default '{}'::jsonb,
  checksum text,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(game_id,version)
);

create table if not exists public.game_levels (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  level_key text not null,
  title text not null,
  level_order integer not null default 1,
  scene_url text,
  config jsonb not null default '{}'::jsonb,
  unlock_rule jsonb not null default '{}'::jsonb,
  reward_rule jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(game_id,level_key)
);

create table if not exists public.game_missions (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  mission_key text not null,
  title text not null,
  description text,
  mission_type text not null default 'progress',
  target_value integer not null default 1,
  xp_reward integer not null default 0,
  coin_reward integer not null default 0,
  unlocks jsonb not null default '{}'::jsonb,
  config jsonb not null default '{}'::jsonb,
  is_repeatable boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(game_id,mission_key)
);

create table if not exists public.game_player_progress (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  current_level integer not null default 1,
  xp integer not null default 0,
  best_score integer not null default 0,
  progress jsonb not null default '{}'::jsonb,
  settings jsonb not null default '{}'::jsonb,
  inventory jsonb not null default '{}'::jsonb,
  achievements jsonb not null default '[]'::jsonb,
  last_checkpoint jsonb not null default '{}'::jsonb,
  total_play_seconds bigint not null default 0,
  last_played_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(game_id,user_id)
);

alter table public.game_runtime_manifests enable row level security;
alter table public.game_levels enable row level security;
alter table public.game_missions enable row level security;
alter table public.game_player_progress enable row level security;

drop policy if exists "game manifests public read" on public.game_runtime_manifests;
create policy "game manifests public read" on public.game_runtime_manifests for select using (is_active = true);
drop policy if exists "game levels public read" on public.game_levels;
create policy "game levels public read" on public.game_levels for select using (is_active = true);
drop policy if exists "game missions public read" on public.game_missions;
create policy "game missions public read" on public.game_missions for select using (is_active = true);
drop policy if exists "game progress owner read" on public.game_player_progress;
create policy "game progress owner read" on public.game_player_progress for select using (auth.uid() = user_id);
drop policy if exists "game progress owner write" on public.game_player_progress;
create policy "game progress owner write" on public.game_player_progress for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create index if not exists game_progress_user_idx on public.game_player_progress(user_id,last_played_at desc);
create index if not exists game_manifest_active_idx on public.game_runtime_manifests(game_id,is_active);
commit;