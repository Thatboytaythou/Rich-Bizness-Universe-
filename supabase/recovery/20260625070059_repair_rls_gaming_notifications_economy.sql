-- Repair app-side RLS blockers found during audit
-- Safe idempotent policies for game creation, notifications, creator balances, and score updates

alter table public.games enable row level security;
alter table public.rich_notifications enable row level security;
alter table public.creator_available_balances enable row level security;
alter table public.game_scores enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies where schemaname='public' and tablename='games' and policyname='games_auth_insert'
  ) then
    create policy games_auth_insert on public.games
      for insert to authenticated
      with check (true);
  end if;

  if not exists (
    select 1 from pg_policies where schemaname='public' and tablename='games' and policyname='games_auth_update'
  ) then
    create policy games_auth_update on public.games
      for update to authenticated
      using (true)
      with check (true);
  end if;

  if not exists (
    select 1 from pg_policies where schemaname='public' and tablename='rich_notifications' and policyname='rich_notifications_auth_insert'
  ) then
    create policy rich_notifications_auth_insert on public.rich_notifications
      for insert to authenticated
      with check (auth.uid() = user_id or actor_id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies where schemaname='public' and tablename='creator_available_balances' and policyname='creator_available_balances_owner_insert'
  ) then
    create policy creator_available_balances_owner_insert on public.creator_available_balances
      for insert to authenticated
      with check (auth.uid() = artist_user_id);
  end if;

  if not exists (
    select 1 from pg_policies where schemaname='public' and tablename='creator_available_balances' and policyname='creator_available_balances_owner_update'
  ) then
    create policy creator_available_balances_owner_update on public.creator_available_balances
      for update to authenticated
      using (auth.uid() = artist_user_id)
      with check (auth.uid() = artist_user_id);
  end if;

  if not exists (
    select 1 from pg_policies where schemaname='public' and tablename='game_scores' and policyname='game_scores_owner_update'
  ) then
    create policy game_scores_owner_update on public.game_scores
      for update to authenticated
      using (auth.uid() = user_id)
      with check (auth.uid() = user_id);
  end if;
end $$;