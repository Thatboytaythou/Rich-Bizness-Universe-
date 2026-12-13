drop policy if exists live_streams_public_read on public.live_streams;
create policy live_streams_public_read on public.live_streams for select using (true);