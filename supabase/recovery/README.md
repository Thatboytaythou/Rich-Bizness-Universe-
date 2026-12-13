# Supabase historical recovery archive

These SQL files preserve recorded historical migrations for reconciliation only. They are **not** active migrations and must never be replayed on production or used as an install sequence. Historical SQL can contain superseded authorization, rewards and data-update logic. Current reviewed migrations and runtime contracts take precedence.

The accompanying `ledger-inventory.json` records migration version, name, statement count, character count and MD5 of the recorded SQL from the production ledger. A matching version filename alone does not establish SQL equivalence. The ten early files added with this inventory were reviewed for credentials and personal records and recovered verbatim from the recorded single statement. Remaining missing versions require review before archival because this repository is public. Do not place secrets or personal records here. This archive does not repair the managed migration runner or mark any migration as applied.

No production data, ledger entries, permissions or credentials are changed by this archive.
