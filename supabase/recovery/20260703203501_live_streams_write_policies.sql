drop policy if exists live_streams_insert_own on public.live_streams;
drop policy if exists live_streams_update_own on public.live_streams;
create policy live_streams_insert_own on public.live_streams for insert to authenticated with check (creator_id = auth.uid());
create policy live_streams_update_own on public.live_streams for update to authenticated using (creator_id = auth.uid()) with check (creator_id = auth.uid());