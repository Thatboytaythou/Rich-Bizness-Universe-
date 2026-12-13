create or replace view public.public_profiles
with (security_barrier = true)
as
select
  id,
  username,
  display_name,
  bio,
  avatar_url,
  banner_url,
  rich_level,
  rank_title,
  online_status,
  last_seen_at,
  website_url,
  instagram_url,
  youtube_url,
  tiktok_url,
  facebook_url,
  snapchat_url,
  is_creator,
  is_artist,
  is_seller,
  is_verified,
  created_at
from public.profiles
where account_status = 'active';

revoke all on public.public_profiles from public, anon, authenticated;
grant select on public.public_profiles to anon, authenticated;

alter policy profiles_public_read on public.profiles to authenticated using (id = (select auth.uid()) or public.rb_is_admin(3));