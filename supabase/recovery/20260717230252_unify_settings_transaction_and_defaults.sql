create or replace function public.rb_save_universe_settings(
  p_notification_config jsonb,
  p_privacy_config jsonb,
  p_language text,
  p_timezone text,
  p_default_theme text,
  p_profile_visibility text,
  p_dm_privacy text,
  p_motion_level text,
  p_notification_level text,
  p_accent_color text,
  p_cinema_mode boolean,
  p_tv_mode boolean,
  p_background_style text,
  p_banner_overlay text,
  p_profile_layout text,
  p_avatar_frame text,
  p_font_style text,
  p_button_style text,
  p_smoke_fx boolean,
  p_glow_fx boolean,
  p_depth_3d boolean
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_language text := lower(coalesce(nullif(trim(p_language),''),'en'));
  v_timezone text := left(coalesce(nullif(trim(p_timezone),''),'America/New_York'),64);
  v_theme text := lower(coalesce(nullif(trim(p_default_theme),''),'rich-universe'));
  v_visibility text := lower(coalesce(nullif(trim(p_profile_visibility),''),'public'));
  v_dm text := lower(coalesce(nullif(trim(p_dm_privacy),''),'followers'));
  v_motion text := lower(coalesce(nullif(trim(p_motion_level),''),'full'));
  v_notify text := lower(coalesce(nullif(trim(p_notification_level),''),'all'));
  v_accent text := lower(coalesce(nullif(trim(p_accent_color),''),'#31ff63'));
  v_background text := lower(coalesce(nullif(trim(p_background_style),''),'cinematic'));
  v_overlay text := lower(coalesce(nullif(trim(p_banner_overlay),''),'cinematic'));
  v_layout text := lower(coalesce(nullif(trim(p_profile_layout),''),'universe'));
  v_frame text := lower(coalesce(nullif(trim(p_avatar_frame),''),'emerald-gold'));
  v_font text := lower(coalesce(nullif(trim(p_font_style),''),'system'));
  v_button text := lower(coalesce(nullif(trim(p_button_style),''),'glass'));
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if v_language not in ('en','es') then raise exception 'Unsupported language'; end if;
  if v_theme not in ('rich-universe','emerald-night','gold-cinema') then raise exception 'Unsupported theme'; end if;
  if v_visibility not in ('public','followers','private') then raise exception 'Invalid profile visibility'; end if;
  if v_dm not in ('everyone','followers','none') then raise exception 'Invalid message privacy'; end if;
  if v_motion not in ('full','balanced','reduced') then raise exception 'Invalid motion level'; end if;
  if v_notify not in ('all','important','silent') then raise exception 'Invalid notification level'; end if;
  if v_accent !~ '^#[0-9a-f]{6}$' then raise exception 'Invalid accent color'; end if;
  if v_background not in ('cinematic','portal','smoke-cloud') then raise exception 'Invalid background style'; end if;
  if v_overlay not in ('cinematic','dark','clear') then raise exception 'Invalid banner overlay'; end if;
  if v_layout not in ('universe','creator','compact') then raise exception 'Invalid profile layout'; end if;
  if v_frame not in ('emerald-gold','diamond','minimal') then raise exception 'Invalid avatar frame'; end if;
  if v_font not in ('system','cinematic','serif') then raise exception 'Invalid font style'; end if;
  if v_button not in ('glass','solid','neon') then raise exception 'Invalid button style'; end if;

  update public.profiles
  set notification_config = coalesce(notification_config,'{}'::jsonb) || coalesce(p_notification_config,'{}'::jsonb),
      privacy_config = coalesce(privacy_config,'{}'::jsonb) || coalesce(p_privacy_config,'{}'::jsonb),
      online_status = case when coalesce((p_privacy_config->>'show_online')::boolean,true) then 'online' else 'hidden' end,
      updated_at = now()
  where id = v_user;

  insert into public.user_settings(user_id,language,timezone,default_theme,profile_visibility,dm_privacy,motion_level,notification_level,accent_color,cinema_mode,tv_mode,metadata,updated_at)
  values(v_user,v_language,v_timezone,v_theme,v_visibility,v_dm,v_motion,v_notify,v_accent,coalesce(p_cinema_mode,true),coalesce(p_tv_mode,false),jsonb_build_object('source','settings-page','version',3),now())
  on conflict(user_id) do update set
    language=excluded.language, timezone=excluded.timezone, default_theme=excluded.default_theme,
    profile_visibility=excluded.profile_visibility, dm_privacy=excluded.dm_privacy,
    motion_level=excluded.motion_level, notification_level=excluded.notification_level,
    accent_color=excluded.accent_color, cinema_mode=excluded.cinema_mode, tv_mode=excluded.tv_mode,
    metadata=coalesce(public.user_settings.metadata,'{}'::jsonb)||excluded.metadata, updated_at=now();

  insert into public.profile_theme_settings(user_id,background_style,banner_overlay,profile_layout,avatar_frame,font_style,button_style,smoke_fx,glow_fx,depth_3d,metadata,updated_at)
  values(v_user,v_background,v_overlay,v_layout,v_frame,v_font,v_button,coalesce(p_smoke_fx,true),coalesce(p_glow_fx,true),coalesce(p_depth_3d,true),jsonb_build_object('source','settings-page','version',3),now())
  on conflict(user_id) do update set
    background_style=excluded.background_style, banner_overlay=excluded.banner_overlay,
    profile_layout=excluded.profile_layout, avatar_frame=excluded.avatar_frame,
    font_style=excluded.font_style, button_style=excluded.button_style,
    smoke_fx=excluded.smoke_fx, glow_fx=excluded.glow_fx, depth_3d=excluded.depth_3d,
    metadata=coalesce(public.profile_theme_settings.metadata,'{}'::jsonb)||excluded.metadata, updated_at=now();

  return jsonb_build_object('saved',true,'user_id',v_user,'profile_visibility',v_visibility,'dm_privacy',v_dm,'motion_level',v_motion,'notification_level',v_notify,'accent_color',v_accent);
end;
$$;

revoke all on function public.rb_save_universe_settings(jsonb,jsonb,text,text,text,text,text,text,text,text,boolean,boolean,text,text,text,text,text,text,boolean,boolean,boolean) from public;
grant execute on function public.rb_save_universe_settings(jsonb,jsonb,text,text,text,text,text,text,text,text,boolean,boolean,text,text,text,text,text,text,boolean,boolean,boolean) to authenticated;