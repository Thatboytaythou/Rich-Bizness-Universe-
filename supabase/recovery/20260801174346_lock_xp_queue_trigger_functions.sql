revoke all on function public.rb_queue_profile_update_xp() from public, anon, authenticated;
revoke all on function public.rb_queue_settings_update_xp() from public, anon, authenticated;
grant execute on function public.rb_queue_profile_update_xp() to postgres, service_role, supabase_admin;
grant execute on function public.rb_queue_settings_update_xp() to postgres, service_role, supabase_admin;
comment on function public.rb_queue_profile_update_xp() is 'Trigger-only XP queue owner for profile updates. Not client executable.';
comment on function public.rb_queue_settings_update_xp() is 'Trigger-only XP queue owner for settings updates. Not client executable.';