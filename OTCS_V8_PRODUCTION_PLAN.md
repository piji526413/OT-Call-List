# Local 100 Work Equipment Overtime Call System

> Historical report. [Current Version 8 deployment plan](OTCS_FINAL_DEPLOYMENT_PLAN.md) — PJ waived the dedicated backup requirements for this release. Production remains on hold.

## Version 8 production migration plan and acceptance record

**Staging passed. Production on hold.** PJ confirmed that the planned live staging checks passed. This closes the owner walkthrough pending in the [Version 8 report](OTCS_VERSION_8_VERIFICATION.md). PJ supplied an overall result without a device matrix or individual live observations. No production approval is implied. No production SQL, backup, roster processing, deployment or main merge was performed in this review.

### Acceptance and release freeze

Use only [21c559434c8ac525279a6b400cf3736a0804a886](https://github.com/piji526413/OT-Call-List/tree/21c559434c8ac525279a6b400cf3736a0804a886) on ot-call-integration as the accepted source. The next commit f399afa added only the verification report. The freeze uses the commit and SHA-256 manifests. A branch tip can move. From a clean archive of the pinned source, run `sha256sum -c` against each independently saved [Pages manifest](OTCS_V8_PAGES.sha256) and [backend manifest](OTCS_V8_BACKEND.sha256). Stop on any mismatch. Backend hashes identify reviewed inputs, including configuration, not a command to deploy them wholesale. Record production-specific changes in a separate reviewed release manifest and reapprove any behavior or visual change.

The [private staging site](https://otcs-staging-acceptance.funsquid8192.chatgpt.site) was accepted at Version 8, deployment appgdep_6b209c931c188191820e5b402220e1b5. Rebuilt Worker and hosting source 76ffb5b5b93286a9a4259a7e96143874e735106e both hash to `9ce8de0ce712f17666472552ab1d1a565cdca26ccc452e9fbf9006411744407f`. Only ot-ui.js changed in the Version 7 frontend package.

| Evidence | Result |
|---|---|
| PJ's live staging acceptance | Passed as reported by PJ |
| [Regression](tests/review/v8/regression.log) and [extra browser checks](tests/review/v8/browser-extra.log) | Passed eligible controls, PIN retry and dismissal, immediate or deferred single start, competing changes, recovery, cancellation, completion lock, four simulated midnight cases, history, staff, adjustments, boards, CTA and Tour Change |
| [Isolated integration](tests/review/v8/integration.log) | Passed database and handler tests including concurrent starts and completions |
| Release environment | Browser automation used intercepted APIs. Confirm physical iPhone and macOS Safari coverage with PJ or test on a restricted rehearsal site. No production acceptance has occurred. |

### Comparison and unresolved differences

GitHub Pages reports a successful build from main root at `0c3d9f2342ff3cc40fff4e5cc231f4c2d39679d7`. Keep [the production URL](https://piji526413.github.io/OT-Call-List/), repository, Pages source and production supabase-config.js unchanged. Direct homepage reads returned HTTP 403 from this workspace even on retry. Verify actual served bytes, paths and caches independently before release. The comparison below uses that build's source, current Edge management metadata and source, and the [previous production inspection](OTCS_STEP_6_REPORT.md). Database facts are historical until authorized reinspection.

| Area | Production to accepted target |
|---|---|
| Pages | Add Local-100-logo.png, boards.js, choices.js, ot-ui.js and ot.css. Replace index.html, admin-auth.js, admin-change-pin.js, admin-login.css, new-job-pick.js and ot-call.js. Retain employee-data.js, employee-admin.js and ot-hours-adjust.js unchanged. Preserve unrelated files. Never use index-backup.html as a rollback artifact. Check legacy entry points for stale write paths. |
| Schema | Four RLS tables employees, ot_sessions, ot_calls and ot_history. Missing call_scope, eligibility, status and board routines. Target adds holiday_catalog, holiday_ot and ot_assignment. Verify private adjustment, credential, lockout and session dependencies before migration. |
| RLS and grants | Earlier inspection found no direct anonymous or authenticated table writes, no anonymous private usage or execution and no backend superuser or RLS bypass. Production history view lacked security_invoker. Require invoker execution and underlying read grants. Compare exact live predicates to the target before proceeding. |
| Public read target | Active roster, completed sessions and their calls, history for active employees, reference holiday names, committed holiday lists only and unexpired assignments only. No draft, private credential, session token or direct client writes. Test both browser roles. |
| Authentication | Production PIN rotation expects four digits. Version 8 accepts 4–72 ASCII digits. Preserve hashes, current PIN verification, throttling, lockout, expiry, logout and revocation. The validation gateway alone requires JWT in production. Staging uses custom checks with gateway JWT off throughout. Retain production checks and prove compatibility with opaque administrator sessions. Never apply staging gateway defaults globally. |

#### Deployed Edge comparison

Version numbers are project-local. Compared deployed index.ts text directly. Differences include environment adaptations and do not alone establish behavioral differences. Review imports, runtime, permissions and secret references separately.

| Handler | Production version | Staging version | Source |
|---|---:|---:|---|
| admin-change-pin | 2 | 4 | Different entry |
| admin-login | 10 | 4 | Different entry |
| admin-logout | 1 | 3 | Different entry |
| admin-validate | 1 | 6 | Different entry |
| employee-add | 2 | 3 | Different entry |
| employee-edit | 2 | 3 | Different entry |
| employee-remove | 2 | 3 | Different entry |
| ot-adjustment-history | 1 | 3 | Different entry |
| ot-assignment | Absent | 2 | New |
| ot-call-action | 2 | 2 | Different entry |
| ot-call-cancel | 1 | 2 | Different entry |
| ot-call-complete | 1 | 2 | Different entry |
| ot-call-start | 1 | 2 | Different entry |
| ot-call-status | Absent | 2 | New |
| ot-holiday | Absent | 2 | New |
| ot-hours-adjust | 2 | 3 | Different entry |
| ot-new-job-pick | 2 | 4 | Different entry |
| ot-public-status | Absent | 1 | New |

### Execution sequence after explicit PJ authorization

1. **Approve scope and preflight.** PJ names a release operator and independent verifier, approves the window, outage limit, restore objective, roster source and fallback. Require zero lost business writes. Confirm the production project against the existing browser config and dashboard with two people. Use production-only credentials and explicit targets. Stop on a changed Pages build, Edge revision or manifest until reviewed. Keep the maintenance window clear of calls and New York midnight.
2. **Inspect before writing.** Once authorized, export production and staging schema definitions separately for comparison, including migration ledgers, types, column defaults, constraints, indexes, policies, grants, owners, triggers, view options, private routine signatures, search paths and extensions. Compare Auth providers, redirect allowlists, session lifetimes, signing configuration, gateway flags, CORS and secret references without copying values. Stop for drift, unexpected existing objects, missing dependencies, inconsistent dates, duplicate daily completions or snapshots, orphan links, invalid balances or seniorities. Resolve every difference in a reviewed delta. Never run a blind migration push.
3. **Rehearse and back up** using the procedure below. Prove the entire sequence and rollback on an isolated restore with external actions disabled. Use masked or synthetic fixtures only for workflow checks. Clear every security, roster and device gate. Freeze production writes at the server including old clients and scheduled writers. Verify no active or unfinished overnight call and no in-flight transactions. Defer if one exists. Take the final consistent recovery point and confirm it is usable before any change.
4. **Apply only missing reviewed migrations** in the order below. Use one migration runner with error-stop, bounded lock waits and a recorded ledger. Respect each file's own transaction boundaries. Validate and record each result before continuing. Abort on any failed assertion. Never rerun a partially applied series blindly.

| Order | Reviewed file | Required verification |
|---|---|---|
| 1 | [20261213000100_regular_ot.sql](supabase/migrations/20261213000100_regular_ot.sql) | Obtain exclusive lock only under maintenance. Confirm scope, eligibility, replacement start signature, status/actions, daily uniqueness, CTA exclusions and invoker history. Check prior rows and balances. |
| 2 | [20261213000200_current_lists.sql](supabase/migrations/20261213000200_current_lists.sql) | Create three RLS tables and board routines. Only the 11 fixed reference names from source are allowed. No selections, posted lists or assignment rows. |
| 3 | [20261214000100_staging_corrections.sql](supabase/migrations/20261214000100_staging_corrections.sql) | Review the installed change_admin_pin(text,text,text) body and exact validator first. Stop on mismatch. Confirm only the approved format rule changes, credentials remain intact and explicit pending/final publication works. |
| 4 | [20261215000100_completion_snapshots.sql](supabase/migrations/20261215000100_completion_snapshots.sql) | Verify atomic completion, awards only to eligible selections, exact snapshots for all active CI and Painter employees, no CTA balances or invented backfill. |

5. **Validate the database boundary.** Recheck role grants, RLS, private routine execution, definer ownership and fixed search paths after each file. Refresh the API schema cache and verify relationships and invoker reads. Compare counts, historical totals and credential integrity against backup before importing. Missing policy fixes require a separately reviewed migration.
6. **Install reviewed production handlers behind maintenance.** Prepare a production-specific ot-public-status first. The only supplied adapter is staging-only. Require the production project, server-only least privilege, no-store responses, only date and status booleans and no IDs or employee data. Verify TLS host and CA, restricted DB role, exact origin https://piji526413.github.io and preflight. Review the ten admin, employee, adjustment and job-pick handlers in the table as one compatible set. Retain proven equivalents or deploy reviewed replacements. Install status endpoints, the four regular call mutations together, then holiday and assignment. Verify all 18 contracts including body tokens, bearer tokens, gateway JWT, expiry, denial and foreign origins before exposing clients. Stop if validation requires weakening security.
7. **Import only the approved production roster** under the separate controls below. Verify reconciliation before publication.
8. **Publish last.** Require explicit main and live publication authorization. Prepare a minimal Pages-only diff from the verified production commit using the 14 manifest files and existing production configuration. Scan for staging URLs, test values, secrets and unexpected files. Exclude Worker, staging banner, test SQL, acceptance PIN issuer, adapters, test evidence and development tooling. Review relative paths at /OT-Call-List/. Treat the main update as a live deployment. Verify the successful build and fresh assets before lifting maintenance. Abort on mixed versions.
9. **Verify and reopen** only after the operator and PJ accept the immediate checks. Record hashes, build ID, migration ledger, backup reference, aggregate import results and exceptions privately. Monitor through first real completion and rollover.

### Backup and recovery procedure

- **Capture twice.** Take a protected rehearsal backup and repeat under the final write freeze. Record UTC and New York timestamps, database version, project identity, recovery position, snapshot ID, retention deadline and restore operator. Verify available PITR coverage or obtain a restorable full provider snapshot. Require a tested recovery path to the same project and URL.
- **Cover the whole system.** Supplement the provider backup with a consistent encrypted logical archive of public and private schemas, data, sequences, dependencies, migrations, roles and grants. Include linked inactive staff, sessions, calls, history, adjustments, private PIN hashes, locks and revocations. Verify managed Auth coverage using supported provider recovery. Inventory storage and separately copy object bytes if used. Capture all Edge sources and dependencies, versions, gateway flags, role mappings, environment names, Auth settings, jobs, network rules and vault version references. Confirm authorized access to original secret versions before proceeding. Archive the production Git tree, actual served assets, publishable config, Pages settings, domain and build ID.
- **Prove recovery.** Store encrypted copies in two restricted locations outside Git with separately held keys. Check SHA-256 digests, archive inventory and restore permissions. Restore to an isolated compatible environment without email, jobs or live endpoints. Compare object definitions, counts, balances by department, session states, snapshot uniqueness, sequence positions, grants, login controls and old application compatibility. Time the full rollback and document the latest safe abort time. Block release if coverage, checksums or timing fail.
- **Trigger rollback** for failed migration, unauthorized visibility, authentication failure, incorrect ranking, duplicate opportunity, data discrepancy, broken assets or outage deadline. Keep writes closed, halt rollout, preserve failed-state backups and logs, notify PJ and record the last successful step. Roll back any open transaction. If only Pages changed and the prior client is proven compatible, republish the exact previous artifact. Otherwise restore the pre-change production recovery point under the approved recovery procedure, then restore prior functions, vault bindings, gateway and Auth configuration, then the prior Pages tree using a reviewed revert. Keep the original project, URL and credentials. Never substitute staging or use a blanket down migration.
- **After reopening**, freeze again and preserve all intervening legitimate changes before recovery. Reconcile employee edits, balances, call IDs and dates, awards, snapshots, security events, revocations and board updates with PJ. Use a rehearsed forward repair or replay the approved delta exactly once on a restored copy before switching back. Never resurrect revoked sessions, lose a completed day or grant a second opportunity. If reconciliation is uncertain, stay closed. Recheck old build hashes, access boundaries, administrator access, totals, latest call and daily lock before PJ permits reopening.

### Employee import and data isolation

1. Accept a dated, signed owner roster over a restricted channel. Record its checksum and cutoff. A second reviewer verifies identities and opening balances against the authoritative source. No employee files, names, individual hours, backups or secrets in Git, Pages or logs. Never copy a staging database, dump, row, ID, session, test history, holiday list, assignment or credential. Use production-only connections during cutover.
2. Earlier inspection found seven active production rows of unknown origin and no active or completed sessions. Recount and reconcile active and inactive records and dependent history by stable owner ID mapped to production ID. Record keep, approved update, new or hold per identity. Stop on uncertainty. Names or zero hours cannot prove a test record. Require explicit separate approval to archive and deactivate any confirmed synthetic production IDs. Preserve linked records. No deletion, reseeding, job-pick reset or automatic overwrite.
3. Load only allowed fields into a private temporary validation table. Reject empty or over-limit trimmed employee_name, duplicate identities, ambiguous matches, missing values, unsafe integers and unknown departments. Require positive integral seniority_number unique among active staff within each department. Use explicit prep_booth_qualified booleans. Validate against installed constraints.

| Department | ci_ot_hours | painter_ot_hours | Prep booth |
|---|---:|---:|---|
| CI | Signed opening whole hours ≥ 0 | 0 | Explicit true or false |
| Painter | 0 | Signed opening whole hours ≥ 0 | false |
| CTA | 0 | 0 | false |

4. Rehearse a rollback-only import on the isolated restore. Compare per-row mappings, total and departmental counts, both hour sums, qualified count, unchanged existing balances and rank order against the signed reconciliation. Obtain PJ's explicit approval of any balance change and the final exception-free diff.
5. Recheck cutoff and lock affected rows in one transaction. Apply approved changes by mapped ID only, generating production IDs for new staff. Use a protected batch checksum and ID mapping to prevent duplicate replay. Abort on drift, unexpected writes or any control-total mismatch before commit. Verify zero changes to production history, calls, adjustments, credentials and boards. Reconcile after commit, remove temporary data and retain protected audit evidence per approved retention.

### Verification checklist

**Before reopening**

- [ ] Confirm the same URL, HTTPS, expected build and manifest bytes from a fresh browser and a cached client. Verify only production requests, no staging banner, broken assets, console errors or leaked private fields.
- [ ] Compare all five sections with Version 8 on desktop and mobile. Check Local 100 logo, department icons including the CTA hard-hat worker, colors, labels, horizontal scrolling and qualification asterisks.
- [ ] Confirm roster totals, hours, seniority ordering on ties, qualification flags, CTA exclusion from hours and ranking, and zero imported test data. Confirm boards contain only authorized production content.
- [ ] Validate public visibility, all 18 route contracts, API errors and logs. PJ verifies existing PIN login and logout without starting a call. Verify public controls against actual server state. On an eligible day show “OT Call: Not Started · Ready to start a call.” Only CALL is enabled. Do not consume a live opportunity for testing.

**Restricted rehearsal only, before release**

- [ ] Verify wrong PIN, dismissal and Escape never start a call. Correct PIN starts once, signed-in CALL starts immediately and standalone login never starts. Test competing stewards, failed status, expired or revoked sessions, lockout, PIN rotation, denied writes and origin restrictions.
- [ ] Check active recovery and fixed rankings. Only administrators can cancel or complete. Reject empty completion. Cancellation restores eligibility. Completion disables all three buttons and concurrent duplicate attempts fail. Verify P/S/C awards of eight hours, zero for N/C, untouched unselected staff, Tour Change and automatic reranking.
- [ ] Verify five latest completed regular dates newest first, gaps and fewer dates. Check exact CI and Painter snapshots, missing values as dashes, CTA action only and response colors. Test employee management, adjustments, audit history, reset, holiday draft privacy, pending/final publication, replacement, assignment expiry and public refresh.
- [ ] Simulate New York midnight for public, completed, overnight completion and overnight cancellation states. Preserve unfinished sessions and original dates. Verify renewed eligibility only when permitted and refreshed balances without manual reload.

**After reopening**

- [ ] Watch errors, latency, denied requests and stale clients. Observe the first authorized real call, reconcile awards and history, then verify the next New York rollover and next applicable assignment expiry. Record exceptions and PJ's final sign-off.

**Release decision** — Hold pending explicit PJ authorization, current schema and security comparison, a reviewed production status endpoint and compatible handlers, confirmed browser coverage, roster reconciliation, tested recovery and successful rehearsal. No automated release follows staging acceptance.
