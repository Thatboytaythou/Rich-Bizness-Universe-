-- Remove unsafe broad private digital reads.
drop policy if exists "store_digital_owner_read" on storage.objects;

-- Keep the owner-scoped private digital read policy as the only client read path.
-- storage_store_digital_owner_read already enforces bucket_id + owner = auth.uid().

-- Remove redundant per-bucket INSERT policies. The canonical
-- storage_authenticated_upload_all_app_buckets policy remains.
drop policy if exists "avatars_auth_upload" on storage.objects;
drop policy if exists "gallery_media_auth_upload" on storage.objects;
drop policy if exists "game_assets_auth_upload" on storage.objects;
drop policy if exists "game_clips_auth_upload" on storage.objects;
drop policy if exists "game_covers_auth_upload" on storage.objects;
drop policy if exists "general_uploads_auth_upload" on storage.objects;
drop policy if exists "live_recordings_auth_upload" on storage.objects;
drop policy if exists "live_thumbnails_auth_upload" on storage.objects;
drop policy if exists "meta_avatars_auth_upload" on storage.objects;
drop policy if exists "meta_worlds_auth_upload" on storage.objects;
drop policy if exists "music_audio_auth_upload" on storage.objects;
drop policy if exists "music_covers_auth_upload" on storage.objects;
drop policy if exists "podcast_audio_auth_upload" on storage.objects;
drop policy if exists "podcast_covers_auth_upload" on storage.objects;
drop policy if exists "profile_banners_auth_upload" on storage.objects;
drop policy if exists "radio_covers_auth_upload" on storage.objects;
drop policy if exists "sports_clips_auth_upload" on storage.objects;
drop policy if exists "sports_covers_auth_upload" on storage.objects;
drop policy if exists "sports_media_auth_upload" on storage.objects;
drop policy if exists "store_digital_owner_upload" on storage.objects;
drop policy if exists "store_products_auth_upload" on storage.objects;
drop policy if exists "store_seller_media_auth_upload" on storage.objects;

-- Public upload metadata is limited to records explicitly marked public.
drop policy if exists "uploads_public_read" on public.uploads;
create policy "uploads_public_read"
on public.uploads
for select
to public
using (visibility = 'public');

-- Watch is publicly browsable, including its conversation lane.
drop policy if exists "watch_comments_read" on public.watch_comments;
create policy "watch_comments_public_read"
on public.watch_comments
for select
to public
using (true);

-- Narrow owner mutations to authenticated role instead of broad public role.
drop policy if exists "gaming_uploads_delete_owner" on public.gaming_uploads;
create policy "gaming_uploads_delete_owner"
on public.gaming_uploads
for delete
to authenticated
using (auth.uid() = user_id);

drop policy if exists "gaming_uploads_update_owner" on public.gaming_uploads;
create policy "gaming_uploads_update_owner"
on public.gaming_uploads
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "live_recordings_delete_owner" on public.live_recordings;
create policy "live_recordings_delete_owner"
on public.live_recordings
for delete
to authenticated
using (auth.uid() = creator_id or auth.uid() = user_id);

drop policy if exists "live_recordings_update_owner" on public.live_recordings;
create policy "live_recordings_update_owner"
on public.live_recordings
for update
to authenticated
using (auth.uid() = creator_id or auth.uid() = user_id)
with check (auth.uid() = creator_id or auth.uid() = user_id);

-- Creator dimension requests and admin mutations require authenticated identity.
drop policy if exists "creator_dimension_access_insert_own_pending" on public.creator_dimension_access;
create policy "creator_dimension_access_insert_own_pending"
on public.creator_dimension_access
for insert
to authenticated
with check (user_id = auth.uid() and status = 'pending');

drop policy if exists "creator_dimension_access_select_own_or_admin" on public.creator_dimension_access;
create policy "creator_dimension_access_select_own_or_admin"
on public.creator_dimension_access
for select
to authenticated
using (
  user_id = auth.uid()
  or exists (
    select 1 from public.admin_roles ar
    where ar.user_id = auth.uid()
      and ar.is_active = true
      and ar.permission_level >= 1
  )
);

drop policy if exists "creator_dimension_access_admin_update" on public.creator_dimension_access;
create policy "creator_dimension_access_admin_update"
on public.creator_dimension_access
for update
to authenticated
using (
  exists (
    select 1 from public.admin_roles ar
    where ar.user_id = auth.uid()
      and ar.is_active = true
      and ar.can_manage_platform = true
  )
)
with check (
  exists (
    select 1 from public.admin_roles ar
    where ar.user_id = auth.uid()
      and ar.is_active = true
      and ar.can_manage_platform = true
  )
);

drop policy if exists "creator_dimension_access_admin_delete" on public.creator_dimension_access;
create policy "creator_dimension_access_admin_delete"
on public.creator_dimension_access
for delete
to authenticated
using (
  exists (
    select 1 from public.admin_roles ar
    where ar.user_id = auth.uid()
      and ar.is_active = true
      and ar.can_manage_platform = true
  )
);