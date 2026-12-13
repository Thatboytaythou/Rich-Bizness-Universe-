create table if not exists public.rb_personality_settings (
  id uuid primary key default uuid_generate_v4(),
  setting_key text not null unique,
  setting_value jsonb not null default '{}'::jsonb,
  is_active boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

insert into public.rb_personality_settings(setting_key, setting_value, is_active)
values
('brand_voice', '{"brand":"Rich Bizness","app":"Rich Bizness Universe","owner_handle":"ThatboyTayThou","tone":"bossed-up cinematic smoke-cloud green-gold","greeting":"They’re here Rich","cta":"Check them out Rich →","motto":"Your world. Your rules. Your empire."}'::jsonb, true),
('home_labels', '{"welcome":"WELCOME BACK","rich_level":"RICH LEVEL","rank_default":"BIZ LEGEND","online_label":"ONLINE","portal":"PORTAL HUB","live":"WE 🔥 📺","live_room":"Bizness Party","profile":"XP WALLET"}'::jsonb, true),
('live_labels', '{"screen":"WE 🔥 📺","room":"Bizness Party","status":"Get Right","cohost":"Rich Playa Co-Host Room","party_over":"Party’s Over","chat_enabled":"Chat enabled","replay_enabled":"Replay enabled"}'::jsonb, true),
('dm_labels', '{"brand":"Rich-DM’s","reaction":"💨","typing":"rolling smoke...","call_theme":"Rich Call","bubble":"smoke-cloud","effect":"smoke-trail"}'::jsonb, true),
('store_tokens', '{"money_road":"RB Money Road Access","vip_pass":"Smoke City VIP Pass","chess_pack":"Rich Bizness Chess Pack","hero_skin":"Metaverse Hero Skin"}'::jsonb, true),
('visual_identity', '{"theme":"smoke-cloud","color_theme":"green-gold","quality":"4k-hd","depth":"3d","cinema_mode":true,"tv_mode":true,"motion_level":"cinema"}'::jsonb, true)
on conflict (setting_key) do update set setting_value = excluded.setting_value, is_active = true, updated_at = now();

create or replace function public.rb_personality(p_key text default null)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case
    when p_key is null then coalesce(jsonb_object_agg(setting_key, setting_value), '{}'::jsonb)
    else coalesce((select setting_value from public.rb_personality_settings where setting_key = p_key and coalesce(is_active,true) = true limit 1), '{}'::jsonb)
  end
  from public.rb_personality_settings
  where coalesce(is_active,true) = true;
$$;

grant execute on function public.rb_personality(text) to anon, authenticated;

drop function if exists public.rb_rank_for_level(integer);
create or replace function public.rb_rank_for_level(p_level integer)
returns text
language sql
stable
as $$
  select case
    when coalesce(p_level,1) >= 50 then 'Rich Bizness Legend'
    when coalesce(p_level,1) >= 35 then 'Biz Legend'
    when coalesce(p_level,1) >= 25 then 'Empire Boss'
    when coalesce(p_level,1) >= 15 then 'Universe Elite'
    when coalesce(p_level,1) >= 8 then 'Smoke Cloud Star'
    when coalesce(p_level,1) >= 4 then 'Rich Playa'
    else 'Rookie Rich'
  end;
$$;

create or replace function public.rb_apply_personality_to_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_voice jsonb := public.rb_personality('brand_voice');
  v_home jsonb := public.rb_personality('home_labels');
begin
  new.display_name := coalesce(nullif(new.display_name,''), v_voice->>'owner_handle', 'ThatboyTayThou');
  new.username := coalesce(nullif(new.username,''), 'thatboytaythou');
  new.rank_title := coalesce(nullif(new.rank_title,''), v_home->>'rank_default', 'BIZ LEGEND');
  new.favorite_section := coalesce(nullif(new.favorite_section,''), 'live');
  new.metadata := coalesce(new.metadata, '{}'::jsonb)
    || jsonb_build_object(
      'brand_voice', v_voice,
      'home_labels', v_home,
      'rich_identity', true,
      'profile_phrase', 'WELCOME BACK',
      'creator_personality', 'ThatboyTayThou Rich Bizness smoke-cloud green-gold'
    );
  return new;
end;
$$;

drop trigger if exists trg_rb_apply_personality_to_profile on public.profiles;
create trigger trg_rb_apply_personality_to_profile
before insert or update of username, display_name, rank_title, favorite_section, metadata
on public.profiles
for each row
execute function public.rb_apply_personality_to_profile();

create or replace function public.rb_apply_personality_to_live_stream()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_live jsonb := public.rb_personality('live_labels');
begin
  new.title := coalesce(nullif(new.title,''), v_live->>'screen', 'WE 🔥 📺');
  new.display_slug := coalesce(nullif(new.display_slug,''), v_live->>'screen', 'WE 🔥 📺');
  new.display_room_name := coalesce(nullif(new.display_room_name,''), v_live->>'room', 'Bizness Party');
  new.status_label := coalesce(nullif(new.status_label,''), v_live->>'status', 'Get Right');
  new.metadata := coalesce(new.metadata, '{}'::jsonb) || jsonb_build_object('live_labels', v_live, 'personality_applied', true);
  return new;
end;
$$;

drop trigger if exists trg_rb_apply_personality_to_live_stream on public.live_streams;
create trigger trg_rb_apply_personality_to_live_stream
before insert or update of title, display_slug, display_room_name, status_label, metadata
on public.live_streams
for each row
execute function public.rb_apply_personality_to_live_stream();

create or replace function public.rb_apply_personality_to_dm_thread()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dm jsonb := public.rb_personality('dm_labels');
begin
  new.dm_brand := coalesce(nullif(new.dm_brand,''), v_dm->>'brand', 'Rich-DM’s');
  new.bubble_theme := coalesce(nullif(new.bubble_theme,''), v_dm->>'bubble', 'smoke-cloud');
  new.default_reaction := coalesce(nullif(new.default_reaction,''), v_dm->>'reaction', '💨');
  new.typing_label := coalesce(nullif(new.typing_label,''), v_dm->>'typing', 'rolling smoke...');
  new.call_theme := coalesce(nullif(new.call_theme,''), v_dm->>'call_theme', 'Rich Call');
  new.metadata := coalesce(new.metadata, '{}'::jsonb) || jsonb_build_object('dm_labels', v_dm, 'personality_applied', true);
  return new;
end;
$$;

drop trigger if exists trg_rb_apply_personality_to_dm_thread on public.dm_threads;
create trigger trg_rb_apply_personality_to_dm_thread
before insert or update of dm_brand, bubble_theme, default_reaction, typing_label, call_theme, metadata
on public.dm_threads
for each row
execute function public.rb_apply_personality_to_dm_thread();

update public.profiles
set metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('rich_identity_backfill', true),
    rank_title = case when rank_title in ('Member','Rookie Builder','Rookie Rich') then 'BIZ LEGEND' else rank_title end,
    updated_at = now();