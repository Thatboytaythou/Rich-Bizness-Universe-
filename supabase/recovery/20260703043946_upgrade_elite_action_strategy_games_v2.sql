insert into public.games(category_id, slug, title, description, game_type, platform_type, play_url, developer_name, rating, is_active, is_featured, is_tournament_enabled, is_cash_enabled, is_stream_enabled, is_meta_enabled, total_plays, high_score, active_players, color_theme, visual_style, metadata)
select c.id, g.slug, g.title, g.description, g.game_type, 'web', '/gaming.html?game=' || g.slug, 'Rich Bizness', 'everyone', true, true, true, true, true, true, 0, 0, 0, g.color_theme, g.visual_style, g.metadata
from (values
  ('fighting','smoke-burst-arena','Smoke Burst Arena','Elite action battle: dodge, charge aura, hit targets, and unleash smoke burst finishers.','fighting','green-gold','elite-action','{"elite":true,"elite_type":"action","mechanic":"arena_fight","controls":["move","strike","burst"],"win":"score streak"}'::jsonb),
  ('racing','money-road-racer','Money Road Racer','Elite lane racer: switch lanes, dodge traffic, collect cash, and hit smoke boost.','racing','green-gold','elite-racing','{"elite":true,"elite_type":"action","mechanic":"lane_race","lanes":3,"boost":"smoke"}'::jsonb),
  ('fighting','hero-villain-showdown','Hero Villain Showdown','Elite hero/villain action fight with aura charge, specials, and boss rounds.','fighting','purple-gold','elite-fighter','{"elite":true,"elite_type":"action","mechanic":"boss_fight","modes":["hero","villain"],"special":"aura burst"}'::jsonb),
  ('sports','rich-court-king','Rich Court King','Elite shot-timing basketball action game with streak meters and clutch shots.','sports','orange','elite-sports','{"elite":true,"elite_type":"action","mechanic":"shot_timing","sport":"basketball","meter":true}'::jsonb),
  ('arcade','portal-dash','Portal Dash','Elite reflex runner: jump portals, chain combos, and survive the countdown.','arcade','green-gold','elite-runner','{"elite":true,"elite_type":"action","mechanic":"reflex_dash","combo":true,"timer":true}'::jsonb),
  ('strategy','rich-chess-boss','Rich Chess Boss','Elite chess strategy board with RB pieces, move scoring, and boss tactics.','strategy','green-gold','elite-chess','{"elite":true,"elite_type":"strategy","mechanic":"chess_board","board":8,"pieces":"rb","goal":"king pressure"}'::jsonb),
  ('strategy','empire-builder','Empire Builder','Elite business strategy: buy assets, upgrade empire, and grow Rich Points.','strategy','gold','elite-tycoon','{"elite":true,"elite_type":"strategy","mechanic":"empire_grid","economy":true,"upgrades":true}'::jsonb),
  ('strategy','market-flip','Market Flip','Elite market strategy: buy low, sell high, flip digital drops, and beat volatility.','strategy','gold','elite-market','{"elite":true,"elite_type":"strategy","mechanic":"market_timing","volatility":true,"store_link":true}'::jsonb),
  ('arcade','vault-unlock','Vault Unlock','Elite puzzle strategy: crack patterns, unlock vaults, and protect the bag.','arcade','gold','elite-puzzle','{"elite":true,"elite_type":"strategy","mechanic":"pattern_lock","rounds":5,"memory":true}'::jsonb),
  ('party','smoke-room-cards','Smoke Room Cards','Elite card strategy: pick smart cards, chain smoke reactions, and win the lounge.','party','green','elite-cards','{"elite":true,"elite_type":"strategy","mechanic":"card_choice","dm_link":true,"reaction":"smoke"}'::jsonb)
) as g(category_slug, slug, title, description, game_type, color_theme, visual_style, metadata)
join public.game_categories c on c.slug = g.category_slug
on conflict (slug) do update set
title = excluded.title,
description = excluded.description,
game_type = excluded.game_type,
platform_type = excluded.platform_type,
play_url = excluded.play_url,
developer_name = excluded.developer_name,
rating = excluded.rating,
is_active = true,
is_featured = true,
is_tournament_enabled = true,
is_cash_enabled = true,
is_stream_enabled = true,
is_meta_enabled = true,
color_theme = excluded.color_theme,
visual_style = excluded.visual_style,
metadata = excluded.metadata,
updated_at = now();