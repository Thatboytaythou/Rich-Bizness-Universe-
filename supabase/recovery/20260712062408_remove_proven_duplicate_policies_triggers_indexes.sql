begin;

-- Remove exact duplicate storage policies; keep one canonical owner policy per action.
drop policy if exists storage_owner_update_own_files on storage.objects;
drop policy if exists storage_owner_delete_own_files on storage.objects;

-- Remove duplicate updated_at trigger; keep user_settings_updated_at.
drop trigger if exists user_settings_set_updated_at on public.user_settings;

-- Remove redundant non-unique indexes already covered by UNIQUE constraint indexes.
drop index if exists public.admin_roles_user_id_idx;
drop index if exists public.background_presets_preset_key_idx;
drop index if exists public.badges_badge_key_idx;
drop index if exists public.creator_available_balances_artist_user_id_idx;
drop index if exists public.creator_page_settings_user_id_idx;
drop index if exists public.game_rooms_room_code_idx;
drop index if exists public.gamer_profiles_user_id_idx;
drop index if exists public.games_slug_idx;
drop index if exists public.layout_presets_preset_key_idx;
drop index if exists public.live_streams_slug_idx;
drop index if exists public.meta_avatars_user_id_idx;
drop index if exists public.meta_worlds_slug_idx;
drop index if exists public.profile_theme_settings_user_id_idx;
drop index if exists public.profiles_username_idx;
drop index if exists public.sports_profiles_user_id_idx;
drop index if exists public.storage_bucket_routes_route_key_idx;
drop index if exists public.store_seller_profiles_user_id_idx;
drop index if exists public.stripe_sync_events_stripe_event_id_idx;
drop index if exists public.user_levels_user_id_idx;
drop index if exists public.user_settings_user_id_idx;

commit;