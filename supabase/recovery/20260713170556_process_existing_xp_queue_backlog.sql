do $$
declare r record;
begin
  for r in
    select id from public.xp_event_queue
    where status in ('pending','queued')
    order by created_at
  loop
    perform public.rb_apply_xp_queue_row(r.id);
  end loop;
end $$;