insert into public.rb_personality_settings(setting_key, setting_value, is_active)
values ('portal_phone_controls', '{"enabled":true,"default_route":"meta","controls":["up","down","left","right","enter"],"phone":"collapsible","nonblocking":true}'::jsonb, true)
on conflict (setting_key) do update set setting_value = excluded.setting_value, is_active = true, updated_at = now();