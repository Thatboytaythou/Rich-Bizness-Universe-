begin;
alter table public.live_streams
  add column if not exists stream_protocol text default 'livekit',
  add column if not exists latency_mode text default 'interactive',
  add column if not exists recording_enabled boolean not null default true,
  add column if not exists transcription_enabled boolean not null default false,
  add column if not exists moderation_config jsonb not null default '{}'::jsonb,
  add column if not exists layout_config jsonb not null default '{}'::jsonb,
  add column if not exists quality_config jsonb not null default '{}'::jsonb;

alter table public.feed_posts
  add column if not exists audience_scope jsonb not null default '{}'::jsonb,
  add column if not exists remix_source_id uuid,
  add column if not exists moderation_state text not null default 'clear',
  add column if not exists ranking_signals jsonb not null default '{}'::jsonb,
  add column if not exists engagement_config jsonb not null default '{}'::jsonb;

alter table public.profiles
  add column if not exists auth_provider text,
  add column if not exists account_status text not null default 'active',
  add column if not exists identity_version integer not null default 1,
  add column if not exists preferred_avatar_loadout_id uuid references public.user_avatar_loadouts(id) on delete set null,
  add column if not exists capability_flags jsonb not null default '{}'::jsonb,
  add column if not exists privacy_config jsonb not null default '{}'::jsonb,
  add column if not exists notification_config jsonb not null default '{}'::jsonb;

alter table public.meta_worlds
  add column if not exists scene_manifest_url text,
  add column if not exists engine_type text,
  add column if not exists physics_config jsonb not null default '{}'::jsonb,
  add column if not exists lighting_config jsonb not null default '{}'::jsonb,
  add column if not exists spawn_config jsonb not null default '{}'::jsonb,
  add column if not exists max_concurrent_users integer not null default 64,
  add column if not exists voice_enabled boolean not null default true,
  add column if not exists avatar_required boolean not null default true;

create table if not exists public.app_env_contract (
  env_key text primary key,
  scope text not null check (scope in ('public','server','edge','build')),
  required boolean not null default true,
  description text,
  value_type text not null default 'string',
  safe_to_expose boolean not null default false,
  used_by text[] not null default '{}'::text[],
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.app_env_contract enable row level security;
drop policy if exists "env contract public read safe rows" on public.app_env_contract;
create policy "env contract public read safe rows" on public.app_env_contract for select using (safe_to_expose = true);

insert into public.app_env_contract(env_key,scope,required,description,value_type,safe_to_expose,used_by)
values
 ('VITE_SUPABASE_URL','public',true,'Supabase project URL','url',true,array['github','vercel','web']),
 ('VITE_SUPABASE_PUBLISHABLE_KEY','public',true,'Supabase publishable browser key','string',true,array['github','vercel','web']),
 ('SUPABASE_SERVICE_ROLE_KEY','server',true,'Server-only Supabase service role key','secret',false,array['vercel','edge']),
 ('LIVEKIT_URL','public',false,'LiveKit websocket URL','url',true,array['vercel','web']),
 ('LIVEKIT_API_KEY','server',false,'LiveKit server API key','secret',false,array['vercel','edge']),
 ('LIVEKIT_API_SECRET','server',false,'LiveKit server API secret','secret',false,array['vercel','edge']),
 ('STRIPE_SECRET_KEY','server',false,'Stripe secret key','secret',false,array['vercel','edge']),
 ('STRIPE_WEBHOOK_SECRET','server',false,'Stripe webhook signing secret','secret',false,array['vercel','edge'])
on conflict (env_key) do update set
 scope=excluded.scope,required=excluded.required,description=excluded.description,
 value_type=excluded.value_type,safe_to_expose=excluded.safe_to_expose,
 used_by=excluded.used_by,updated_at=now();

create index if not exists runtime_modules_section_idx on public.app_runtime_modules(section,is_enabled,is_ready);
commit;