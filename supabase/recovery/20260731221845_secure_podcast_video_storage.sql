drop policy if exists podcast_video_public_read on storage.objects;
drop policy if exists podcast_video_owner_insert on storage.objects;
drop policy if exists podcast_video_owner_update on storage.objects;
drop policy if exists podcast_video_owner_delete on storage.objects;
create policy podcast_video_public_read on storage.objects for select to public using (bucket_id='podcast-video');
create policy podcast_video_owner_insert on storage.objects for insert to authenticated with check (bucket_id='podcast-video' and (storage.foldername(name))[1]=auth.uid()::text);
create policy podcast_video_owner_update on storage.objects for update to authenticated using (bucket_id='podcast-video' and owner_id=auth.uid()::text) with check (bucket_id='podcast-video' and owner_id=auth.uid()::text);
create policy podcast_video_owner_delete on storage.objects for delete to authenticated using (bucket_id='podcast-video' and owner_id=auth.uid()::text);