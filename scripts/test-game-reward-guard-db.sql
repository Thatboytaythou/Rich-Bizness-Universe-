\set ON_ERROR_STOP on
DO $$BEGIN IF current_database() <> 'rb_game_reward_fixture' THEN RAISE EXCEPTION 'Expected disposable game reward fixture'; END IF; END$$;
\ir ../verification/game-reward-guard/fixture-before.sql
\ir ../verification/game-reward-guard/live-baseline.sql
\ir ../supabase/migrations/20270101000100_v1_unverified_online_participation.sql
\ir ../verification/game-reward-guard/fixture-after.sql
\ir ../verification/game-reward-guard/fixture-snapshot.sql
\ir ../verification/game-reward-guard/fixture-rollback.sql
