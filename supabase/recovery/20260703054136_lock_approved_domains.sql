insert into public.rb_personality_settings(setting_key, setting_value, is_active)
values
('approved_domains', '{"canonical_host":"rich-bizness.com","canonical_url":"https://rich-bizness.com","approved_hosts":["rich-bizness.com","www.rich-bizness.com","rich-bizness-mobile-app.vercel.app"],"approved_urls":["https://rich-bizness.com","https://www.rich-bizness.com","https://rich-bizness-mobile-app.vercel.app"]}'::jsonb, true)
on conflict (setting_key) do update set setting_value = excluded.setting_value, is_active = true, updated_at = now();