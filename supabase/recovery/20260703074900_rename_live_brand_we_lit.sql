insert into public.rb_personality_settings(setting_key, setting_value, is_active)
values ('live_brand', '{"title":"WE LIT🔥","room":"Bizness Party","status":"Get Right"}'::jsonb, true)
on conflict (setting_key) do update set setting_value = excluded.setting_value, is_active = true, updated_at = now();
update public.rb_personality_settings
set setting_value = jsonb_set(setting_value, '{live}', '"WE LIT🔥"'::jsonb, true), updated_at = now()
where setting_key = 'home_labels';