alter table public.rb_personality_settings enable row level security;
drop policy if exists rb_personality_settings_public_read_active on public.rb_personality_settings;
create policy rb_personality_settings_public_read_active on public.rb_personality_settings for select using (is_active = true);