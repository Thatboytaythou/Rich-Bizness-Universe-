create index if not exists sports_posts_sport_created_at_idx on public.sports_posts (sport, created_at desc);
create index if not exists sports_comments_post_created_at_idx on public.sports_comments (post_id, created_at desc);
create index if not exists meta_worlds_featured_created_at_idx on public.meta_worlds (is_featured desc, created_at desc);
create index if not exists meta_portals_world_sort_idx on public.meta_portals (world_id, sort_order) where is_active = true;
insert into public.storage_bucket_routes (route_key,section,bucket,target_table,target_column,media_type,max_file_size_mb,is_public,requires_auth,processing_type,metadata)
values ('sports','sports','sports-media','sports_uploads','file_url','video',500,true,true,'metadata','{"owner":"sports-owner"}'::jsonb)
on conflict (route_key) do update set section=excluded.section,bucket=excluded.bucket,target_table=excluded.target_table,target_column=excluded.target_column,media_type=excluded.media_type,max_file_size_mb=excluded.max_file_size_mb,is_public=excluded.is_public,requires_auth=excluded.requires_auth,processing_type=excluded.processing_type,metadata=excluded.metadata,updated_at=now();