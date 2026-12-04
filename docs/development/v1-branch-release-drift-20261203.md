# V1 branch and release drift reconciliation — 2026-12-03

## Verified source snapshot (before this correction)

| Ref | SHA | Role |
| --- | --- | --- |
| main | 09b7cc5d5ce77065994473d58e78774cd0597bf0 | Default branch, divergent historical source |
| release/v1-foundation | 2fc69d7b61273e52fb1a43c7cc581f6b432f1db8 | Live release source |
| development/omni-domain-adaptive (PR #89) | 4e5ab07f7e6866d47572ac9a3ad9b31311bfd0e7 | Current verified integration candidate |

GitHub compare: release is 495 ahead/24 behind main; candidate is 209 ahead/0 behind release and 704 ahead/24 behind main. Common ancestor of main and release: 8d638a288fc53dc25ac9f0ebc6d04ae13e6d3a19. Vercel production domain rich-bizness.com resolves to dpl_ACgZcJEbZRp4smCNLBn8UYPRwpha, exact release SHA, target production; candidate dpl_BKXvSSUEtX7iESTL2USKmjfGE9ru is READY preview. PR #87 draft is separate. PR #88 is dirty/unmergeable. PR #89 is clean/mergeable but not production approved.

## Main-side changes: compare against candidate before recovery

The reverse compare (release to main) returns 16 paths. Four SQL files are identical blobs on candidate, and the removed obsolete root gaming.html is absent on both. No replay of migrations is authorized.

| Path | Disposition |
| --- | --- |
| .env.example | Compare variable names only; preserve current runtime contract |
| api/store/checkout.js | Both exist, differing code; retain verified newer payment checks; test historical behavior selectively |
| api/stripe-webhook.js | Both exist, differing code; preserve idempotency and refund protections |
| apps/web/src/core/supabase/database.types.ts | Compare signatures to live schema, not overwrite newer types |
| apps/web/src/pages/gaming/gaming.v4.page.ts | Preserve verified 28-game registry and gameplay lifecycle |
| apps/web/src/pages/store/store.page.ts | Preserve current checkout and Store behavior; reconcile by tests |
| apps/web/src/route-loader.ts | Historical missing imports already absent in candidate; add explicit regression |
| docs/architecture/PRODUCTION_SOURCE_OF_TRUTH.md | Historical lock says main, contradicting observed release branch; preserve historical record, use later V1 agreement for current release path |
| gaming.html | Obsolete root page already absent on both |
| packages/config/src/buckets.ts | Compare bucket names to live catalog; no storage mutation |
| scripts/validate-routes.mjs | Preserve stricter candidate route checks; add missing-import regression |
| supabase/migrations/20260901055651_fix_live_member_activity_end_type.sql | Identical blob on candidate |
| supabase/migrations/20260902010556_refresh_search_rpc_schema.sql | Identical blob on candidate |
| supabase/migrations/20260902010640_fix_search_rpc_extension_path.sql | Identical blob on candidate |
| supabase/migrations/20260903095015_remove_redundant_watch_likes_index.sql | Identical blob on candidate |
| vercel.json | Preserve verified route rewrites and production output contract |

Historical commit 061f8eb4e0d6d0afb10656c7017bdb2f926b837b (parent 9fb0fa29d5e3d74be23b21f431f71496d7e28eaf) added unresolved portal-dash.page and bizness-party-room.page dynamic imports. Main still has both; candidate uses existing standalone game entries. Do not replace the candidate loader with main.

## Repair in this candidate

The default branch contains none of the four current CI workflows. The existing browser-release-smoke.yml previously ran its hosted and authenticated jobs only on workflow_dispatch, which is unavailable when absent from the default branch. Enable the existing workflow on the exact PR #89 development branch push, retain the existing browser-test environment and local-job prerequisites, exact SHA deployment discovery, HTTPS origin allowlist, manifest verification before credential entry, and restricted read-only browser network policy. No credential additions or policy changes. Manual dispatch on approved release/development refs is preserved where available. No PR or fork trigger.

If deployment metadata does not contain a matching preview URL, browser-test environment rejects access, credentials are missing, or real authentication fails, the hosted gate is blocked. Do not treat it as passing. All independent strict, isolated database, and 112/784 browser gates also remain mandatory. Hosted smoke is not production database migration authorization.

## Release and main reconciliation

Only PR #89 is the approved forward path during V1 consolidation. Do not merge #88, merge #87, force-update main, move production, or replay SQL wholesale. Freeze additional scope while the hosted gate runs. After exact candidate checks pass, request owner review for production and separately resolve actual live schema gaps. Reconcile main via a reviewed, conflict-resolved forward integration after release approval; no lost commits, force push or branch deletion. Verify exact live deployment SHA and domain after any authorized release. This report records the observed drift; it does not claim production or main has been changed.
