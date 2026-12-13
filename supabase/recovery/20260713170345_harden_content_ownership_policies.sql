alter policy game_scores_auth_insert on public.game_scores to authenticated with check (user_id = (select auth.uid()));
alter policy game_sessions_owner_insert on public.game_sessions to authenticated with check (user_id = (select auth.uid()));
alter policy game_sessions_owner_read on public.game_sessions to authenticated using (user_id = (select auth.uid()));
alter policy game_clips_auth_insert on public.game_clips to authenticated with check (user_id = (select auth.uid()));
alter policy gaming_uploads_insert_owner on public.gaming_uploads to authenticated with check (user_id = (select auth.uid()));
alter policy tracks_insert_owner on public.tracks to authenticated with check (user_id = (select auth.uid()));
alter policy live_recordings_insert_owner on public.live_recordings to authenticated with check (creator_id = (select auth.uid()) and (user_id is null or user_id = (select auth.uid())));
alter policy live_reactions_auth_insert on public.live_reactions to authenticated with check (user_id = (select auth.uid()));
alter policy rich_notifications_owner_update on public.rich_notifications to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));