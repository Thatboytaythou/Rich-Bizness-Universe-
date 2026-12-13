create table if not exists public.audio_listening_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  source_type text not null check (source_type in ('track','podcast','radio')),
  source_id uuid not null,
  progress_seconds integer not null default 0,
  completed boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  last_played_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique(user_id, source_type, source_id)
);
alter table public.audio_listening_history enable row level security;
drop policy if exists audio_history_select_own on public.audio_listening_history;
create policy audio_history_select_own on public.audio_listening_history for select using (auth.uid() = user_id);
drop policy if exists audio_history_insert_own on public.audio_listening_history;
create policy audio_history_insert_own on public.audio_listening_history for insert with check (auth.uid() = user_id);
drop policy if exists audio_history_update_own on public.audio_listening_history;
create policy audio_history_update_own on public.audio_listening_history for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create index if not exists audio_listening_history_user_last_idx on public.audio_listening_history(user_id,last_played_at desc);