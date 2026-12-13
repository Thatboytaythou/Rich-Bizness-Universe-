create index if not exists profiles_onboarding_state_idx on public.profiles (onboarding_state, updated_at desc);
create index if not exists profiles_identity_completion_idx on public.profiles (has_profile_identity, has_avatar, updated_at desc);
create index if not exists profiles_last_seen_idx on public.profiles (last_seen_at desc);

comment on column public.profiles.onboarding_state is 'Single source of truth for Rich Bizness onboarding progression.';
comment on column public.profiles.has_profile_identity is 'True after the user completes the required Rich ID identity fields.';
comment on column public.profiles.last_route is 'Last safe internal route used for authenticated session continuity.';