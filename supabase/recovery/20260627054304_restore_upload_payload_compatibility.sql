alter table public.feed_posts add column if not exists title text;
alter table public.feed_posts add column if not exists post_type text;
alter table public.feed_posts add column if not exists file_url text;
alter table public.feed_posts add column if not exists cover_url text;

alter table public.music_tracks add column if not exists artist_user_id uuid references public.profiles(id) on delete set null;
alter table public.music_tracks add column if not exists file_url text;
alter table public.music_tracks add column if not exists visibility text default 'public';

alter table public.podcast_episodes add column if not exists creator_id uuid references public.profiles(id) on delete set null;
alter table public.podcast_episodes add column if not exists file_url text;
alter table public.podcast_episodes add column if not exists visibility text default 'public';

create index if not exists idx_feed_posts_section_created_at on public.feed_posts(section, created_at desc);
create index if not exists idx_music_tracks_user_created_at on public.music_tracks(user_id, created_at desc);
create index if not exists idx_podcast_episodes_user_created_at on public.podcast_episodes(user_id, created_at desc);