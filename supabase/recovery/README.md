# Supabase historical recovery archive

These files preserve recorded historical migrations for reconciliation only. They are **not active migrations** and must never be replayed on production or used as an install sequence. Superseded security, rewards, and data-update logic remains historical evidence, not an implementation recommendation.

`ledger-inventory.json` contains the recorded version, name, statement count, character count, SQL MD5, UTF-8 Git blob SHA-1, matching-version paths, and exact-content paths. Exact hashes establish byte-level equality; matching timestamps alone do not. The 23 timestamp aliases added in the second recovery batch reuse already committed public Git blobs without retrieving or publishing new SQL. Six additional original architecture SQL files were recovered from the public historical commit 89a544f6b26e14853a2b1d6723b32e858ebe5987 by exact blob equality. Twelve same-version files currently differ from recorded SQL and require further review. Missing records require screening for credentials and private data before any public archival.

This archive does not repair the managed migration runner, change the production ledger, or authorize replay. No production data, permissions, or credentials are modified by this archive.
