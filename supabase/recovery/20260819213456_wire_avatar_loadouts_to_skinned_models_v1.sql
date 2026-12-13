insert into public.avatar_models(
  model_key,title,body_type,model_format,model_url,rig_type,
  skeleton_map,lod_config,collision_config,camera_config,physics_config,face_rig_config,material_config,
  is_realistic,is_controllable,is_active,version,metadata
)
values
(
  'rb-skinned-boy-v1','Rich Skinned Boy v1','male','glb',
  'https://raw.githubusercontent.com/mrdoob/three.js/r184/examples/models/gltf/Soldier.glb',
  'skinned-humanoid',
  '{"engine":"three","deformation":"skinned-mesh","animation":"embedded-clips"}'::jsonb,
  '{"target_height_m":1.82,"priority":"character"}'::jsonb,
  '{"shape":"capsule","height":1.82,"radius":0.34}'::jsonb,
  '{"mode":"third_person","fov":48,"height":2.2,"distance":5.4}'::jsonb,
  '{"grounded":true,"gravity":18}'::jsonb,
  '{}'::jsonb,'{}'::jsonb,
  false,true,true,'1.0.0',
  '{"source":"threejs-r184-example","role":"temporary-reference-skinned-model","production_art_ready":false}'::jsonb
),
(
  'rb-skinned-girl-v1','Rich Skinned Girl v1','female','glb',
  'https://raw.githubusercontent.com/mrdoob/three.js/r184/examples/models/gltf/Michelle.glb',
  'skinned-humanoid',
  '{"engine":"three","deformation":"skinned-mesh","animation":"embedded-clips"}'::jsonb,
  '{"target_height_m":1.72,"priority":"character"}'::jsonb,
  '{"shape":"capsule","height":1.72,"radius":0.32}'::jsonb,
  '{"mode":"third_person","fov":48,"height":2.1,"distance":5.2}'::jsonb,
  '{"grounded":true,"gravity":18}'::jsonb,
  '{}'::jsonb,'{}'::jsonb,
  false,true,true,'1.0.0',
  '{"source":"threejs-r184-example","role":"temporary-reference-skinned-model","production_art_ready":false}'::jsonb
)
on conflict(model_key) do update set
  title=excluded.title,
  body_type=excluded.body_type,
  model_format=excluded.model_format,
  model_url=excluded.model_url,
  rig_type=excluded.rig_type,
  skeleton_map=excluded.skeleton_map,
  lod_config=excluded.lod_config,
  collision_config=excluded.collision_config,
  camera_config=excluded.camera_config,
  physics_config=excluded.physics_config,
  is_realistic=excluded.is_realistic,
  is_controllable=excluded.is_controllable,
  is_active=excluded.is_active,
  version=excluded.version,
  metadata=excluded.metadata,
  updated_at=now();

update public.user_avatar_loadouts l
set model_id=m.id,
    metadata=coalesce(l.metadata,'{}'::jsonb)||jsonb_build_object('model_source','skinned-runtime-v1'),
    updated_at=now()
from public.meta_avatars a
join public.avatar_models m on m.model_key = case when a.character_type='female' then 'rb-skinned-girl-v1' else 'rb-skinned-boy-v1' end
where a.user_id=l.user_id;

update public.meta_avatars a
set avatar_model_id=m.id,
    model_url=m.model_url,
    is_realistic_3d=false,
    is_controllable=true,
    rig_state=coalesce(a.rig_state,'{}'::jsonb)||jsonb_build_object('rig_type','skinned-humanoid','runtime','gltf-animation-mixer'),
    updated_at=now()
from public.avatar_models m
where m.model_key = case when a.character_type='female' then 'rb-skinned-girl-v1' else 'rb-skinned-boy-v1' end;

