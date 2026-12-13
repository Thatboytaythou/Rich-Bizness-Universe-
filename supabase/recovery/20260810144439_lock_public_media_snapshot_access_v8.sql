revoke all on function public.rb_live_snapshot(uuid) from public;
grant execute on function public.rb_live_snapshot(uuid) to anon, authenticated, service_role;

revoke all on function public.rb_watch_feed(integer) from public;
grant execute on function public.rb_watch_feed(integer) to anon, authenticated, service_role;
