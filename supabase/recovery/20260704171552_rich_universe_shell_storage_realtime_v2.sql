alter table public.profiles add column if not exists onboarding_state text not null default 'needs_avatar';
alter table public.profiles add column if not exists has_avatar boolean not null default false;
alter table public.profiles add column if not exists has_profile_identity boolean not null default true;
alter table public.profiles add column if not exists last_route text not null default '/';
create index if not exists profiles_onboarding_state_idx on public.profiles(onboarding_state);

alter table public.profiles enable row level security;
alter table public.meta_avatars enable row level security;
alter table public.live_streams enable row level security;
alter table public.live_stream_members enable row level security;
alter table public.live_view_sessions enable row level security;

drop policy if exists profiles_select_own on public.profiles;
drop policy if exists profiles_insert_own on public.profiles;
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_select_own on public.profiles for select to authenticated using (id = auth.uid());
create policy profiles_insert_own on public.profiles for insert to authenticated with check (id = auth.uid());
create policy profiles_update_own on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists meta_avatars_select_own on public.meta_avatars;
drop policy if exists meta_avatars_insert_own on public.meta_avatars;
drop policy if exists meta_avatars_update_own on public.meta_avatars;
create policy meta_avatars_select_own on public.meta_avatars for select to authenticated using (user_id = auth.uid());
create policy meta_avatars_insert_own on public.meta_avatars for insert to authenticated with check (user_id = auth.uid());
create policy meta_avatars_update_own on public.meta_avatars for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists live_view_sessions_public_insert on public.live_view_sessions;
drop policy if exists live_view_sessions_insert_own on public.live_view_sessions;
create policy live_view_sessions_insert_own on public.live_view_sessions for insert to authenticated with check (user_id = auth.uid());

do $$
begin
  begin alter publication supabase_realtime add table public.live_streams; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.live_stream_members; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.live_view_sessions; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.live_chat_messages; exception when undefined_table then null; when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.live_reactions; exception when undefined_table then null; when duplicate_object then null; end;
end $$;
