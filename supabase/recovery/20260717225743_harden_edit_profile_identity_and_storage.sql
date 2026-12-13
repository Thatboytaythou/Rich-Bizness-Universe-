create or replace function public.rb_save_profile_identity(
  p_username text,
  p_display_name text,
  p_bio text default null,
  p_avatar_url text default null,
  p_banner_url text default null,
  p_favorite_section text default 'portal',
  p_website_url text default null,
  p_instagram_url text default null,
  p_youtube_url text default null,
  p_tiktok_url text default null,
  p_facebook_url text default null,
  p_snapchat_url text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_user uuid := auth.uid();
  v_username text := lower(trim(coalesce(p_username,'')));
  v_display text := trim(coalesce(p_display_name,''));
  v_bio text := nullif(trim(coalesce(p_bio,'')),'');
  v_section text := lower(trim(coalesce(p_favorite_section,'portal')));
  v_urls text[] := array[p_website_url,p_instagram_url,p_youtube_url,p_tiktok_url,p_facebook_url,p_snapchat_url];
  v_url text;
  v_profile public.profiles%rowtype;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if v_username !~ '^[a-z0-9_]{3,30}$' then raise exception 'Username must be 3-30 lowercase letters, numbers, or underscores'; end if;
  if exists(select 1 from public.profiles where lower(username)=v_username and id<>v_user) then raise exception 'That username is already taken'; end if;
  if char_length(v_display) < 1 or char_length(v_display) > 60 then raise exception 'Display name must be 1-60 characters'; end if;
  if char_length(coalesce(v_bio,'')) > 300 then raise exception 'Bio must be 300 characters or fewer'; end if;
  if v_section not in ('portal','feed','gallery','live','watch','music','podcast','radio','sports','store','gaming','meta','profile') then raise exception 'Favorite section is invalid'; end if;
  foreach v_url in array v_urls loop
    if nullif(trim(coalesce(v_url,'')),'') is not null and trim(v_url) !~* '^https?://[^[:space:]]+$' then
      raise exception 'Social and website links must begin with http:// or https://';
    end if;
  end loop;

  update public.profiles set
    username=v_username,
    display_name=v_display,
    full_name=v_display,
    bio=v_bio,
    avatar_url=nullif(trim(coalesce(p_avatar_url,'')),''),
    banner_url=nullif(trim(coalesce(p_banner_url,'')),''),
    favorite_section=v_section,
    website_url=nullif(trim(coalesce(p_website_url,'')),''),
    instagram_url=nullif(trim(coalesce(p_instagram_url,'')),''),
    youtube_url=nullif(trim(coalesce(p_youtube_url,'')),''),
    tiktok_url=nullif(trim(coalesce(p_tiktok_url,'')),''),
    facebook_url=nullif(trim(coalesce(p_facebook_url,'')),''),
    snapchat_url=nullif(trim(coalesce(p_snapchat_url,'')),''),
    has_avatar=nullif(trim(coalesce(p_avatar_url,'')),'') is not null,
    has_profile_identity=true,
    onboarding_state='complete',
    identity_version=greatest(coalesce(identity_version,1),3),
    updated_at=now()
  where id=v_user
  returning * into v_profile;

  if not found then raise exception 'Profile not found'; end if;

  insert into public.meta_avatars(user_id,display_name,avatar_url,is_active,updated_at)
  values(v_user,v_display,nullif(trim(coalesce(p_avatar_url,'')),''),true,now())
  on conflict(user_id) do update set
    display_name=excluded.display_name,
    avatar_url=coalesce(excluded.avatar_url,public.meta_avatars.avatar_url),
    is_active=true,
    updated_at=now();

  return jsonb_build_object(
    'saved',true,
    'profile',jsonb_build_object(
      'id',v_profile.id,
      'username',v_profile.username,
      'display_name',v_profile.display_name,
      'avatar_url',v_profile.avatar_url,
      'banner_url',v_profile.banner_url,
      'favorite_section',v_profile.favorite_section,
      'identity_version',v_profile.identity_version
    )
  );
end;
$$;

revoke all on function public.rb_save_profile_identity(text,text,text,text,text,text,text,text,text,text,text,text) from public;
grant execute on function public.rb_save_profile_identity(text,text,text,text,text,text,text,text,text,text,text,text) to authenticated;

drop policy if exists storage_authenticated_upload_all_app_buckets on storage.objects;
create policy storage_authenticated_upload_all_app_buckets
on storage.objects for insert to authenticated
with check (
  bucket_id = any(array[
    'meta-avatars','meta-worlds','general-uploads','gallery-media','music-audio','music-covers',
    'podcast-audio','podcast-covers','radio-covers','live-thumbnails','live-recordings','game-assets',
    'game-clips','game-covers','sports-media','sports-clips','sports-covers','store-products',
    'store-seller-media','store-digital'
  ]::text[])
);

drop policy if exists profile_assets_owner_insert on storage.objects;
create policy profile_assets_owner_insert
on storage.objects for insert to authenticated
with check (
  bucket_id in ('avatars','profile-banners')
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists profile_assets_owner_update on storage.objects;
create policy profile_assets_owner_update
on storage.objects for update to authenticated
using (
  bucket_id in ('avatars','profile-banners')
  and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
  bucket_id in ('avatars','profile-banners')
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists profile_assets_owner_delete on storage.objects;
create policy profile_assets_owner_delete
on storage.objects for delete to authenticated
using (
  bucket_id in ('avatars','profile-banners')
  and (storage.foldername(name))[1] = auth.uid()::text
);
