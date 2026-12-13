create table if not exists public.public_profile_cards (
  id uuid primary key references public.profiles(id) on delete cascade,
  username text,
  display_name text,
  bio text,
  avatar_url text,
  banner_url text,
  rich_level integer,
  rank_title text,
  online_status text,
  last_seen_at timestamptz,
  website_url text,
  instagram_url text,
  youtube_url text,
  tiktok_url text,
  facebook_url text,
  snapchat_url text,
  is_creator boolean,
  is_artist boolean,
  is_seller boolean,
  is_verified boolean,
  created_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.public_profile_cards enable row level security;

drop policy if exists public_profile_cards_read on public.public_profile_cards;
create policy public_profile_cards_read on public.public_profile_cards
for select to public using (true);

create or replace function public.rb_sync_public_profile_card()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
begin
  if new.account_status='active' then
    insert into public.public_profile_cards(
      id,username,display_name,bio,avatar_url,banner_url,rich_level,rank_title,
      online_status,last_seen_at,website_url,instagram_url,youtube_url,tiktok_url,
      facebook_url,snapchat_url,is_creator,is_artist,is_seller,is_verified,created_at,updated_at
    ) values (
      new.id,new.username,new.display_name,new.bio,new.avatar_url,new.banner_url,new.rich_level,new.rank_title,
      new.online_status,new.last_seen_at,new.website_url,new.instagram_url,new.youtube_url,new.tiktok_url,
      new.facebook_url,new.snapchat_url,new.is_creator,new.is_artist,new.is_seller,new.is_verified,new.created_at,now()
    )
    on conflict(id) do update set
      username=excluded.username,display_name=excluded.display_name,bio=excluded.bio,
      avatar_url=excluded.avatar_url,banner_url=excluded.banner_url,rich_level=excluded.rich_level,
      rank_title=excluded.rank_title,online_status=excluded.online_status,last_seen_at=excluded.last_seen_at,
      website_url=excluded.website_url,instagram_url=excluded.instagram_url,youtube_url=excluded.youtube_url,
      tiktok_url=excluded.tiktok_url,facebook_url=excluded.facebook_url,snapchat_url=excluded.snapchat_url,
      is_creator=excluded.is_creator,is_artist=excluded.is_artist,is_seller=excluded.is_seller,
      is_verified=excluded.is_verified,updated_at=now();
  else
    delete from public.public_profile_cards where id=new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_sync_public_profile_card on public.profiles;
create trigger trg_sync_public_profile_card
after insert or update on public.profiles
for each row execute function public.rb_sync_public_profile_card();

insert into public.public_profile_cards(
  id,username,display_name,bio,avatar_url,banner_url,rich_level,rank_title,
  online_status,last_seen_at,website_url,instagram_url,youtube_url,tiktok_url,
  facebook_url,snapchat_url,is_creator,is_artist,is_seller,is_verified,created_at,updated_at
)
select id,username,display_name,bio,avatar_url,banner_url,rich_level,rank_title,
  online_status,last_seen_at,website_url,instagram_url,youtube_url,tiktok_url,
  facebook_url,snapchat_url,is_creator,is_artist,is_seller,is_verified,created_at,now()
from public.profiles where account_status='active'
on conflict(id) do update set
  username=excluded.username,display_name=excluded.display_name,bio=excluded.bio,
  avatar_url=excluded.avatar_url,banner_url=excluded.banner_url,rich_level=excluded.rich_level,
  rank_title=excluded.rank_title,online_status=excluded.online_status,last_seen_at=excluded.last_seen_at,
  website_url=excluded.website_url,instagram_url=excluded.instagram_url,youtube_url=excluded.youtube_url,
  tiktok_url=excluded.tiktok_url,facebook_url=excluded.facebook_url,snapchat_url=excluded.snapchat_url,
  is_creator=excluded.is_creator,is_artist=excluded.is_artist,is_seller=excluded.is_seller,
  is_verified=excluded.is_verified,updated_at=now();

revoke all on function public.rb_sync_public_profile_card() from public,anon,authenticated;
drop view if exists public.public_profiles;