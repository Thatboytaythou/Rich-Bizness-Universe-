# Color Clash head-to-head invites

A private unranked table has exactly two Rich IDs and no bot seats. Solo continues
to use bots and its existing scores. Invite mode matches color, number, or the
same action. Wild chooses the color; +2 and +4 draw and skip (no stacking).
Reverse skips in a two-player match. Drawing passes the turn; the first player
to clear their hand wins. A full room is never reassigned, and a seat can be
recovered with the code for 12 hours. No XP, ranking, cash, or Solo saves change.

Use a temporary test runner installation:

```sh
npm ci
npm install --prefix /tmp/rb-color-check --ignore-scripts --no-audit --no-fund @electric-sql/pglite@0.6.3 playwright@1.55.1
/tmp/rb-color-check/node_modules/.bin/playwright install chromium
RB_BROWSER_PREFIX=/tmp/rb-color-check node verification/color-clash-invites/verify.mjs
```

The test uses a fresh PGlite database and isolated browser sessions, and does not
connect to production. The owner-approved production database version is `20261219160212`.
The recovery file preserves the exact applied SQL. Undrawn cards and both
private hands remain on the server; only the authenticated invite RPC is
exposed. Solo does not depend on it. Release only after Spades is live and all
Color Clash checks pass. Roll back the website first if needed; preserve match
records and do not drop the schema as a rollout shortcut.
