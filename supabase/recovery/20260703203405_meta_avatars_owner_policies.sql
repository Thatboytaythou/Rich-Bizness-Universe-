drop policy if exists meta_avatars_select_own on public.meta_avatars;
drop policy if exists meta_avatars_insert_own on public.meta_avatars;
drop policy if exists meta_avatars_update_own on public.meta_avatars;
create policy meta_avatars_select_own on public.meta_avatars for select to authenticated using (user_id = auth.uid());
create policy meta_avatars_insert_own on public.meta_avatars for insert to authenticated with check (user_id = auth.uid());
create policy meta_avatars_update_own on public.meta_avatars for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());