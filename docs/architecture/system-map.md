# Rich Bizness Universe — Locked System Map

This document is the source of truth for the rebuild. The platform is one connected product, not a collection of disconnected pages.

## V1 historical reconciliation and failure-first release lock

The original architecture lock (commit `f37b0ccdf6418b0e80a0ad539c1203ec740a11b2`) and its pre-wipe extension (`0cc295310c1a5eb397f80eeeb2ccb4843e892186:docs/ARCHITECTURE_LOCK.md`) govern recovery: extend existing owners in place; do not stack competing shells, routers or runtime wrappers; scope and dispose realtime subscriptions; retain server-owned identity, XP and financial authority; verify each repair before the next batch. The current V1 registry and build inputs, not the historical 24-game examples below, govern the 56 entries and 28 games. Keep Omni, Portal, Rich ID and original assets protected. Development verification is not production approval.

Migration filenames must be reconciled against the applied Supabase ledger and actual SQL contents, not merely matching names. Never replay historical SQL, alter the live ledger, or weaken current security to reconcile repository history. The read-only comparison at `e6907bf6727db1395f156220111b6d12fc2c1bf9` found 100 repository migration files, 316 applied ledger records, and 54 byte-identical reconstructed SQL blobs (50 matching names and four renamed ledger records). A nonmatch is unresolved, not proof a migration was never applied. This batch only corrects three confirmed duplicate-version paths using the already-applied versions; the SQL blobs are unchanged:

| Prior filename | Applied version |
| --- | --- |
| `20260714041000_fix_live_mobile_camera_and_stale_rooms.sql` | `20260714035037` |
| `20260714041500_lock_sensitive_rpc_execution_roles.sql` | `20260714043458` |
| `20260715173500_normalize_route_registry_canonical_owners.sql` | `20260715173316` |

Remaining migration collisions and unmatched SQL need separate evidence and isolated verification. No automatic production migration execution is authorized.

Follow-up at `72f30c1dd669dcfb48d3550bee2aa5377a19a6fc`: four migration statements matched the applied ledger after token comparison ignoring whitespace, comments and trailing terminators. The source SQL blobs remain unchanged; only filenames were aligned to the applied versions:

| Prior filename | Applied version |
| --- | --- |
| `20260713233000_livekit_room_authorization.sql` | `20260713233327` |
| `20260714013000_full_xp_runtime_and_schema_parity.sql` | `20260714012816` |
| `20260714013000_portal_motion_universe_snapshot.sql` | `20260714020853` |
| `20260715152000_activate_rich_spades_royale_runtime.sql` | `20260715151826` |

The route-registry foundation and Color Clash SQL differences remain unresolved despite removal of the version collisions. Do not treat collision removal as full ledger parity. Production RPC definitions for Live access, chat/reactions, settled revenue and XP projection differ materially from the November 29–30 candidate migrations. The Live direct-table write boundary is not deployed; release remains blocked pending authorized schema reconciliation and real integration verification. Existing isolated tests are not evidence of production database parity.



The complete live database, Auth, Storage, Realtime, migration, table-domain, and GitHub ownership map is maintained in [`docs/architecture/supabase-master-map.md`](./supabase-master-map.md). The machine-readable introspection query is [`supabase/schema-map.sql`](../../supabase/schema-map.sql).

## Root architecture

```text
Rich-Bizness-Universe-/
├── apps/
│   ├── web/          # Vite frontend and visible route entry files
│   └── api/          # Vercel server functions and protected integrations
├── packages/         # Shared config, database, UI, auth, XP, realtime, media, payments, types
├── engines/          # Portal, avatar, Meta, Live, media, and shared game runtimes
├── games/            # 24 individual game products
├── supabase/         # Migrations, Edge Functions, policies, triggers, storage, tests, generated types
├── infrastructure/   # Vercel, domains, security, monitoring, feature flags
├── scripts/          # Validation, sync, audits, production smoke, release
├── tests/            # Unit, integration, E2E, visual, performance, security
├── docs/             # Architecture, product, operations, testing
└── .github/          # Workflows, ownership, PR and issue controls
```

## One owner per critical system

- Browser Supabase client: `apps/web/src/core/supabase/client.ts`
- Server Supabase client: `apps/api/_shared/supabase-admin.ts`
- Auth session and route protection: `apps/web/src/core/auth/`
- Profile identity: `apps/web/src/core/identity/`
- XP browser display: `apps/web/src/core/xp/`
- XP awarding: protected Supabase processor/server function only
- Route registry: `packages/config/src/routes.ts`
- Table registry: `packages/config/src/tables.ts`
- Bucket registry: `packages/config/src/buckets.ts`
- Complete data map: `docs/architecture/supabase-master-map.md`
- Schema introspection: `supabase/schema-map.sql`
- Avatar runtime: `engines/avatar/`
- Portal runtime: `engines/portal/`
- Meta runtime: `engines/meta/`
- Live runtime: `engines/live/`
- Shared game runtime: `engines/game-runtime/`
- Individual game mechanics: `games/<game-slug>/`
- Stripe server logic: `apps/api/stripe/`
- LiveKit server logic: `apps/api/livekit/`

