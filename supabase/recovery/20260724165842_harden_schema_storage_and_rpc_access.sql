begin;

-- Keep the public profile snapshot available, but require authentication for app-only sections.
revoke execute on function public.rb_feed_action(text,jsonb) from anon;
revoke execute on function public.rb_feed_snapshot(text,integer,uuid) from anon;
revoke execute on function public.rb_gallery_snapshot(uuid,integer) from anon;
revoke execute on function public.rb_gaming_snapshot() from anon;
revoke execute on function public.rb_global_search(text,integer) from anon;
revoke execute on function public.rb_live_snapshot(uuid) from anon;
revoke execute on function public.rb_music_snapshot(uuid,integer) from anon;
revoke execute on function public.rb_podcast_snapshot(uuid,integer) from anon;
revoke execute on function public.rb_radio_snapshot(uuid,integer) from anon;
revoke execute on function public.rb_search_snapshot(text,text,integer) from anon;
revoke execute on function public.rb_sports_snapshot(integer) from anon;
revoke execute on function public.rb_watch_snapshot(text,uuid) from anon;

-- Public buckets serve public URLs directly; duplicate broad listing policy is unnecessary.
drop policy if exists gallery_media_public_read on storage.objects;

-- Lock SECURITY DEFINER resolution to known schemas while preserving existing logic.
do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as signature
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
  loop
    execute format('alter function %s set search_path = public, extensions, auth, storage, pg_temp', r.signature);
  end loop;
end $$;

-- Explicit MIME controls for legacy/case-variant buckets; no bucket is deleted or renamed.
update storage.buckets set allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','image/avif'] where id in ('Avatars','Profile-Images');
update storage.buckets set allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','image/avif','video/mp4','video/webm','video/quicktime'] where id in ('Gallery-Uploads','Gaming-Uploads','general-uploads');
update storage.buckets set allowed_mime_types = array['audio/mpeg','audio/mp4','audio/x-m4a','audio/wav','audio/ogg','audio/flac'] where id in ('Music','podcast-audio','Podcasts');
update storage.buckets set allowed_mime_types = array['model/gltf-binary','model/gltf+json','application/octet-stream','application/json','image/jpeg','image/png','image/webp'] where id = 'game-assets';
update storage.buckets set allowed_mime_types = array['model/gltf-binary','model/gltf+json','application/octet-stream','application/json','image/jpeg','image/png','image/webp','audio/mpeg','audio/ogg','video/mp4','video/webm'] where id = 'meta-worlds';
update storage.buckets set allowed_mime_types = array['application/pdf','application/zip','application/x-zip-compressed','application/octet-stream','audio/mpeg','audio/mp4','video/mp4','image/jpeg','image/png','image/webp'] where id = 'store-digital';
update storage.buckets set allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','image/avif'] where id in ('Store-Products','website_url');

commit;