alter table public.profiles drop constraint if exists profiles_last_route_safe_check;
alter table public.profiles add constraint profiles_last_route_safe_check check (last_route ~ '^/(?!/)[A-Za-z0-9_./?=&%-]*$') not valid;
alter table public.profiles validate constraint profiles_last_route_safe_check;

comment on constraint profiles_last_route_safe_check on public.profiles is 'Allows only safe internal Rich Bizness route continuity values.';

insert into public.system_health_checks(service,status,latency_ms,message,metadata,checked_at)
values ('mobile-shell','ok',null,'Global mobile safe-area and route continuity regression guard installed','{"source":"step_20","viewport":"iphone","tap_target_px":44}'::jsonb,now());