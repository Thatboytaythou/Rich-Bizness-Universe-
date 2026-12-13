begin;

-- Feed reposts: keep one public read path and split owner mutations so SELECT is not evaluated twice.
drop policy if exists feed_reposts_owner_write on public.feed_reposts;
create policy feed_reposts_owner_insert on public.feed_reposts
  for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy feed_reposts_owner_update on public.feed_reposts
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy feed_reposts_owner_delete on public.feed_reposts
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- Uploads: merge public discovery and private owner reads into one SELECT policy.
drop policy if exists uploads_owner_read on public.uploads;
drop policy if exists uploads_public_read on public.uploads;
create policy uploads_visible_or_owner_read on public.uploads
  for select to anon, authenticated
  using (visibility = 'public'::text or user_id = (select auth.uid()));

-- Cache auth identity once per statement instead of once per row.
alter policy "game save history owner read" on public.game_save_history
  using (user_id = (select auth.uid()));

alter policy game_sessions_owner_update on public.game_sessions
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

alter policy gaming_uploads_delete_owner on public.gaming_uploads
  using ((select auth.uid()) = user_id);
alter policy gaming_uploads_update_owner on public.gaming_uploads
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter policy live_recordings_delete_owner on public.live_recordings
  using (((select auth.uid()) = creator_id) or ((select auth.uid()) = user_id));
alter policy live_recordings_update_owner on public.live_recordings
  using (((select auth.uid()) = creator_id) or ((select auth.uid()) = user_id))
  with check (((select auth.uid()) = creator_id) or ((select auth.uid()) = user_id));

alter policy creator_dimension_access_insert_own_pending on public.creator_dimension_access
  with check ((user_id = (select auth.uid())) and (status = 'pending'::text));
alter policy creator_dimension_access_select_own_or_admin on public.creator_dimension_access
  using ((user_id = (select auth.uid())) or exists (
    select 1 from public.admin_roles ar
    where ar.user_id = (select auth.uid())
      and ar.is_active = true
      and ar.permission_level >= 1
  ));
alter policy creator_dimension_access_admin_update on public.creator_dimension_access
  using (exists (
    select 1 from public.admin_roles ar
    where ar.user_id = (select auth.uid())
      and ar.is_active = true
      and ar.can_manage_platform = true
  ))
  with check (exists (
    select 1 from public.admin_roles ar
    where ar.user_id = (select auth.uid())
      and ar.is_active = true
      and ar.can_manage_platform = true
  ));
alter policy creator_dimension_access_admin_delete on public.creator_dimension_access
  using (exists (
    select 1 from public.admin_roles ar
    where ar.user_id = (select auth.uid())
      and ar.is_active = true
      and ar.can_manage_platform = true
  ));

alter policy radio_comments_owner_insert on public.radio_comments
  with check (user_id = (select auth.uid()));
alter policy gallery_saves_select_own on public.gallery_saves
  using ((select auth.uid()) = user_id);
alter policy gallery_saves_insert_own on public.gallery_saves
  with check ((select auth.uid()) = user_id);
alter policy gallery_saves_delete_own on public.gallery_saves
  using ((select auth.uid()) = user_id);
alter policy feed_post_saves_owner_all on public.feed_post_saves
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
alter policy live_member_activity_own_insert on public.live_member_activity
  with check (user_id = (select auth.uid()));
alter policy watch_sessions_own_select on public.watch_sessions
  using ((select auth.uid()) = user_id);

commit;