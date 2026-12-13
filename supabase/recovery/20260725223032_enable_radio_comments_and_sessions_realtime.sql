do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname='supabase_realtime' and schemaname='public' and tablename='radio_comments'
  ) then
    alter publication supabase_realtime add table public.radio_comments;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname='supabase_realtime' and schemaname='public' and tablename='radio_sessions'
  ) then
    alter publication supabase_realtime add table public.radio_sessions;
  end if;
end $$;