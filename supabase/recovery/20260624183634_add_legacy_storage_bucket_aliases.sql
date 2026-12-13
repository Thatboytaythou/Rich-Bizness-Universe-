insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('Avatars', 'Avatars', true, 52428800, null),
  ('Gallery-Uploads', 'Gallery-Uploads', true, 314572800, null),
  ('Gaming-Uploads', 'Gaming-Uploads', true, 314572800, null),
  ('Music', 'Music', true, 314572800, null),
  ('Podcasts', 'Podcasts', true, 314572800, null),
  ('Profile-Images', 'Profile-Images', true, 52428800, null),
  ('Store-Products', 'Store-Products', true, 52428800, null),
  ('website_url', 'website_url', true, 52428800, null)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types,
  updated_at = now();