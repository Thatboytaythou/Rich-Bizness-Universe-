drop policy if exists game_comments_owner_update on public.game_comments;
create policy game_comments_owner_update on public.game_comments for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists store_comments_owner_update on public.store_comments;
create policy store_comments_owner_update on public.store_comments for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());