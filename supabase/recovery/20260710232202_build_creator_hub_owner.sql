alter table public.creator_page_settings
  drop constraint if exists creator_page_settings_intro_style_check,
  add constraint creator_page_settings_intro_style_check check (intro_style is null or intro_style in ('cinematic','minimal','portal','live-stage')),
  drop constraint if exists creator_page_settings_page_theme_check,
  add constraint creator_page_settings_page_theme_check check (page_theme is null or page_theme in ('smoke-cloud','gold-empire','omni-portal','cinematic-night','meta-grid')),
  drop constraint if exists creator_page_settings_monetization_style_check,
  add constraint creator_page_settings_monetization_style_check check (monetization_style is null or monetization_style in ('premium','free','supporter','store-first')),
  drop constraint if exists creator_page_settings_title_length_check,
  add constraint creator_page_settings_title_length_check check (creator_title is null or char_length(creator_title) <= 80),
  drop constraint if exists creator_page_settings_tagline_length_check,
  add constraint creator_page_settings_tagline_length_check check (creator_tagline is null or char_length(creator_tagline) <= 240);

alter table public.creator_available_balances
  drop constraint if exists creator_available_balances_nonnegative_check,
  add constraint creator_available_balances_nonnegative_check check (
    coalesce(earned_cents,0) >= 0 and coalesce(pending_cents,0) >= 0 and
    coalesce(paid_out_cents,0) >= 0 and coalesce(available_cents,0) >= 0
  );

create policy creator_available_balances_owner_read
on public.creator_available_balances for select
to authenticated
using ((select auth.uid()) = artist_user_id);

create index if not exists creator_page_settings_updated_at_idx
on public.creator_page_settings (updated_at desc);

create index if not exists creator_available_balances_updated_at_idx
on public.creator_available_balances (updated_at desc);

create or replace function public.touch_creator_hub_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists touch_creator_page_settings_updated_at on public.creator_page_settings;
create trigger touch_creator_page_settings_updated_at
before update on public.creator_page_settings
for each row execute function public.touch_creator_hub_updated_at();

drop trigger if exists touch_creator_available_balances_updated_at on public.creator_available_balances;
create trigger touch_creator_available_balances_updated_at
before update on public.creator_available_balances
for each row execute function public.touch_creator_hub_updated_at();

do $$ begin
  alter publication supabase_realtime add table public.creator_page_settings;
exception when duplicate_object then null;
end $$;

do $$ begin
  alter publication supabase_realtime add table public.creator_available_balances;
exception when duplicate_object then null;
end $$;