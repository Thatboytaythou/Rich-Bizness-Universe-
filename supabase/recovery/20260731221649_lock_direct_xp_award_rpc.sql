revoke all on function public.rb_award_xp(text,text,text,uuid,integer) from public, anon, authenticated;
grant execute on function public.rb_award_xp(text,text,text,uuid,integer) to service_role, postgres;
comment on function public.rb_award_xp(text,text,text,uuid,integer) is 'Server-side XP award helper. Client XP is awarded through validated source-table bindings and xp_event_queue triggers.';