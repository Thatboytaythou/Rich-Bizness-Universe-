update public.user_settings
set motion_level = case motion_level when 'high' then 'full' when 'medium' then 'balanced' when 'low' then 'reduced' else motion_level end,
    accent_color = case accent_color when 'rich-green' then '#9dff63' when 'rich-gold' then '#ffe58a' else accent_color end,
    updated_at = now();

alter table public.user_settings drop constraint if exists user_settings_motion_level_check;
alter table public.user_settings add constraint user_settings_motion_level_check check (motion_level in ('full','balanced','reduced'));
alter table public.user_settings drop constraint if exists user_settings_profile_visibility_check;
alter table public.user_settings add constraint user_settings_profile_visibility_check check (profile_visibility in ('public','followers','private'));
alter table public.user_settings drop constraint if exists user_settings_dm_privacy_check;
alter table public.user_settings add constraint user_settings_dm_privacy_check check (dm_privacy in ('everyone','followers','none'));
alter table public.user_settings drop constraint if exists user_settings_notification_level_check;
alter table public.user_settings add constraint user_settings_notification_level_check check (notification_level in ('all','important','silent'));
alter table public.user_settings drop constraint if exists user_settings_language_check;
alter table public.user_settings add constraint user_settings_language_check check (language in ('en','rich'));
alter table public.user_settings drop constraint if exists user_settings_accent_color_check;
alter table public.user_settings add constraint user_settings_accent_color_check check (accent_color ~ '^#[0-9A-Fa-f]{6}$');

alter table public.user_settings alter column motion_level set default 'full';
alter table public.user_settings alter column accent_color set default '#9dff63';

drop trigger if exists user_settings_set_updated_at on public.user_settings;
create trigger user_settings_set_updated_at before update on public.user_settings for each row execute function public.handle_updated_at();