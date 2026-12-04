# V1 schema reconciliation checkpoint — December 2, 2026 (US Eastern)

Baseline: 47a0fd9e0acf64032727bc7710b896dac6f19730. Read-only comparison of production migration version/name metadata to exact repository tree. No SQL replay, migration-ledger repair, credentials or user records were modified.

| Comparison | Count |
| --- | ---: |
| Production ledger versions | 316 |
| Repository migration SQL files | 99 |
| Exact version and name matches | 25 |
| Name match, different version | 62 |
| Version match, different name (without name match) | 0 |
| Neither name nor version matched | 12 |
| Production ledger rows without repository name match | 229 |
| Duplicate repository versions | 0 |

Name matching is not SQL equivalence. Do not infer that a migration is missing merely from filename or version mismatch. Compare normalized SQL and current catalog definitions before proposing any reconciliation. Never replay the 229 unmatched ledger rows blindly.

## Read-only capability checks

Present: xp_event_queue, xp_events, user_xp_ledger, user_levels, dm_call_sessions, rb_xp_snapshot(uuid), rb_apply_xp_queue_row(uuid).

Absent: rb_learning_preferences, rb_learning_classes, rb_learning_projects, rb_dm_authorize_call_v2(uuid). No Academy, classroom, learning or certificate event key was returned by the XP catalog query.

Implications: the Academy schema is a candidate proposal only; existing public-stream transport is not proof of private classroom authorization. The verified DM token path fails closed without its v2 RPC. No Academy completion is eligible for canonical XP until a verified persisted source and event policy are approved and tested in isolation. No direct client writes to the XP ledger or balances.

## Baseline verification

Browser 47017062872: 56/56 routes, 28/28 mounted games, 112/112 entry-engine combinations, 784/784 viewport assertions; isolated Runner and LiveKit two-participant tests passed. Compiler 47017062895 and isolated DB 47017062949 passed. Vercel dpl_EJG44Lfg2E2NjdvozB9qieo7Vk4R ready. Hosted authenticated gate was not run: test identity not configured in this workflow.

Release remains blocked by missing production contracts and hosted authentication verification. No production promotion authorized.

## December 2 follow-up: historical communications SQL and current RPC

Compared complete stored migration SQL with the repository after trimming outer whitespace and normalizing line endings. secure_rich_dm_profile_discovery: exact content match despite version mismatch (repo 20260714182500, ledger 20260714203253). premium_communications_core: content differs (repo 20260713235500, ledger 20260713235517); still differs after whitespace normalization. Ledger-only 20260718012433 harden_rich_dm_atomic_operations includes the legacy rb_dm_start_call implementation; current function retains the same member check, call creation, and participant insertion. Current v2 authorize/list RPCs are absent. The three legacy membership/call tables each grant INSERT, UPDATE, DELETE and TRUNCATE to both anon and authenticated; table grants alone do not establish row-level access. The candidate proposal now explicitly revokes all four direct write privileges and validates stored call-room format. SQL fixture checks both roles, declined participants, invalid room, ended call and lost trust. API tests cover role/type mismatches and membership denial even after affirmative RPC response. No production application or trust backfill. All existing reviewed-call requirements retained. Academy video and mentorship remain gated on deployed verified authorization and consent; no direct XP awards or certificate claims.

## XP content follow-up

Full XP runtime and schema parity (20260714012816): repository and ledger SQL differ even after whitespace normalization. Cooldown/daily limits (repo 20260714013500, ledger 20260714012945): whitespace-normalized match only. Identity sync and rewards (repo 20260714014500, ledger 20260714013545): exact match after outer trim/line ending normalization. Production catalog confirms unique xp_events.event_key, xp_event_queue.idempotency_key, and partial user_xp_ledger unique(user_id,event_key,source_table,source_id). Candidate review and certificate contract uses one certificate per learner/class and explicit assigned instructor approval. XP event registration and queue integration remain separate release work; no direct ledger writes.

## Certificate queue and production processor comparison

