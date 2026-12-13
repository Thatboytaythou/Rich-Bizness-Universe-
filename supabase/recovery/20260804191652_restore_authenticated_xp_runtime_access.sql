grant execute on function public.rb_award_xp(text,text,text,uuid,integer) to authenticated;
revoke execute on function public.rb_award_xp(text,text,text,uuid,integer) from anon;
comment on function public.rb_award_xp(text,text,text,uuid,integer) is 'Authenticated XP award runtime. Uses auth.uid(), event catalog, cooldowns, daily limits, and ignores caller-supplied award amounts.';