## Route entry rule

HTML files only mount page controllers. They do not own backend logic or duplicate shared systems.

```text
apps/web/index.html          -> root Portal entry
apps/web/portal.html         -> cinematic Portal
apps/web/tap-in.html         -> Auth UI
apps/web/profile.html        -> signed-in identity
apps/web/feed.html           -> Feed
apps/web/live.html           -> broadcast discovery/create
apps/web/watch.html          -> stream viewer
apps/web/music.html          -> music/podcast/radio
apps/web/gaming.html         -> 24-game universe
apps/web/meta.html           -> Meta world entry
```

## Visual and image design system

The rebuild does not treat every visual as one generic image. Each visual type has a defined owner and purpose.

```text
apps/web/public/
├── brand/
│   ├── logos/
│   ├── marks/
│   ├── backgrounds/
│   ├── portal-art/
│   ├── icons/
│   └── trailers/
├── images/
│   ├── portal/
│   ├── auth/
│   ├── profile/
│   ├── feed/
│   ├── gallery/
│   ├── live/
│   ├── music/
│   ├── sports/
│   ├── store/
│   ├── gaming/
│   ├── meta/
│   └── creator/
├── models/
│   ├── characters/{male,female,custom,npc}/
│   ├── outfits/
│   ├── accessories/
│   ├── vehicles/
│   ├── weapons/
│   ├── props/
│   ├── environments/
│   └── portals/
├── animations/
│   ├── locomotion/{idle,walk,jog,run,sprint,crouch,turn}/
│   ├── traversal/{jump,fall,land,climb,vault}/
│   ├── combat/
│   ├── weapons/
│   ├── driving/
│   ├── smoking/
│   ├── emotes/
│   ├── dancing/
│   ├── facial/
│   └── cinematics/
├── audio/{music,ambience,portal,footsteps,vehicles,weapons,interface,voices}/
├── shaders/{portal,smoke,skin,gold,hologram,post-processing}/
└── video/{intros,backgrounds,trailers,live-overlays}/
```

### Visual asset rules

1. Profile avatars, profile banners, 3D characters, game covers, game runtime assets, Live thumbnails, music covers, and Store product images are separate asset classes.
2. A profile image is never used as a 3D avatar model.
3. A banner is never used as a character asset.
4. 3D models must use GLB, GLTF, VRM, or FBX-compatible manifests.
5. Animation clips must declare skeleton compatibility, duration, loop mode, root motion, and state tags.
6. Every game owns its own cover art, scene assets, audio identity, effects, and runtime manifest.
7. High-resolution source art is preserved, while web delivery uses responsive AVIF/WebP/JPEG/PNG derivatives.
8. Mobile performance variants are required for heavy models, textures, video, shaders, and particle systems.
9. No placeholder is labeled complete or playable.

## Individual game contract

Each folder in `games/` must contain real game ownership:

```text
games/<slug>/
├── index.html
├── manifest.ts
├── game.ts
├── scene.ts
├── controls.ts
├── rules.ts
├── missions.ts
├── scoring.ts
├── save-schema.ts
├── assets.ts
├── mobile.ts
├── styles.css
└── tests/
```

All 24 game folders must have separate mechanics, rules, controls, scoring, saves, mobile behavior, and visual identity even when they share low-level engine utilities. A game is playable only when its own database status and real runtime both prove it.

## Supabase contract

Supabase owns data, Auth, RLS, realtime, storage metadata, secure RPC/Edge Functions, XP processing, profile persistence, avatar manifests, game manifests, creator economy records, notifications, moderation, and operational logs.

GitHub owns frontend and server code. Vercel builds and serves that code. Supabase does not replace the actual 3D engine, game engine, visual assets, or page runtime.

## Vercel contract

- Frontend: `apps/web`
- Server functions: `apps/api`
- Framework: Vite
- Existing public deployment names are `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `LIVEKIT_URL`, `APP_URL`, `APP_NAME`, and `APP_ENVIRONMENT`.
- Vite explicitly injects only the approved browser-safe values.
- Service-role, LiveKit API secret, Stripe secret, webhook secret, and signing secrets never enter browser bundles.
- Production deployment is blocked when required environment variables, routes, game manifests, or imports are missing.

## No empty-folder deception

Git does not track empty folders. A directory is created only when it contains a real owner file, manifest, implementation, test, or documented contract. The repository must not be filled with fake empty folders presented as finished work.
