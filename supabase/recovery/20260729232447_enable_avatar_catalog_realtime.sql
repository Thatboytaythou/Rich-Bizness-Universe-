do $$ begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='avatar_animation_clips') then
  alter publication supabase_realtime add table public.avatar_animation_clips;
 end if;
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='avatar_controller_profiles') then
  alter publication supabase_realtime add table public.avatar_controller_profiles;
 end if;
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='avatar_models') then
  alter publication supabase_realtime add table public.avatar_models;
 end if;
end $$;