create or replace function public.rb_save_avatar_studio(
  p_display_name text,
  p_preset_key text,
  p_aura text,
  p_outfit jsonb default '{}'::jsonb,
  p_accessories jsonb default '{}'::jsonb,
  p_smoke jsonb default '{}'::jsonb,
  p_emotes jsonb default '{}'::jsonb,
  p_character_type text default 'custom'::text
)
returns jsonb
language plpgsql
security definer
set search_path to 'public','extensions','auth','storage','pg_temp'
as $function$
declare
  v_user uuid := auth.uid();
  v_controller uuid;
  v_model uuid;
  v_model_url text;
  v_loadout uuid;
  v_avatar uuid;
  v_name text := nullif(left(trim(p_display_name),80),'');
  v_preset text := coalesce(nullif(trim(p_preset_key),''),'boss');
  v_aura text := coalesce(nullif(trim(p_aura),''),'Emerald Gold');
  v_character_type text := coalesce(nullif(trim(p_character_type),''),'custom');
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if not exists(select 1 from public.avatar_character_presets where preset_key=v_preset and is_active) then raise exception 'Avatar preset is unavailable'; end if;
  if v_aura not in ('Emerald Gold','Diamond Mist','Neon Phantom') then raise exception 'Avatar aura is unavailable'; end if;

  select id into v_controller
  from public.avatar_controller_profiles
  where controller_key='rich-free-roam' and is_active
  limit 1;
  if v_controller is null then raise exception 'Avatar controller unavailable'; end if;

  select id,model_url into v_model,v_model_url
  from public.avatar_models
  where model_key = case when v_character_type='female' then 'rb-skinned-girl-v1' else 'rb-skinned-boy-v1' end
    and is_active
  limit 1;
  if v_model is null then raise exception 'Avatar model unavailable'; end if;

  insert into public.user_avatar_loadouts(
    user_id,model_id,controller_profile_id,display_name,outfit_config,accessory_config,aura_config,
    smoke_config,emote_config,animation_overrides,is_active,metadata
  ) values(
    v_user,v_model,v_controller,v_name,coalesce(p_outfit,'{}'::jsonb),coalesce(p_accessories,'{}'::jsonb),jsonb_build_object('name',v_aura),
    coalesce(p_smoke,'{}'::jsonb),coalesce(p_emotes,'{}'::jsonb),jsonb_build_object('preset',v_preset),true,
    jsonb_build_object('source','avatar-studio','saved_at',now(),'version',4,'runtime','skinned-humanoid-v1')
  )
  on conflict(user_id) do update set
    model_id=excluded.model_id,
    controller_profile_id=excluded.controller_profile_id,
    display_name=coalesce(excluded.display_name,public.user_avatar_loadouts.display_name),
    outfit_config=excluded.outfit_config,
    accessory_config=excluded.accessory_config,
    aura_config=excluded.aura_config,
    smoke_config=excluded.smoke_config,
    emote_config=excluded.emote_config,
    animation_overrides=excluded.animation_overrides,
    is_active=true,
    metadata=coalesce(public.user_avatar_loadouts.metadata,'{}'::jsonb)||excluded.metadata,
    updated_at=now()
  returning id into v_loadout;

  insert into public.meta_avatars(
    user_id,display_name,model_url,aura,rank,level,xp,is_active,metadata,
    avatar_model_id,controller_profile_id,active_loadout_id,rig_state,animation_state,movement_settings,
    character_type,is_realistic_3d,is_controllable
  ) values(
    v_user,v_name,v_model_url,v_aura,'Traveler',1,0,true,
    jsonb_build_object('preset_key',v_preset,'outfit',coalesce(p_outfit,'{}'::jsonb),'accessories',coalesce(p_accessories,'{}'::jsonb),'smoke',coalesce(p_smoke,'{}'::jsonb),'emotes',coalesce(p_emotes,'{}'::jsonb),'version',4),
    v_model,v_controller,v_loadout,
    jsonb_build_object('rig_type','skinned-humanoid','runtime','gltf-animation-mixer'),
    jsonb_build_object('state','idle','engine','animation-mixer'),
    jsonb_build_object('controller','rich-free-roam','move_speed',4.8,'sprint_speed',8.2,'jump_force',6.8,'gravity',18),
    v_character_type,false,true
  )
  on conflict(user_id) do update set
    display_name=coalesce(excluded.display_name,public.meta_avatars.display_name),
    model_url=excluded.model_url,
    aura=excluded.aura,
    is_active=true,
    metadata=coalesce(public.meta_avatars.metadata,'{}'::jsonb)||excluded.metadata,
    avatar_model_id=excluded.avatar_model_id,
    controller_profile_id=excluded.controller_profile_id,
    active_loadout_id=excluded.active_loadout_id,
    rig_state=coalesce(public.meta_avatars.rig_state,'{}'::jsonb)||excluded.rig_state,
    animation_state=coalesce(public.meta_avatars.animation_state,'{}'::jsonb)||excluded.animation_state,
    movement_settings=coalesce(public.meta_avatars.movement_settings,'{}'::jsonb)||excluded.movement_settings,
    character_type=excluded.character_type,
    is_realistic_3d=false,
    is_controllable=true,
    updated_at=now()
  returning id into v_avatar;

  update public.profiles
  set preferred_avatar_loadout_id=v_loadout,has_avatar=true,updated_at=now()
  where id=v_user;

  return jsonb_build_object(
    'avatar_id',v_avatar,
    'loadout_id',v_loadout,
    'model_id',v_model,
    'controller_profile_id',v_controller,
    'preset_key',v_preset,
    'saved',true,
    'version',4
  );
end;
$function$;