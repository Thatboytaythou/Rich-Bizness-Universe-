# Creator Dimensions sandbox

This is an isolated approval and Stripe Checkout rehearsal for On The Go, Dash Businesses, Private World and Movies. Women’s Academy retains its separate admission rule. The normal build rejects test receipts. The rehearsal creates no live roles, access grants, products, charges or webhook destinations.

## Reproduce the checks

Use a fresh, disposable PostgreSQL 17 database named `rb_dimension_fixture` on loopback with the same fixture login as the isolated database workflow. From the repository root after `npm ci`, run `node verification/dimensions/test.mjs`. The test installs a transaction-guarded schema in the fixture and uses the existing request RPC. It simulates the Stripe network and uses the Stripe SDK to sign and verify synthetic events. It requires no credentials from a deployed project. The script leaves the fixture for inspection.

For the browser check, use another fresh fixture with the same name. Set `RB_BROWSER_PREFIX` to a directory with Playwright and Chromium installed. After building the standard assets, build the isolated web client in a different output directory.

```sh
export RB_DIMENSION_SANDBOX=1 VERCEL_ENV=development
export NEXT_PUBLIC_SUPABASE_URL=https://fixture.supabase.co
export RB_DIMENSION_TEST_DATABASE_ORIGIN="$NEXT_PUBLIC_SUPABASE_URL"
export NEXT_PUBLIC_SUPABASE_ANON_KEY=fixture LIVEKIT_URL=wss://fixture.invalid
(cd apps/web && ../../node_modules/.bin/vite build --config ../../vite.config.ts --outDir ../../../dimension-test)
node verification/dimensions/browser.mjs ../dimension-test
```

## Boundaries

- The database fixture runs the SQL in `sandbox.sql` only after a local opt-in. Keep this outside the production migration ledger. Test accounts need a creator and a different active reviewer with both user and money management permissions. Support cannot review.
- For a separate connected test deployment, the API requires the sandbox switch, matching isolated Supabase origin, the usual server Supabase connection, an exact app origin in `RB_DIMENSION_TEST_ORIGIN`, and dedicated server-only `RB_DIMENSION_STRIPE_TEST_KEY` and `RB_DIMENSION_TEST_SIGNING_SECRET`. Production targets, the live project, live keys and the public app domain are refused. Keep the original Store and Live webhook unchanged.
- The dedicated test endpoint is `/api/dimensions/webhook`. It handles Checkout completion, asynchronous payment success or failure, expiration, charge refunds and disputes. Returning from Checkout only refreshes the snapshot. Expired or failed attempts require a new review. Refunds, disputes, changed rules and uncertain receipts require reconciliation before further access.
- The sandbox verifies the signed-event and app logic. Delivery from an actual Stripe test account and a production-safe migration and approval plan remain separate release work.
