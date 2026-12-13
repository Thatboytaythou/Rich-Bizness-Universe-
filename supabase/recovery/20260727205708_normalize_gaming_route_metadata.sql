update public.route_registry
set metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('game_slug','bizness-party-room','runtime','production_ready'),updated_at=now()
where route_path='/games/bizness-party-room/';

update public.route_registry
set metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('game_slug','vault-unlock','runtime','production_ready'),updated_at=now()
where route_path='/games/vault-unlock/';