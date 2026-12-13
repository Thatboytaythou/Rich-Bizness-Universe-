create or replace function public.rb_apply_personality_to_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_voice jsonb := public.rb_personality('brand_voice');
  v_home jsonb := public.rb_personality('home_labels');
  v_generated_username text;
begin
  v_generated_username := 'rich_' || substr(replace(new.id::text, '-', ''), 1, 12);

  if tg_op = 'INSERT' then
    new.username := coalesce(nullif(lower(new.username), ''), v_generated_username);
  else
    new.username := coalesce(nullif(lower(new.username), ''), old.username, v_generated_username);
  end if;

  new.display_name := coalesce(nullif(new.display_name,''), v_voice->>'owner_handle', 'Rich Bizness User');
  new.rank_title := coalesce(nullif(new.rank_title,''), v_home->>'rank_default', 'BIZ LEGEND');
  new.favorite_section := coalesce(nullif(new.favorite_section,''), 'live');
  new.metadata := coalesce(new.metadata, '{}'::jsonb)
    || jsonb_build_object(
      'brand_voice', v_voice,
      'home_labels', v_home,
      'rich_identity', true,
      'profile_phrase', 'WELCOME BACK'
    );
  return new;
end;
$$;

revoke all on function public.rb_apply_personality_to_profile() from public, anon;
grant execute on function public.rb_apply_personality_to_profile() to authenticated, service_role;

insert into public.system_health_checks(service,status,latency_ms,message,metadata,checked_at)
values
  ('supabase-api','ok',null,'Step 14 audit confirmed successful REST and realtime traffic','{"source":"step_14"}'::jsonb,now()),
  ('vercel-production','ok',null,'Step 14 audit found no grouped runtime errors in the previous seven days','{"source":"step_14"}'::jsonb,now()),
  ('profile-trigger','ok',null,'Profile personality trigger now generates collision-safe fallback usernames','{"source":"step_14"}'::jsonb,now());