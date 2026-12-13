create or replace function public.rb_sync_meta_avatar_to_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
     set display_name = coalesce(new.display_name, profiles.display_name),
         avatar_url = coalesce(new.avatar_url, profiles.avatar_url, '/images/brand/Avatar-hero-Banner.png.jpeg'),
         rich_level = coalesce(new.level, profiles.rich_level, 1),
         rich_points = coalesce(new.xp, profiles.rich_points, 0),
         rank_title = coalesce(new.rank, profiles.rank_title, 'Biz Legend'),
         metadata = coalesce(profiles.metadata, '{}'::jsonb)
           || jsonb_build_object(
                'avatar_required', true,
                'avatar_source', 'meta_avatars',
                'avatar_config', coalesce(new.metadata->'avatar_config', '{}'::jsonb),
                'meta_avatar_id', new.id
              ),
         updated_at = now()
   where profiles.id = new.user_id;
  return new;
end;
$$;

drop trigger if exists rb_meta_avatars_profile_sync on public.meta_avatars;
create trigger rb_meta_avatars_profile_sync
after insert or update on public.meta_avatars
for each row execute function public.rb_sync_meta_avatar_to_profile();

create or replace function public.save_meta_avatar(
  p_aura text default 'emerald-gold',
  p_outfit text default 'rich-default',
  p_motion text default 'idle-float',
  p_avatar_url text default '/images/brand/Avatar-hero-Banner.png.jpeg',
  p_model_url text default '/images/brand/meta-avatar.png.jpeg',
  p_display_name text default null,
  p_rank text default 'Biz Legend',
  p_level integer default 1,
  p_xp integer default 0,
  p_avatar_config jsonb default '{}'::jsonb
)
returns public.meta_avatars
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.meta_avatars;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  insert into public.profiles (
    id, username, display_name, avatar_url, banner_url,
    rich_level, rank_title, rich_points, online_status, metadata, updated_at
  ) values (
    v_uid,
    'rich_' || replace(v_uid::text, '-', '_'),
    coalesce(nullif(p_display_name, ''), 'Rich User'),
    coalesce(nullif(p_avatar_url, ''), '/images/brand/Avatar-hero-Banner.png.jpeg'),
    '/images/brand/IMG_5997.png',
    greatest(coalesce(p_level, 1), 1),
    coalesce(nullif(p_rank, ''), 'Biz Legend'),
    greatest(coalesce(p_xp, 0), 0),
    'online',
    jsonb_build_object('avatar_required', true, 'avatar_source', 'save_meta_avatar'),
    now()
  )
  on conflict (id) do update set
    display_name = coalesce(nullif(excluded.display_name, ''), public.profiles.display_name),
    avatar_url = coalesce(nullif(excluded.avatar_url, ''), public.profiles.avatar_url),
    banner_url = coalesce(public.profiles.banner_url, '/images/brand/IMG_5997.png'),
    rich_level = greatest(coalesce(excluded.rich_level, public.profiles.rich_level, 1), 1),
    rank_title = coalesce(nullif(excluded.rank_title, ''), public.profiles.rank_title, 'Biz Legend'),
    rich_points = greatest(coalesce(excluded.rich_points, public.profiles.rich_points, 0), 0),
    online_status = 'online',
    metadata = coalesce(public.profiles.metadata, '{}'::jsonb) || excluded.metadata,
    updated_at = now();

  insert into public.meta_avatars (
    user_id, display_name, avatar_url, model_url, aura, rank, level, xp,
    is_active, metadata, updated_at
  ) values (
    v_uid,
    coalesce(nullif(p_display_name, ''), 'Rich User'),
    coalesce(nullif(p_avatar_url, ''), '/images/brand/Avatar-hero-Banner.png.jpeg'),
    coalesce(nullif(p_model_url, ''), '/images/brand/meta-avatar.png.jpeg'),
    coalesce(nullif(p_aura, ''), 'emerald-gold'),
    coalesce(nullif(p_rank, ''), 'Biz Legend'),
    greatest(coalesce(p_level, 1), 1),
    greatest(coalesce(p_xp, 0), 0),
    true,
    jsonb_build_object(
      'avatar_config', coalesce(p_avatar_config, '{}'::jsonb)
        || jsonb_build_object('aura', p_aura, 'outfit', p_outfit, 'motion', p_motion, 'version', 42),
      'banner_url', '/images/brand/IMG_5997.png',
      'synced_from', 'save_meta_avatar'
    ),
    now()
  )
  on conflict (user_id) do update set
    display_name = excluded.display_name,
    avatar_url = excluded.avatar_url,
    model_url = excluded.model_url,
    aura = excluded.aura,
    rank = excluded.rank,
    level = excluded.level,
    xp = excluded.xp,
    is_active = true,
    metadata = coalesce(public.meta_avatars.metadata, '{}'::jsonb) || excluded.metadata,
    updated_at = now()
  returning * into v_row;

  return v_row;
end;
$$;

grant execute on function public.save_meta_avatar(text, text, text, text, text, text, text, integer, integer, jsonb) to authenticated;

do $$
begin
  alter publication supabase_realtime add table public.meta_avatars;
exception when duplicate_object then null;
end $$;