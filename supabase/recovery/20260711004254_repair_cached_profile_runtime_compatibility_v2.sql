alter table public.profiles
  add column if not exists trust_score integer default 100;

update public.profiles
set trust_score = 100
where trust_score is null;

alter table public.profiles
  alter column trust_score set default 100;

comment on column public.profiles.trust_score is 'Compatibility mirror for cached clients; authoritative trust remains public.user_levels.trust_score.';

grant select (trust_score) on public.profiles to anon, authenticated;