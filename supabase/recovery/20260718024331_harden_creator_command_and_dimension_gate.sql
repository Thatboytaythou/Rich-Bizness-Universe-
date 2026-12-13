create or replace function public.rb_creator_save_page(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path='public','auth','pg_temp'
as $$
declare
  v_user uuid:=auth.uid();
  v_settings public.creator_page_settings%rowtype;
  v_track uuid:=nullif(p_payload->>'featured_track_id','')::uuid;
  v_product uuid:=nullif(p_payload->>'featured_product_id','')::uuid;
  v_live uuid:=nullif(p_payload->>'featured_live_id','')::uuid;
  v_world uuid:=nullif(p_payload->>'featured_world_id','')::uuid;
  v_game uuid:=nullif(p_payload->>'featured_game_id','')::uuid;
  v_theme text:=coalesce(nullif(p_payload->>'page_theme',''),'smoke-cloud');
  v_intro text:=coalesce(nullif(p_payload->>'intro_style',''),'cinematic');
  v_money text:=coalesce(nullif(p_payload->>'monetization_style',''),'premium');
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if v_theme not in ('smoke-cloud','cinematic','neon') then raise exception 'Invalid page theme'; end if;
  if v_intro not in ('cinematic','clean','portal') then raise exception 'Invalid intro style'; end if;
  if v_money not in ('premium','balanced','community') then raise exception 'Invalid monetization style'; end if;
  if length(coalesce(p_payload->>'creator_title',''))>100 then raise exception 'Creator title too long'; end if;
  if length(coalesce(p_payload->>'creator_tagline',''))>180 then raise exception 'Creator tagline too long'; end if;
  if v_track is not null and not exists(select 1 from public.music_tracks where id=v_track and user_id=v_user) then raise exception 'Featured track is not owned by creator'; end if;
  if v_product is not null and not exists(select 1 from public.products where id=v_product and seller_id=v_user) then raise exception 'Featured product is not owned by creator'; end if;
  if v_live is not null and not exists(select 1 from public.live_streams where id=v_live and creator_id=v_user) then raise exception 'Featured live is not owned by creator'; end if;
  if v_world is not null and not exists(select 1 from public.meta_worlds where id=v_world and owner_id=v_user) then raise exception 'Featured world is not owned by creator'; end if;
  if v_game is not null and not exists(select 1 from public.games where id=v_game and is_active=true) then raise exception 'Featured game is unavailable'; end if;

  insert into public.creator_page_settings(user_id,creator_title,creator_tagline,hero_background_url,hero_video_url,intro_style,page_theme,monetization_style,show_music,show_live,show_store,show_gallery,show_games,show_meta,featured_track_id,featured_product_id,featured_live_id,featured_game_id,featured_world_id,metadata,updated_at)
  values(v_user,nullif(trim(p_payload->>'creator_title'),''),nullif(trim(p_payload->>'creator_tagline'),''),nullif(trim(p_payload->>'hero_background_url'),''),nullif(trim(p_payload->>'hero_video_url'),''),v_intro,v_theme,v_money,coalesce((p_payload->>'show_music')::boolean,true),coalesce((p_payload->>'show_live')::boolean,true),coalesce((p_payload->>'show_store')::boolean,true),coalesce((p_payload->>'show_gallery')::boolean,true),coalesce((p_payload->>'show_games')::boolean,true),coalesce((p_payload->>'show_meta')::boolean,true),v_track,v_product,v_live,v_game,v_world,coalesce(p_payload->'metadata','{}'::jsonb),now())
  on conflict(user_id) do update set creator_title=excluded.creator_title,creator_tagline=excluded.creator_tagline,hero_background_url=excluded.hero_background_url,hero_video_url=excluded.hero_video_url,intro_style=excluded.intro_style,page_theme=excluded.page_theme,monetization_style=excluded.monetization_style,show_music=excluded.show_music,show_live=excluded.show_live,show_store=excluded.show_store,show_gallery=excluded.show_gallery,show_games=excluded.show_games,show_meta=excluded.show_meta,featured_track_id=excluded.featured_track_id,featured_product_id=excluded.featured_product_id,featured_live_id=excluded.featured_live_id,featured_game_id=excluded.featured_game_id,featured_world_id=excluded.featured_world_id,metadata=excluded.metadata,updated_at=now()
  returning * into v_settings;

  update public.profiles set is_creator=true,updated_at=now() where id=v_user;
  perform public.rb_award_xp('creator_publish','creator','creator_page_settings',v_settings.id,null);
  return jsonb_build_object('ok',true,'settings',to_jsonb(v_settings));
end $$;

create or replace function public.rb_creator_request_dimension(p_dimension_key text)
returns jsonb
language plpgsql
security definer
set search_path='public','auth','pg_temp'
as $$
declare
  v_user uuid:=auth.uid();
  v_key text:=lower(trim(coalesce(p_dimension_key,'')));
  v_rule public.route_access_rules%rowtype;
  v_access public.creator_dimension_access%rowtype;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if v_key not in ('on_the_go','dash_businesses','private_world','movies') then raise exception 'Invalid creator dimension'; end if;
  select * into v_rule from public.route_access_rules where route_key='dimension_'||v_key and is_active=true limit 1;
  if not found then raise exception 'Dimension is unavailable'; end if;
  insert into public.creator_dimension_access(user_id,dimension_key,status,fee_cents,currency,metadata,updated_at)
  values(v_user,v_key,'pending',greatest(coalesce(v_rule.entry_cost_cents,0),0),'usd',jsonb_build_object('route_key',v_rule.route_key,'requested_at',now()),now())
  on conflict(user_id,dimension_key) do update set status=case when public.creator_dimension_access.status='active' then 'active' else 'pending' end,fee_cents=excluded.fee_cents,currency=excluded.currency,metadata=coalesce(public.creator_dimension_access.metadata,'{}'::jsonb)||excluded.metadata,updated_at=now()
  returning * into v_access;
  return jsonb_build_object('ok',true,'access',to_jsonb(v_access));
end $$;

revoke all on function public.rb_creator_save_page(jsonb) from public;
revoke all on function public.rb_creator_request_dimension(text) from public;
grant execute on function public.rb_creator_save_page(jsonb) to authenticated;
grant execute on function public.rb_creator_request_dimension(text) to authenticated;

create index if not exists creator_content_user_created_idx on public.feed_posts(user_id,created_at desc);
create index if not exists creator_alert_creator_active_idx on public.creator_alert_subscriptions(creator_id,is_active);
create index if not exists creator_dimension_user_status_idx on public.creator_dimension_access(user_id,status,updated_at desc);