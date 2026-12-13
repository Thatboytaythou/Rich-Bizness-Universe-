create or replace function public.rb_profile_record_view(
  p_profile_id uuid,
  p_session_id text default null,
  p_source text default 'profile'
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_viewer uuid := auth.uid();
  v_session text := left(nullif(trim(p_session_id),''),120);
begin
  if p_profile_id is null
     or not exists(select 1 from public.profiles where id=p_profile_id)
     or v_viewer = p_profile_id then
    return;
  end if;

  if v_session is not null and exists(
    select 1
    from public.profile_view_events
    where profile_id = p_profile_id
      and session_id = v_session
      and created_at >= now() - interval '24 hours'
  ) then
    return;
  end if;

  insert into public.profile_view_events(profile_id,viewer_id,session_id,source)
  values(
    p_profile_id,
    v_viewer,
    v_session,
    left(coalesce(nullif(trim(p_source),''),'profile'),40)
  );
end;
$function$;

create index if not exists profile_view_events_profile_session_created_idx
on public.profile_view_events(profile_id,session_id,created_at desc)
where session_id is not null;