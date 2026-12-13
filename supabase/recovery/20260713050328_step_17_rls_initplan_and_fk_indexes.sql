do $$
declare
  p record;
  new_qual text;
  new_check text;
  stmt text;
begin
  for p in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname = 'public'
      and (
        coalesce(qual, '') ~ 'auth\.(uid|role|jwt)\(\)'
        or coalesce(with_check, '') ~ 'auth\.(uid|role|jwt)\(\)'
      )
  loop
    new_qual := p.qual;
    new_check := p.with_check;

    if new_qual is not null then
      new_qual := replace(new_qual, 'auth.uid()', '(select auth.uid())');
      new_qual := replace(new_qual, 'auth.role()', '(select auth.role())');
      new_qual := replace(new_qual, 'auth.jwt()', '(select auth.jwt())');
    end if;

    if new_check is not null then
      new_check := replace(new_check, 'auth.uid()', '(select auth.uid())');
      new_check := replace(new_check, 'auth.role()', '(select auth.role())');
      new_check := replace(new_check, 'auth.jwt()', '(select auth.jwt())');
    end if;

    stmt := format('alter policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
    if new_qual is not null then
      stmt := stmt || format(' using (%s)', new_qual);
    end if;
    if new_check is not null then
      stmt := stmt || format(' with check (%s)', new_check);
    end if;

    execute stmt;
  end loop;
end
$$;

-- Consolidate personality settings read access without overlapping permissive SELECT policies.
drop policy if exists rb_personality_settings_admin_all on public.rb_personality_settings;
drop policy if exists rb_personality_settings_public_read_active on public.rb_personality_settings;

create policy rb_personality_settings_read
on public.rb_personality_settings
for select
to public
using (is_active = true or (select public.rb_is_admin(3)));

create policy rb_personality_settings_admin_insert
on public.rb_personality_settings
for insert
to authenticated
with check ((select public.rb_is_admin(3)));

create policy rb_personality_settings_admin_update
on public.rb_personality_settings
for update
to authenticated
using ((select public.rb_is_admin(3)))
with check ((select public.rb_is_admin(3)));

create policy rb_personality_settings_admin_delete
on public.rb_personality_settings
for delete
to authenticated
using ((select public.rb_is_admin(3)));

-- Cover high-traffic foreign keys reported by the database advisor.
create index if not exists game_comments_game_id_fk_idx on public.game_comments(game_id);
create index if not exists game_comments_clip_id_fk_idx on public.game_comments(clip_id);
create index if not exists game_comments_user_id_fk_idx on public.game_comments(user_id);
create index if not exists game_likes_user_id_fk_idx on public.game_likes(user_id);
create index if not exists game_moves_user_id_fk_idx on public.game_moves(user_id);
create index if not exists game_room_members_user_id_fk_idx on public.game_room_members(user_id);
create index if not exists game_rooms_host_user_id_fk_idx on public.game_rooms(host_user_id);
create index if not exists live_chat_messages_user_id_fk_idx on public.live_chat_messages(user_id);
create index if not exists live_reactions_user_id_fk_idx on public.live_reactions(user_id);
create index if not exists live_recordings_user_id_fk_idx on public.live_recordings(user_id);
create index if not exists meta_chat_messages_world_id_fk_idx on public.meta_chat_messages(world_id);
create index if not exists meta_chat_messages_user_id_fk_idx on public.meta_chat_messages(user_id);
create index if not exists meta_room_members_user_id_fk_idx on public.meta_room_members(user_id);
create index if not exists meta_world_likes_user_id_fk_idx on public.meta_world_likes(user_id);
create index if not exists music_comments_user_id_fk_idx on public.music_comments(user_id);
create index if not exists music_likes_user_id_fk_idx on public.music_likes(user_id);
create index if not exists podcast_comments_user_id_fk_idx on public.podcast_comments(user_id);
create index if not exists podcast_likes_user_id_fk_idx on public.podcast_likes(user_id);
create index if not exists radio_likes_user_id_fk_idx on public.radio_likes(user_id);
create index if not exists sports_comments_user_id_fk_idx on public.sports_comments(user_id);
create index if not exists sports_reactions_user_id_fk_idx on public.sports_reactions(user_id);
create index if not exists rich_notifications_group_id_fk_idx on public.rich_notifications(group_id);
create index if not exists user_badges_badge_id_fk_idx on public.user_badges(badge_id);
create index if not exists user_product_unlocks_product_id_fk_idx on public.user_product_unlocks(product_id);
create index if not exists user_product_unlocks_order_id_fk_idx on public.user_product_unlocks(order_id);