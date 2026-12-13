create or replace function public.rb_queue_profile_update_xp()
returns trigger
language plpgsql
security definer
set search_path to public, extensions, auth, storage, pg_temp
as $$
begin
  insert into public.xp_event_queue(
    user_id,event_key,section,source_table,source_id,status,idempotency_key,payload
  ) values (
    new.id,
    'profile_updated',
    'profile',
    'profiles',
    new.id,
    'pending',
    'profile_updated:' || new.id::text || ':' || floor(extract(epoch from clock_timestamp()) / 60)::bigint::text,
    jsonb_build_object('source_action','UPDATE','contract','profile_update_v1')
  ) on conflict (idempotency_key) do nothing;
  return new;
end;
$$;

create or replace function public.rb_queue_settings_update_xp()
returns trigger
language plpgsql
security definer
set search_path to public, extensions, auth, storage, pg_temp
as $$
begin
  insert into public.xp_event_queue(
    user_id,event_key,section,source_table,source_id,status,idempotency_key,payload
  ) values (
    new.user_id,
    'settings_updated',
    'settings',
    'user_settings',
    new.id,
    'pending',
    'settings_updated:' || new.user_id::text || ':' || floor(extract(epoch from clock_timestamp()) / 60)::bigint::text,
    jsonb_build_object('source_action','UPDATE','contract','settings_update_v1')
  ) on conflict (idempotency_key) do nothing;
  return new;
end;
$$;

drop trigger if exists trg_profiles_xp_update_queue on public.profiles;
create trigger trg_profiles_xp_update_queue
after update on public.profiles
for each row
when (old.* is distinct from new.*)
execute function public.rb_queue_profile_update_xp();

drop trigger if exists trg_user_settings_xp_update_queue on public.user_settings;
create trigger trg_user_settings_xp_update_queue
after update on public.user_settings
for each row
when (old.* is distinct from new.*)
execute function public.rb_queue_settings_update_xp();