The current production rb_apply_xp_queue_row(uuid) body differs from repository migration 20261129125800_v1_canonical_xp_projection_fix.sql. The repository implementation adds historical message and avatar alias deduplication and relies on the shared identity projection trigger; the current production implementation still increments Profile rich_points/rich_level and Meta Avatar xp/level/rank directly. Reconcile these against the actual production projection trigger and historical ledger before promotion; do not replay the migration or modify existing balances blindly. Candidate Academy certificate handoff requires an active XP-only event policy, uses a unique certificate ID as source, and has no production event registration. Disposable fixture tests passed the repository processor, repeat approval, source replay and zero coins/points. The production processor was inspected, not invoked. Hosted authentication and private classroom authorization remain release blockers.

## Canonical projection reconciliation follow-up

Read-only aggregate comparison: 4 Profile rich_points mismatches, 3 Avatar xp mismatches (all joined avatar rows), 1 user_levels xp_total versus ledger sum mismatch. Production has an enabled user_levels identity-sync trigger which assigns Profile and Avatar projections from canonical levels; the older processor also directly increments those projections. Production Profile-update trigger excludes numeric identity fields but not internal XP metadata; the historical candidate excludes XP metadata keys while keeping genuine user-facing changes rewardable. Selectively recover only the canonical processor and Profile-update guard in a development proposal; no production execution or historical balance backfill. Disposable fixture now uses exact current projection trigger function, candidate Profile guard, two avatars for the learner, preserved unrelated metadata and assertions for recursive rewards, genuine edits, duplicate replay and cross-account isolation. Hosted verification and remaining historical ledger reconciliation are required before release.

## Historical alias and mentorship lifecycle checkpoint

Read-only aggregate ledger query found two persisted user_avatar_loadouts sources with both avatar_save and avatar_saved awards; no dm_messages sources with both dm_sent and message_send. Do not delete or reverse either historical record automatically. Candidate processor already deduplicates these aliases prospectively. Certificate retrieval now restores its own submitted review's mentorship panel; assignment revocation or reassignment clears consent; messaging navigation rechecks server authorization. No production mutations.

Candidate classroom mapping: a reviewed DM video call can be operator-mapped to an assigned review. The existing v2 token authorization then additionally requires current mutual mentorship consent and exactly the two assigned participants. Ordinary verified DM calls retain their original rules. Revocation blocks future token issuance; already connected media requires separate server-side participant removal and client lifecycle work. No room provisioning, actual LiveKit session or production deployment is claimed.

## Classroom UI and room lifecycle candidate

The new client calls the existing private-call runtime after a verified review-to-call lookup, denies missing or rejected grants, and closes local media on withdrawal, identity/page change, or failed periodic authorization. The operator-only SQL proposal creates an exact-pair mapped call atomically on a reviewed thread, returns the same active call on replay, and retires calls when mutual consent is withdrawn. It persists an internal pending room cleanup record. A privileged LiveKit cleanup consumer, actual room provisioning transport verification, and server-side disconnection enforcement remain outstanding. No live call, room, balance, migration or financial record changed.

## Server classroom revocation candidate

Added restricted cleanup read/ack RPCs, an isolated worker consuming only stored retired room identities, and a real local LiveKit room deletion test with two connected browsers. Only successful deletion or confirmed not-found can acknowledge a record; failure leaves it pending. Worker has not been exposed as a public endpoint or scheduled in production. LiveKit documents that self-hosted removal does not invalidate cached tokens; complete replay prevention requires verified deployment policy (e.g. auto_create false with explicit room creation and protected server configuration, or verified Cloud revocation). No production setting changed. Existing public Live/DM token path remains intact.

The candidate now includes a POST-only server cleanup endpoint protected by a separate operator worker secret (unset means disabled), with no user-supplied room identifiers. The helper is outside the public API routing tree. Isolated LiveKit config disables auto_create and explicitly provisions the two test rooms; the actual deletion test also attempts cached-token replay and requires rejection. Production scheduling, worker credential configuration, and matching LiveKit replay-safe admission policy are not authorized or configured here. Existing application production room behavior is unchanged.

## Participant revocation delivery follow-up

Exact f3c796b browser evidence confirms 56/56, 28/28, 112/112, 784/784, real room deletion, both participant disconnections and cached-token rejection under isolated auto_create=false. Added an authenticated participant delivery endpoint which consumes only retired rooms from the supplied review and the verified user's historical call membership, using a service-only scoped RPC. The Academy invokes delivery only after withdrawal; failures leave durable cleanup records pending. No scheduler or production secret change. Added an explicit unexpired-token assertion before replay. Hosted authenticated test identity remains missing in development CI. Production media policy and deployment remain unverified.
