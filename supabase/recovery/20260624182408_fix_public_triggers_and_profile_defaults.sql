create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

alter table public.profiles
  alter column avatar_url set default '/images/brand/Avatar-hero-Banner.png.jpeg',
  alter column banner_url set default '/images/brand/IMG_5997.png';

update public.profiles
set
  avatar_url = case
    when avatar_url is null or avatar_url = '' or avatar_url like '%project-avatar%' or avatar_url like '%/images/profile/default-avatar.png%'
    then '/images/brand/Avatar-hero-Banner.png.jpeg'
    else avatar_url
  end,
  banner_url = case
    when banner_url is null or banner_url = '' or banner_url like '%hero-banner.png%' or banner_url like '%/images/profile/default-banner.png%'
    then '/images/brand/IMG_5997.png'
    else banner_url
  end,
  rank_title = coalesce(nullif(rank_title, ''), 'Biz Legend'),
  online_status = coalesce(nullif(online_status, ''), 'online'),
  metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('avatar_required', true, 'starter_avatar', false, 'avatar_source', 'avatar-builder'),
  updated_at = now()
where
  avatar_url is null
  or avatar_url = ''
  or avatar_url like '%project-avatar%'
  or avatar_url like '%/images/profile/default-avatar.png%'
  or banner_url is null
  or banner_url = ''
  or banner_url like '%hero-banner.png%'
  or banner_url like '%/images/profile/default-banner.png%'
  or rank_title is null
  or rank_title = ''
  or online_status is null
  or online_status = '';
