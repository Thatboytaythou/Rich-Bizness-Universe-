# Unified consolidation — development only
Baseline: 1934b8bca462bc4f4f82556bd977620a5cdc3e1b. PR #89 targets release/v1-foundation; mandatory release gates still required.
Imported from main: podcast-video registry and hosted Stripe checkout concept, rebuilt around current identity/cart gate and atomic webhook. Never import old webhook or synthetic free-payment settlement.
Store V2 disabled unless server flag RB_STORE_CHECKOUT_V2_ENABLED=true AND reviewed database contract. SQL is an unapplied development proposal, not a migration. Digital positive USD only; physical stock reservation and free orders need separate contracts. Do not enable or mutate live data. The client retains a buyer-scoped nonce on uncertain outcomes and does not infer payment from return URL.
Live read-only evidence: store_orders, rb_store_checkout and rb_process_stripe_event exist; the latter requires positive verified payment and service-role settlement. podcast-video public, store-digital private. Keep legacy storage and existing objects intact.
PR #87 has an older catalog/private mesh runtime. Current Studio has newer fitted-character/ownership/rendering; preserve it. Selective signed asset recovery requires independent tests.
Historical migration counts are not proof of parity. Audit versions and definitions without replaying or deleting migrations. Preserve Omni Core, Portal, Rich ID and financial records.

## Read-only migration history comparison
Observed 316 distinct applied live versions; candidate has 93 files with 87 distinct version prefixes. Only 14 prefixes match; 302 live-only and 73 repository-only prefixes. This is history drift, not evidence that all corresponding schema objects are absent. Do not replay or remove migration files based solely on version names.
Four already-applied historical versions appear in main but not the candidate: 20260901055651 (live member activity return type), 20260902010556 (search RPC schema), 20260902010640 (search extension path), 20260903095015 (watch-like redundant index). Preserve as historical evidence until definitions and replay order are verified. No live DDL is authorized.
