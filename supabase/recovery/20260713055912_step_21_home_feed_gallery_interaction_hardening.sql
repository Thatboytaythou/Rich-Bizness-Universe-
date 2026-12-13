create index if not exists feed_posts_visibility_section_created_idx on public.feed_posts (visibility, section, created_at desc);
create index if not exists feed_comments_post_created_idx on public.feed_comments (post_id, created_at asc);
create unique index if not exists feed_post_views_post_session_unique on public.feed_post_views (post_id, session_id) where session_id is not null;

insert into public.system_health_checks(service,status,latency_ms,message,metadata,checked_at)
values ('home-feed-gallery','ok',null,'Step 21 interaction states, deep-link focus, comment sheet, offline recovery, and feed query coverage locked','{"source":"step_21"}'::jsonb,now());