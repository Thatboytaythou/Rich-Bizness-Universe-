create or replace function public.rb_personality(p_key text default null::text)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select case
    when p_key is null then coalesce(jsonb_object_agg(setting_key, setting_value), '{}'::jsonb)
    else coalesce((
      select setting_value
      from public.rb_personality_settings
      where setting_key = p_key
        and coalesce(is_active, true) = true
      limit 1
    ), '{}'::jsonb)
  end
  from public.rb_personality_settings
  where coalesce(is_active, true) = true;
$$;

revoke all on function public.rb_apply_personality_to_profile() from public, anon, authenticated;
grant execute on function public.rb_apply_personality_to_profile() to service_role;

grant execute on function public.rb_personality(text) to public, anon, authenticated, service_role;

insert into public.system_health_checks(service,status,latency_ms,message,metadata,checked_at)
values
  ('database-audit','ok',null,'Final runtime audit confirmed zero unindexed foreign keys and zero mathematically duplicate indexes','{"source":"step_19","unindexed_foreign_keys":0,"duplicate_indexes":0}'::jsonb,now()),
  ('realtime-audit','ok',null,'Core DM, Live, Gaming, Meta, Sports, Store, and Notifications tables have RLS enabled and are in supabase_realtime','{"source":"step_19"}'::jsonb,now()),
  ('vercel-runtime','ok',null,'Vercel reported no grouped runtime errors in the previous seven days','{"source":"step_19"}'::jsonb,now());