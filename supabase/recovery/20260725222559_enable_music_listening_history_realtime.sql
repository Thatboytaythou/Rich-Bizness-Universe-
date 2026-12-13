do $$
begin
  if exists (
    select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname='audio_listening_history'
  ) and not exists (
    select 1 from pg_publication_tables
    where pubname='supabase_realtime' and schemaname='public' and tablename='audio_listening_history'
  ) then
    alter publication supabase_realtime add table public.audio_listening_history;
  end if;
end $$;