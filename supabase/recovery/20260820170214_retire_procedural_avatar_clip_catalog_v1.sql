update public.avatar_animation_clips
set is_active = false,
    metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object(
      'retired_reason', 'skinned-runtime-v1 uses embedded GLTF skeletal clips',
      'retired_at', now()
    )
where animation_url like 'procedural://%';