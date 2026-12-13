insert into public.user_levels (user_id, level, xp_total, xp_current, xp_next, rank_title, rank_style, rich_points, coins, trust_score, metadata, created_at, updated_at)
select p.id, coalesce(p.rich_level, 1), 0, 0, 1000, coalesce(p.rank_title, 'Biz Legend'), 'smoke-cloud', coalesce(p.rich_points, 0), 0, 100, jsonb_build_object('source','repair_missing_profile_identity_rows','synced_from_profile',true), now(), now()
from public.profiles p
where not exists (select 1 from public.user_levels ul where ul.user_id = p.id);

insert into public.meta_avatars (user_id, display_name, avatar_url, model_url, aura, rank, level, xp, position, is_active, metadata, created_at, updated_at)
select p.id, coalesce(p.display_name, p.username, 'Rich User'), coalesce(p.avatar_url, '/images/brand/Avatar-hero-Banner.png.jpeg'), '/images/brand/meta-avatar.png.jpeg', 'emerald_gold', coalesce(p.rank_title, 'Biz Legend'), coalesce(p.rich_level, 1), coalesce(p.rich_points, 0), jsonb_build_object('x',0,'y',0,'z',0), true, jsonb_build_object('source','repair_missing_profile_identity_rows','synced_from_profile',true,'avatar_config',jsonb_build_object('style','rich_bizness_portal_city','outfit','black_green_gold','aura','emerald_gold','current_world','index')), now(), now()
from public.profiles p
where not exists (select 1 from public.meta_avatars ma where ma.user_id = p.id);