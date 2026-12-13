# Supabase historical recovery archive

This directory contains exact historical SQL from the recorded migration ledger. It is **not an executable migration directory**. Do not replay these files, reset a database, or infer current authorization and financial rules from superseded history. The current application and reviewed active migrations remain authoritative.

`ledger-inventory.json` records the migration version, name, character count, SQL MD5, Git blob SHA-1, and matching file paths. Exact-content matches are verified against the recorded SQL bytes; an archive match does not establish active migration-directory parity or a successful fresh installation. Recovery evidence identifies historical source comparisons where available. Short historical SQL was manually reviewed before archival and screened for likely credentials and personal identifiers. Records requiring privacy review remain excluded.

No production data, credentials, permissions, or migration ledger rows are changed by this archive. The managed migration runner remains a separate issue. Do not re-enable production migration deployment until an independently validated reconciliation and rollback plan exists.

Read-only local preflight: `node scripts/check-migration-history.mjs`. It hashes active files and recovery copies independently against the recorded inventory. `--require-parity` exits nonzero if active-directory versions or bytes do not exactly match the snapshot. This strict comparison is an audit, not a deployment gate or a substitute for a fresh remote snapshot, schema checks, dry run or approved cutover. It never connects to or changes the database.

Final historical review batch: the original identity-trigger migration contains private account identifiers and is retained only in the production ledger. Its recorded hash remains in the inventory. Do not publish it. `active-reconciliation-map.json` classifies every active-only version and lists same-version content differences and remote-only versions. All unresolved active files remain held from replay; this is a comparison, not a production migration plan.
