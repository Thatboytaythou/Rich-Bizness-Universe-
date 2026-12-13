revoke execute on function public.rb_profile_universe_snapshot(uuid) from anon;

drop policy if exists podcast_video_public_read on storage.objects;
create policy podcast_video_public_object_read
on storage.objects
for select
to public
using (
  bucket_id = 'podcast-video'
  and name is not null
  and name <> ''
);