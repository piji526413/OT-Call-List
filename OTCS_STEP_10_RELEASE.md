# OTCS Step 10 · Version 8 release preparation

> Historical report. [Current Version 8 deployment plan](OTCS_FINAL_DEPLOYMENT_PLAN.md) — PJ waived the dedicated backup requirements for this release. Production remains on hold.

**Hold live release.** PJ confirmed all 13 employees inventoried in [Step 9](OTCS_STEP_9_PREFLIGHT.md) are test records. This supersedes the earlier unknown classification. Seven were active and six inactive, with four linked adjustments on one employee. [Cleanup and recovery procedure](release/v8/CLEANUP.md) requires protected archival, exact identity reconciliation and explicit future removal approval. No rows were changed.

## Candidate and execution order

The [approved plan](OTCS_V8_PRODUCTION_PLAN.md) remains in force. The 14 Pages inputs and 24 backend inputs still match the 21c5594 manifests. [Additional checksums](release/v8/additions.sha256) cover release-only files. Preserve the [existing Pages URL](https://piji526413.github.io/OT-Call-List/), existing supabase-config.js, Local 100 design, department icons and PIN. No staging files or data enter the package.

After approval and recovery rehearsal, reconcile the empty migration ledger against actual installed definitions. Do not run a blanket push. Freeze writes, recheck dependencies and apply the following reviewed files in order with stop-on-error and per-step verification.

1. [Regular OT](supabase/migrations/20261213000100_regular_ot.sql) adds scope, daily uniqueness, status, eligibility, CTA and invoker history. Require no active session or invalid dates.
2. [Current lists](supabase/migrations/20261213000200_current_lists.sql) adds protected boards and only fixed reference names.
3. [PIN format and explicit publication](supabase/migrations/20261214000100_staging_corrections.sql) requires the exact installed validator. Preserve the existing hash, lockout and revocation.
4. [Completion snapshots](supabase/migrations/20261215000100_completion_snapshots.sql) captures ranked employees atomically.
5. [Release permissions](supabase/migrations/20261215000200_release_permissions.sql) is a new, separately reviewable delta. It removes excess browser grants, asserts SELECT-only invoker history and adds a fixed status projection. Verify trusted function ownership, private schema isolation and effective grants. Recheck unexpected column grants and default privileges.

Stage all handlers under maintenance, verify contracts and credentials privately, then perform separately authorized cleanup and roster import before publishing Pages last. Follow the plan's rollback and sign-off gates. No approval is implied by this ordering.

## Edge Functions and authentication

[Offline builder](release/v8/prepare.mjs) verifies checksums and assembles the approved assets, all five SQL files, shared TLS driver and all 18 [function sources](supabase/functions). Use only the assembled [production gateway configuration](release/v8/config.toml). The frozen development configuration differs on admin-validate and lacks the new public route. The builder has no deployment step. Keep the generated directory private and outside Git. Existing production browser config stays in place.

- Reuse the 17 frozen production-oriented handlers. Deploy as a coordinated set only after approval. Login, validation, logout and PIN change retain custom session handling. Employee add/edit/remove, adjustments/history and job pick retain protected operations. Start, action, cancel, complete and protected status use the migrated call contracts. Holiday and assignment use the protected board routines. Verify production OT_AUTH_DB settings, hostname/CA trust, restricted role and CORS before release.
- New [ot-public-status](supabase/functions/ot-public-status/handler.ts) uses the restricted database connection without a service key. Exact Pages origin, POST/OPTIONS, no caching, fixed query and explicit three-field response. New York today, today's completion and any in-progress session include overnight recovery. Failures return unavailable. The public API key is not administrator authorization.
- Preserve JWT verification on admin-validate and the existing settings for the other 13 installed routes. Four new routes follow the approved public or custom-session contracts. The production builder adds a bearer header only to the validation request. Its public anon JWT satisfies the gateway format while the separate opaque body token still requires server-side hash, expiry and revocation validation. No administrator PIN change or new session mechanism.
- **Conditional compatibility.** For a future private build, supply only a verified provider-issued production public legacy anon JWT via OTCS_PUBLIC_ANON_JWT to `node release/v8/prepare.mjs <new-private-directory>`. The builder checks claims and expiry. Only the provider verifies signatures. Never supply a secret or service key. The generated header is browser-visible. No actual key was retrieved or packaged. Verify provider support and lifetime first. [Supabase migration guidance](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys) warns of legacy key retirement. Avoid adopting a short-lived dependency without a supported transition. If unavailable, block release pending an approved supported JWT issuer. Do not disable verification. Prove gateway acceptance, rejection of invalid signatures, and independent expired/revoked session denial in an isolated provider environment. Review the generated admin-auth.js delta and record final hashes before publication.

## Recovery options

Organization metadata showed **Free**. Step 9 WAL archiving does not establish an accessible restore point. The connector supplied no snapshot inventory. [Supabase backups](https://supabase.com/docs/guides/platform/backups) recommends off-site logical exports for Free. Managed daily backups start on paid plans. [Restore to a new project](https://supabase.com/docs/guides/platform/clone-project) requires a paid plan and physical backups. PITR requires additional eligible coverage. No upgrade, export, restore or backup purchase occurred.

For the current plan, arrange authorized encrypted logical exports of application schemas, private data, roles, grants, sequences and dependencies plus supported Auth recovery, storage objects, function sources, secrets escrow and Pages settings. Verify coverage of managed objects and same-project recovery. Rehearse on a network-isolated compatible PostgreSQL/Supabase environment with outbound jobs disabled. Compare checksums, constraints, totals, old-client access and recovery time before and after the candidate upgrade. If full recovery cannot be demonstrated, require provider assistance or approved managed coverage before cutover.

## Isolated evidence and open gates

| Check | Result |
|---|---|
| npm test and Chromium repeat | Passed PIN flow, daily controls, conflicting starts, history, CTA, holiday publication, four rollover modes and hosted routing |
| bash tests/integration.sh | Passed private-socket PostgreSQL concurrency, Edge call handlers, board and RLS checks |
| [Release database](tests/release-db.mjs) | Passed four migrations plus release delta on synthetic PGlite fixtures, excess grant correction, private function denial and date states |
| [Public endpoint](tests/release-status.ts) | Passed mocked projection, origin, preflight, invalid response and offline cases |
| [Package](tests/release-package.mjs) | Passed 18 routes, five migrations, 14 assets, rejected invalid key inputs, mocked validation and session clearing |
| Deno type checking | Passed all 18 entry points |

These are isolated checks. No live gateway, real backup, provider restore, employee cleanup, import, deployment, main merge or production authentication test was performed. Remaining gates include recovery proof, supported JWT credentials and hosted verification, release SQL and cleanup approval, actual roster approval, device coverage and PJ's explicit execution authorization.
