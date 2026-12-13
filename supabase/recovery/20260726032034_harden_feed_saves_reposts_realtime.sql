alter table public.feed_post_saves enable row level security;
alter table public.feed_reposts enable row level security;

grant select, insert, delete on table public.feed_post_saves to authenticated;
grant select, insert, delete on table public.feed_reposts to authenticated;

revoke all on table public.feed_post_saves from anon;
revoke all on table public.feed_reposts from anon;

drop policy if exists feed_post_saves_select_own on public.feed_post_saves;
create policy feed_post_saves_select_own
on public.feed_post_saves
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists feed_post_saves_insert_own on public.feed_post_saves;
create policy feed_post_saves_insert_own
on public.feed_post_saves
for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists feed_post_saves_delete_own on public.feed_post_saves;
create policy feed_post_saves_delete_own
on public.feed_post_saves
for delete
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists feed_reposts_select_visible on public.feed_reposts;
create policy feed_reposts_select_visible
on public.feed_reposts
for select
to authenticated
using (
  (select auth.uid()) = user_id
  or exists (
    select 1
    from public.feed_posts p
    where p.id = feed_reposts.post_id
      and p.visibility = 'public'
      and coalesce(p.moderation_state,'approved') <> 'blocked'
  )
);

drop policy if exists feed_reposts_insert_own on public.feed_reposts;
create policy feed_reposts_insert_own
on public.feed_reposts
for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists feed_reposts_delete_own on public.feed_reposts;
create policy feed_reposts_delete_own
on public.feed_reposts
for delete
to authenticated
using ((select auth.uid()) = user_id);

create index if not exists feed_post_saves_post_created_idx
  on public.feed_post_saves (post_id, created_at desc);
create index if not exists feed_reposts_user_created_idx
  on public.feed_reposts (user_id, created_at desc);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname='supabase_realtime' and schemaname='public' and tablename='feed_post_saves'
  ) then
    alter publication supabase_realtime add table public.feed_post_saves;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname='supabase_realtime' and schemaname='public' and tablename='feed_reposts'
  ) then
    alter publication supabase_realtime add table public.feed_reposts;
  end if;
end $$;