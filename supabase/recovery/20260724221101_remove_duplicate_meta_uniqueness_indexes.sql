drop index if exists public.meta_inventory_user_item_unique;
drop index if exists public.meta_room_members_room_user_unique;
drop index if exists public.meta_world_likes_world_user_unique;

comment on index public.meta_inventory_user_id_item_id_key is 'Canonical unique Meta inventory ownership constraint.';
comment on index public.meta_room_members_room_id_user_id_key is 'Canonical unique Meta room membership constraint.';
comment on index public.meta_world_likes_world_id_user_id_key is 'Canonical unique Meta world-like constraint.';