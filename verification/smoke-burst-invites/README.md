# Smoke Burst Arena private invite duel

Run with an isolated PGlite database and two Chromium contexts. No production Supabase traffic, users, score writes, or XP writes are used. The fixture verifies the exact SQL proposal, then routes browser requests to that database.

```sh
npm ci
npm install --prefix /tmp/rb-smoke-check --ignore-scripts --no-save playwright@1.55.1 @electric-sql/pglite@0.6.3
PLAYWRIGHT_BROWSERS_PATH=/tmp/rb-smoke-browser /tmp/rb-smoke-check/node_modules/.bin/playwright install chromium --only-shell
RB_BROWSER_PREFIX=/tmp/rb-smoke-check PLAYWRIGHT_BROWSERS_PATH=/tmp/rb-smoke-browser node verification/smoke-burst-invites/verify.mjs
```

The private schema is separate from the legacy rooms, wallet, rankings, and XP. Only the authenticated wrapper can create, join, view, move, or end a duel, and every operation rechecks identity and membership. Round time, accepted input order, movement, guard pressure, hit results, and health come from the server. A reconnect restores the existing seat and match; the round timer is not paused. An invite expires after 30 minutes. The client uses bounded adaptive polling rather than assuming competitive-grade frame rollback. The rollout is intentionally unranked.

The proposed recovery SQL must not be applied to production without owner approval. Ship the matching client only after the exact candidate's compiler, database, development browser, and release smoke checks pass. Do not create real production test duels.
