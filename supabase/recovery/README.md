# Supabase historical recovery archive

This directory contains exact historical SQL from the recorded migration ledger. It is **not an executable migration directory**. Do not replay these files, reset a database, or infer current authorization and financial rules from superseded history. The current application and reviewed active migrations remain authoritative.

`ledger-inventory.json` records the migration version, name, character count, SQL MD5, Git blob SHA-1, and matching file paths. Exact-content matches are verified against the recorded SQL bytes; an archive match does not establish active migration-directory parity or a successful fresh installation. Recovery evidence identifies historical source comparisons where available. Short historical SQL was manually reviewed before archival and screened for likely credentials and personal identifiers. Records requiring privacy review remain excluded.

No production data, credentials, permissions, or migration ledger rows are changed by this archive. The managed migration runner remains a separate issue. Do not re-enable production migration deployment until an independently validated reconciliation and rollback plan exists.
