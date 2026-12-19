# Spades invite tables

This proposal is separate from Solo and competitive scoring. Two signed-in people
join opposite teams, with one labeled bot partner each. The server deals cards,
validates bids and turns, plays the bot seats, scores each hand, and projects
only the requesting player's hand. Existing Solo saves, XP and scores aren't used.

## Isolated verification

From the repository root, using an installed Chromium test binary:

```sh
npm ci
npm install --prefix /tmp/rb-spades-check --ignore-scripts --no-audit --no-fund @electric-sql/pglite@0.6.3 playwright@1.55.1
/tmp/rb-spades-check/node_modules/.bin/playwright install chromium
RB_BROWSER_PREFIX=/tmp/rb-spades-check node verification/spades-invites/verify.mjs
```

The test runs the SQL in a fresh PostgreSQL-compatible PGlite database and the real
Spades page in isolated browser sessions. It does not contact a live database.
It checks membership, projected hands, duplicate and out-of-turn actions,
a complete scored hand, invite expiry, reconnect, and a lost reply after commit.

## Release order

1. Test this schema and two-person gameplay in an isolated database.
2. With separate production approval, install the verified database change before
   releasing the web build. Version `20261219155522` records the approved Spades
   installation; the recovery file preserves the exact applied SQL.
3. Run all normal release gates before switching domains. Without the RPC, Invite
   shows an unavailable state and Solo continues to work. To disable just invite
   play in an incident, roll the web deployment back first. Retain match records
   and do not drop the schema as a rollback shortcut.

The invite code lasts 12 hours. Leaving to play Solo does not close the table or
change the player's seat. Reopen Invite table and reconnect with the saved code
or type it on another device signed into the same account. There is no ranking,
payout, public room browsing, or permanent takeover of an absent real player.
