do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname='supabase_realtime' and schemaname='public' and tablename='creator_dimension_access'
  ) then
    alter publication supabase_realtime add table public.creator_dimension_access;
  end if;
end $$;

insert into public.xp_events (event_key, title, section, xp_amount, coins_amount, rich_points_amount, cooldown_seconds, daily_limit, is_active, metadata)
values
  ('creator_page_updated','Creator Universe Updated','creator',25,0,10,0,20,true,'{"surface":"creator"}'::jsonb),
  ('creator_dimension_requested','Creator Dimension Requested','creator',15,0,5,0,10,true,'{"surface":"creator-dimensions"}'::jsonb),
  ('creator_dimension_entered','Creator Dimension Entered','creator',10,0,5,300,20,true,'{"surface":"creator-dimensions"}'::jsonb)
on conflict (event_key) do update set
  title=excluded.title,
  section=excluded.section,
  xp_amount=excluded.xp_amount,
  coins_amount=excluded.coins_amount,
  rich_points_amount=excluded.rich_points_amount,
  cooldown_seconds=excluded.cooldown_seconds,
  daily_limit=excluded.daily_limit,
  is_active=true,
  metadata=coalesce(public.xp_events.metadata,'{}'::jsonb)||excluded.metadata,
  updated_at=now();