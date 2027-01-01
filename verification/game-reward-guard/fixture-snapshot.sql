CREATE TEMP TABLE fixture_snapshot AS SELECT
 (SELECT count(*) FROM game_sessions) sessions,
 (SELECT count(*) FROM game_scores) scores,
 (SELECT count(*) FROM fixture_participation) awards,
 (SELECT high_score FROM games WHERE slug='rich-court-king') best;
