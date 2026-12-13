create table if not exists public.tracks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  username text,
  display_name text,
  title text not null default 'Untitled Track',
  description text,
  audio_url text,
  cover_url text default '/images/brand/IMG_5997.png',
  genre text default 'rich-bizness',
  mood text,
  duration_seconds integer default 0,
  play_count integer default 0,
  like_count integer default 0,
  comment_count integer default 0,
  repost_count integer default 0,
  is_explicit boolean default false,
  is_featured boolean default false,
  is_published boolean default true,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.live_recordings (
  id uuid primary key default gen_random_uuid(),
  stream_id uuid references public.live_streams(id) on delete set null,
  creator_id uuid references public.profiles(id) on delete set null,
  user_id uuid references public.profiles(id) on delete set null,
  title text default 'Live Recording',
  description text,
  recording_url text,
  thumbnail_url text default '/images/brand/IMG_5997.png',
  cover_url text default '/images/brand/IMG_5997.png',
  duration_seconds integer default 0,
  status text default 'ready',
  visibility text default 'public',
  view_count integer default 0,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.gaming_uploads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  username text,
  display_name text,
  title text default 'Gaming Upload',
  description text,
  caption text,
  game_id uuid references public.games(id) on delete set null,
  game_slug text,
  category text default 'gaming',
  media_type text default 'video',
  file_url text,
  clip_url text,
  thumbnail_url text default '/images/brand/IMG_5997.png',
  bucket text,
  file_path text,
  visibility text default 'public',
  processing_status text default 'ready',
  view_count integer default 0,
  like_count integer default 0,
  comment_count integer default 0,
  is_featured boolean default false,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists tracks_user_id_idx on public.tracks(user_id);
create index if not exists tracks_created_at_idx on public.tracks(created_at desc);
create index if not exists live_recordings_stream_id_idx on public.live_recordings(stream_id);
create index if not exists live_recordings_creator_id_idx on public.live_recordings(creator_id);
create index if not exists gaming_uploads_user_id_idx on public.gaming_uploads(user_id);
create index if not exists gaming_uploads_game_id_idx on public.gaming_uploads(game_id);

alter table public.tracks enable row level security;
alter table public.live_recordings enable row level security;
alter table public.gaming_uploads enable row level security;

drop policy if exists "tracks_select_public" on public.tracks;
create policy "tracks_select_public" on public.tracks for select using (true);
drop policy if exists "tracks_insert_owner" on public.tracks;
create policy "tracks_insert_owner" on public.tracks for insert with check (auth.uid() = user_id or user_id is null);
drop policy if exists "tracks_update_owner" on public.tracks;
create policy "tracks_update_owner" on public.tracks for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "tracks_delete_owner" on public.tracks;
create policy "tracks_delete_owner" on public.tracks for delete using (auth.uid() = user_id);

drop policy if exists "live_recordings_select_public" on public.live_recordings;
create policy "live_recordings_select_public" on public.live_recordings for select using (true);
drop policy if exists "live_recordings_insert_owner" on public.live_recordings;
create policy "live_recordings_insert_owner" on public.live_recordings for insert with check (auth.uid() = creator_id or auth.uid() = user_id or creator_id is null);
drop policy if exists "live_recordings_update_owner" on public.live_recordings;
create policy "live_recordings_update_owner" on public.live_recordings for update using (auth.uid() = creator_id or auth.uid() = user_id) with check (auth.uid() = creator_id or auth.uid() = user_id);
drop policy if exists "live_recordings_delete_owner" on public.live_recordings;
create policy "live_recordings_delete_owner" on public.live_recordings for delete using (auth.uid() = creator_id or auth.uid() = user_id);

drop policy if exists "gaming_uploads_select_public" on public.gaming_uploads;
create policy "gaming_uploads_select_public" on public.gaming_uploads for select using (true);
drop policy if exists "gaming_uploads_insert_owner" on public.gaming_uploads;
create policy "gaming_uploads_insert_owner" on public.gaming_uploads for insert with check (auth.uid() = user_id or user_id is null);
drop policy if exists "gaming_uploads_update_owner" on public.gaming_uploads;
create policy "gaming_uploads_update_owner" on public.gaming_uploads for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "gaming_uploads_delete_owner" on public.gaming_uploads;
create policy "gaming_uploads_delete_owner" on public.gaming_uploads for delete using (auth.uid() = user_id);

drop trigger if exists tracks_updated_at on public.tracks;
create trigger tracks_updated_at before update on public.tracks for each row execute function public.handle_updated_at();
drop trigger if exists live_recordings_updated_at on public.live_recordings;
create trigger live_recordings_updated_at before update on public.live_recordings for each row execute function public.handle_updated_at();
drop trigger if exists gaming_uploads_updated_at on public.gaming_uploads;
create trigger gaming_uploads_updated_at before update on public.gaming_uploads for each row execute function public.handle_updated_at();

alter publication supabase_realtime add table public.tracks;
alter publication supabase_realtime add table public.live_recordings;
alter publication supabase_realtime add table public.gaming_uploads;