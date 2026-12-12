# Rich Bizness V1 — coordinated application and database cutover review

Application parent: 7352e7b48217badaf634031c8d1a2609c774a68f. Recovery source: 6ebc9f5508fcb7fa4b1930a44da237815319e86a, successful isolated workflow 47266072726. This commit recovers the exact tested backend SQL implementations and their fixtures into the existing PR, not into the automatic migration directory. Do not copy the isolated branch's vercel.json or its branch-specific workflow. The existing database workflow now runs both its original tests and the recovered forward/rollback suite on the same application commit.

## Required schema application order (review only; not permission to execute)
1. Compare exact production schema definitions, dependencies, role ACLs, extensions, Auth and Storage policy contracts. Retain all historical migration records and no backfill.
2. Review `verification/profile-xp/proposal.sql` (canonical reward processing, per-user lock correction, completion/enrichment, server-only authority). Its fixture database guard is intentional; never bypass it on a hosted database. Generate a separately reviewed production-targeted migration only after confirming exact preconditions.
3. Installed as `supabase/migrations/20261212000858_v1_store_checkout_v2_guard.sql` (owner-bound digital guard and readiness). Do not activate checkout until live configuration, reviewed refund handling and test-mode transport pass.
4. `docs/development/rich-dm-private-storage-proposal.sql` then `verification/profile-xp/admission.sql` (fresh trusted threads/calls; historical admission requires review). The admission file has a fixture-only guard.
5. `docs/development/womens-academy.sql`, `academy-review-proposal.sql`, `academy-classroom-proposal.sql`, then `verification/profile-xp/academy-corrections.sql`. The latter includes no certificate replay award and explicit classroom roles. Compare the XP processor in both proposals before assembly. Never replay older migrations solely because timestamps differ.
6. Complete production-equivalent schema replay, actual managed Auth/Storage and LiveKit transport, Stripe test-mode settlement, compatibility of legacy messages, approval of exact migration and rollback. Existing fixture tests are not production transport verification.
7. Stage matching production-environment build with domains unassigned, verify all mandatory gates, then obtain explicit owner approval for live schema and promotion as appropriate.

The forward/rollback job uses networkless disposable PostgreSQL; no live secrets, no existing managed rows, no deployment or production writes. Do not confuse its passing markers with a live feature release. No automatic migration runner invocation, new paid resources, or credential edits.
