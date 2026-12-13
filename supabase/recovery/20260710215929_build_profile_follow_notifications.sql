delete from public.followers where follower_id is null or following_id is null or follower_id = following_id;

alter table public.followers
  alter column follower_id set not null,
  alter column following_id set not null;

alter table public.followers
  drop constraint if exists followers_no_self_follow;

alter table public.followers
  add constraint followers_no_self_follow check (follower_id <> following_id);

create or replace function public.notify_profile_follow()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.rich_notifications (
    user_id,
    actor_id,
    type,
    title,
    body,
    target_table,
    target_type,
    target_id,
    target_url,
    emoji,
    action_label,
    action_url,
    metadata
  ) values (
    new.following_id,
    new.follower_id,
    'profile_follow',
    'New follower',
    'Someone followed your Rich Bizness profile.',
    'profiles',
    'profile',
    new.follower_id,
    '/profile.html?id=' || new.follower_id::text,
    '💨',
    'VIEW PROFILE',
    '/profile.html?id=' || new.follower_id::text,
    jsonb_build_object('follow_id', new.id)
  );
  return new;
end;
$$;

revoke all on function public.notify_profile_follow() from public;

drop trigger if exists trg_notify_profile_follow on public.followers;
create trigger trg_notify_profile_follow
after insert on public.followers
for each row execute function public.notify_profile_follow();
