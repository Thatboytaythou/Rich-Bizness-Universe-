update public.user_avatar_loadouts l
set model_id=m.id,
    updated_at=now()
from public.meta_avatars a
join public.avatar_models m on m.model_key = case
  when lower(coalesce(a.character_type,'')) in ('female','girl','queen','street_queen','anime_heroine','diamond_vixen') then 'rb-skinned-girl-v1'
  else 'rb-skinned-boy-v1'
end
where a.user_id=l.user_id;

update public.meta_avatars a
set avatar_model_id=m.id,
    model_url=m.model_url,
    is_realistic_3d=false,
    is_controllable=true,
    updated_at=now()
from public.avatar_models m
where m.model_key = case
  when lower(coalesce(a.character_type,'')) in ('female','girl','queen','street_queen','anime_heroine','diamond_vixen') then 'rb-skinned-girl-v1'
  else 'rb-skinned-boy-v1'
end;