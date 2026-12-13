insert into public.rb_personality_settings(setting_key, setting_value, is_active)
values ('index_background', '{"path":"/images/19FB5229-30DD-40B0-9404-5136C27FEF6A.png","source":"github-images","section":"index"}'::jsonb, true)
on conflict (setting_key) do update set setting_value = excluded.setting_value, is_active = true, updated_at = now();