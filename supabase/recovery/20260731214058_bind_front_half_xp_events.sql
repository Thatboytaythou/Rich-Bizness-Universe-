insert into public.xp_rule_bindings (
  source_table, source_action, event_key, section, user_column,
  award_strategy, conditions, multiplier, is_active, metadata,
  created_at, updated_at
) values
  ('user_avatar_loadouts','insert','avatar_saved','avatar','user_id','queue','{}'::jsonb,1,true,'{"owner":"front-half"}'::jsonb,now(),now()),
  ('dm_messages','insert','message_send','messages','sender_id','queue','{"message_type":{"neq":"system"}}'::jsonb,1,true,'{"owner":"front-half"}'::jsonb,now(),now()),
  ('creator_page_settings','insert','creator_page_updated','creator','user_id','queue','{}'::jsonb,1,true,'{"owner":"front-half"}'::jsonb,now(),now()),
  ('creator_page_settings','update','creator_page_updated','creator','user_id','queue','{}'::jsonb,1,true,'{"owner":"front-half"}'::jsonb,now(),now()),
  ('followers','insert','profile_followed','profile','follower_id','queue','{}'::jsonb,1,true,'{"owner":"front-half"}'::jsonb,now(),now()),
  ('profile_view_events','insert','profile_viewed','profile','viewer_id','queue','{"viewer_id":{"not_null":true}}'::jsonb,1,true,'{"owner":"front-half"}'::jsonb,now(),now())
on conflict (source_table, source_action, event_key) do update set
  section=excluded.section,
  user_column=excluded.user_column,
  award_strategy=excluded.award_strategy,
  conditions=excluded.conditions,
  multiplier=excluded.multiplier,
  is_active=true,
  metadata=coalesce(public.xp_rule_bindings.metadata,'{}'::jsonb)||excluded.metadata,
  updated_at=now();

do $$
begin
  if not exists (select 1 from pg_trigger where tgname='rb_xp_queue_creator_page_settings_insert' and not tgisinternal) then
    create trigger rb_xp_queue_creator_page_settings_insert
      after insert on public.creator_page_settings
      for each row execute function public.rb_queue_bound_xp_event();
  end if;
  if not exists (select 1 from pg_trigger where tgname='rb_xp_queue_creator_page_settings_update' and not tgisinternal) then
    create trigger rb_xp_queue_creator_page_settings_update
      after update on public.creator_page_settings
      for each row execute function public.rb_queue_bound_xp_event();
  end if;
  if not exists (select 1 from pg_trigger where tgname='rb_xp_queue_followers' and not tgisinternal) then
    create trigger rb_xp_queue_followers
      after insert on public.followers
      for each row execute function public.rb_queue_bound_xp_event();
  end if;
  if not exists (select 1 from pg_trigger where tgname='rb_xp_queue_profile_view_events' and not tgisinternal) then
    create trigger rb_xp_queue_profile_view_events
      after insert on public.profile_view_events
      for each row execute function public.rb_queue_bound_xp_event();
  end if;
end $$;