begin;
revoke all on function public.rb_admin_snapshot(integer) from public, anon;
revoke all on function public.rb_admin_action(text, uuid, jsonb) from public, anon;
grant execute on function public.rb_admin_snapshot(integer) to authenticated;
grant execute on function public.rb_admin_action(text, uuid, jsonb) to authenticated;
commit;