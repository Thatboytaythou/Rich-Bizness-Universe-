# Main and production reconciliation, December 5, 2026

[Commit inventory](main-1427.csv) covers all 1,427 commits reachable from main at `09b7cc5d`. Each row includes its parents, changed paths relative to its first parent, and ancestry in the candidate and production snapshots. A merge may introduce changes already listed under its side-branch commits. Ancestry records history only. A later commit can replace, revert, or independently recover the same behavior.

PR 90 at `16c3db5f` and the live deployment at `2fc69d7b` each contain 1,403 of those commits by ancestry. Compared with their common ancestor, the 24 main-only commits have a net effect on the following 16 paths. Vercel reports that rich-bizness.com serves release/v1-foundation. The release branch tip and the commit serving the domain are separate checks.

| Main-side path | Candidate disposition |
|---|---|
| `.env.example` | Recovered the two missing server-side Stripe variable names as empty examples. |
| `api/store/checkout.js` | Candidate uses the V2 readiness and owner-bound order flow. Preserve its newer implementation. Hosted settlement verification remains open. |
| `api/stripe-webhook.js` | Candidate has newer reconciliation logic and signature checks. Historical payment code requires behavior-level comparison and Stripe sandbox evidence. |
| `apps/web/src/core/supabase/database.types.ts` | Recovered 11 missing declarations after checking the public PostgreSQL function catalog. The candidate also contains proposed schema. A type declaration alone cannot establish deployment or authorization. |
| `apps/web/src/pages/gaming/gaming.v4.page.ts` | The candidate calls the snapshot with explicit parameters once. The old error path repeated the call. |
| `apps/web/src/pages/store/store.page.ts` | Keep the candidate Store and its current checkout API together. Hosted checkout and refund verification remains open. |
| `apps/web/src/route-loader.ts` | Keep current section ownership and standalone game entry handling. The route check resolves the loader's literal imports. |
| `docs/architecture/PRODUCTION_SOURCE_OF_TRUTH.md` | The historical document identifies main as production and pins an older SHA. The observed deployment uses release/v1-foundation. |
| `gaming.html` | Both trees removed the obsolete root copy. |
| `packages/config/src/buckets.ts` | The candidate already contains the recovered podcast-video bucket name. |
| `scripts/validate-routes.mjs` | The validator checks Vercel routes and all actual Vite inputs against the HTML inventory. |
| `supabase/migrations/20260901055651_fix_live_member_activity_end_type.sql` | Identical blob in both trees. |
| `supabase/migrations/20260902010556_refresh_search_rpc_schema.sql` | Identical blob in both trees. |
| `supabase/migrations/20260902010640_fix_search_rpc_extension_path.sql` | Identical blob in both trees. |
| `supabase/migrations/20260903095015_remove_redundant_watch_likes_index.sql` | Identical blob in both trees. |
| `vercel.json` | Main added a blanket Git deployment switch. The candidate uses npm ci, a repository-root build, and apps/web/dist. The validator compares the configured publish directory with Vite's resolved output. |

The build checks artifact existence and integrity. Hosted identity, service permissions, classroom transport, and payment settlement require their own integration results.
