# OTCS Step 6 — Final corrections, acceptance and production readiness

**Decision — Hold production.** [Owner-only staging Version 7](https://otcs-staging-acceptance.funsquid8192.chatgpt.site) deployed successfully. The hosted database workflow passed. The private website and the Supabase gateway were unreachable through the workspace HTTPS proxy, including the approved network retry (CONNECT 403). Shared Chrome reported ERR_TUNNEL_CONNECTION_FAILED. End-to-end hosted sign-in, direct browser/API connectivity, physical iPhone and macOS Safari acceptance remain open. No production writes, merge, real staff import, PIN changes or launch occurred.

## Release identity and verification

- Branch `ot-call-integration`. Version 6 baseline `4df59a3b731cc05d88c89a32ff62f24359ceaaee`. Deployed application source [c79a01449333e2083f636a8a330bd680c3e8c72e](https://github.com/piji526413/OT-Call-List/commit/c79a01449333e2083f636a8a330bd680c3e8c72e). Evidence commit `a087b5dd202da6d5fb12e9ed3fe78679564765f5`. [Current branch head](https://github.com/piji526413/OT-Call-List/commits/ot-call-integration/) also contains evidence and this report.
- Sites deployment `appgdep_6b2098b89d4881919099a3bc5cccbbd5` succeeded. Version metadata references the separate hosting commit `d5464cf4ed477963daaafec864d5d0883dd50d91`. Owner-only audience retained. The generated Worker matched that checkout byte for byte after deployment. SHA-256 `1171b5192d635f808c12d8747d7cca8739bfa12648fbdbef38d003ac39b4648b`. The platform archive could not be downloaded for independent comparison with the served response.
- Staging function body matched the new migration by MD5 `c913e993659829741b89e6af6bf2fa9f`. Only the completion routine changed in staging. No changes to security grants, PIN, hosted Edge handlers or site configuration.
- GitHub Pages production at [the existing URL](https://piji526413.github.io/OT-Call-List/) serves the root of GitHub main, unchanged at `0c3d9f2342ff3cc40fff4e5cc231f4c2d39679d7`. Preserve the repository name, Pages source, path and origin.

## Corrections

1. History uses centered, compact green headers. Each actual date spans Hours and Action for CI and Painters. CTA shows Action only with the hard-hat worker icon. Only employee response cells receive green P, blue S and red C. N/C and unselected responses are blank. Seniority, qualified-name asterisks, legend and mobile horizontal scroll remain. Five- and three-date views are captured below.
2. Publish Pending disables immediately and displays “Publishing…”. A backend response must confirm publication, Pending state, revision and timestamp before green success appears. The saved list displays an amber badge and New York update time. Finalization remains available. Editing enables republication. Failures retain choices and show red retry feedback. A new unpublished list has no published badge.
3. Signed-out Call is disabled with a login explanation. Administration login alone starts nothing. Call becomes available on an unused New York date. Authorized active calls enable Cancel and Complete Call and reject empty completion. Completion locks all three controls for the day. Recovery after reauthentication remains available.
4. Completion applies hours only to selected eligible workers, then snapshots every active CI and Painter in the same transaction. A conflict aborts instead of overwriting a past balance. The UI requires an exact dated snapshot. A dash means the evidence is missing. No speculative carry-forward or historical backfill. Existing staging had one completed date, four ranked snapshots and no missing active ranked staff for that date. Historic staff who have since left cannot be inferred from an active roster. Production had no completed regular dates or snapshots at inspection.

## Executed acceptance evidence

[Automated results](tests/review/step6/run1.log) · [Native PostgreSQL integration](tests/review/step6/integration1.log) · [TLS](tests/review/step6/tls.log) · [Syntax and type checks](tests/review/step6/syntax.log)

| Area | Actual evidence |
|---|---|
| Regular calls | Database and Chromium suites passed. Combined initiation, department eligibility, edit/clear, cancellation and restart, rejection of empty calls and duplicate completions, signed-out restrictions, active recovery, status failure, T/C defaults and green indicators. P/S/C gave eight hours, N/C zero. Unselected employees retained their balances and received no offer. CTA had no ranked snapshot. |
| Accuracy | Disposable schema used three nonconsecutive calls, CI then Painter then CI. Ordered snapshots for two CIs were 16 → 0 → 7 and 0 → 0 → 8. Painters recorded 16 → 20 → 20 and 0 → 8 → 8. New Job Pick, manual adjustments, other-department calls and unselected days left earlier values intact. |
| Rollover | All four clock-controlled modes passed at 23:59:59 → 00:00:00 New York time. Completed and public views cleared stale responses and dots, reloaded balances and sorted by hours then seniority. Public Call remained disabled. Unfinished calls survived refresh and authentication. Finish kept the original date, Cancel discarded pending state. Both released the new day. This was a simulated transition. |
| History | Chromium verified 01/04/26, 01/03/26, 01/02/26, 01/01/26 and 12/22/25, newest first, plus the three-date subset, exact snapshots and missing values. These dates are synthetic fixtures. |
| Holidays | Eleven names, observed date, failed publication, retry, timestamp conversion, duplicate guard, public view after reload, further edits, finalization, return to Pending, replacement and anonymous write denial passed across browser and database suites. |
| Assignments | Publication, plain-text rendering, overwrite, multiline content, clear, calculated New York midnight, expired-message filtering and simulated browser expiry passed. |
| Administration | Synthetic login/logout, invalid PIN, lockout predicate, credential checks, session revocation, Change PIN, employee add/edit/deactivate, seniority conflict and reuse, adjustment calculation, negative rejection, pagination, active-call reset refusal, isolated department reset and confirmation cancellation passed across fixture suites. No owner PIN was entered. |
| Security and delivery | PostgreSQL 17.12 and Deno checked concurrent starts/completions, unauthorized requests and RLS. Local TLS 1.3 succeeded and rejected an untrusted CA and incorrect hostname. JS syntax and Deno type checks passed. Preview routing, duplicate IDs, branding, logo and widths 320–1280 passed. |
| Hosted staging SQL | After verifying only synthetic staff, a rollback-only CI session with one Pay and T/C offer ran through the deployed completion routine. Anonymous read returned one completion, one offer and four snapshots with update privilege false. Follow-up found zero test sessions, actions and snapshots. A separate rolled-back holiday visibility check returned one Pending list, eleven holidays and no anonymous write grant. A fresh anonymous read saw one Pending list, five employees, one prior completed date, four snapshots and one visible assignment. SQL tests used a seeded transaction, not a user login. Sequence numbers may have advanced. |

[Hosted aggregate evidence](tests/review/step6/hosted.log). The additional Docker gateway rehearsal initially failed because Kong could not read its local configuration ([failure](tests/review/step6/gateway1.log)). The harness now mounts a readable disposable copy. The [rerun passed](tests/review/step6/gateway2.log) with Kong, PostgREST and Deno, including Pending visibility, Final publication, unauthorized calls, assignment publication and clearing.

The hosted UI attempt failed before the page loaded. No live browser screenshots were obtainable. The gallery uses the actual generated Worker with intercepted synthetic APIs, Chromium 156, desktop width 1280 and phone width 390. It covers all five sections. The simulated failure screen is a successful negative test. No claim of physical Safari coverage is made.

## Production runbook — approval required before execution

### Inspection and differences

Read-only inspection found seven active production employees of unverified provenance, zero active sessions, zero completed sessions, no null session dates, duplicate completed dates, duplicate active departmental seniorities or violations of the inspected department, positive seniority, negative balance and qualification checks. Treat all seven as protected until the owner reconciles them. No names, credentials or individual production balances were exported.

Production has four public application tables with RLS, staging seven. No direct insert/update/delete grants for anonymous or authenticated users on the production tables were found. Anonymous users lack private-schema usage and private routine execution. The backend role has neither superuser nor RLS bypass. The production history view lacks the staging invoker setting. Production lacks call_scope and the new call status, eligibility and board routines. PIN rotation still checks exactly four digits. The production validator gateway has JWT verification enabled while staging uses custom sessions on all 18 handlers. The other 13 production gateways report JWT verification off. Do not copy gateway settings blindly. Production credentials, TLS trust, deployed handler parity and end-to-end login still need release-environment verification.

### Ordered release plan

1. Obtain written launch and separate staff import authorization. Rehearse in a fresh restricted restore. Freeze writes and scheduled jobs, require zero active calls, repeat counts, constraints, timezone, grants and uniqueness checks. Stop on drift or unexpected identities.
2. **Backup before migration.** Confirm a recoverable Supabase snapshot/PITR point and record UTC time. Using a secure direct connection and compatible PostgreSQL tools, take an encrypted custom-format pg_dump of public and ot_private including data, sequences, functions, policies and grants. Capture role definitions without passwords, extension versions, secret references, gateway flags, Edge versions, CORS, Pages configuration and previous frontend artifact. Keep credentials, PIN hashes, sessions and backups outside Git. Verify checksums, pg_restore catalog, then restore to a separate restricted project and compare counts, ownership, grants, constraints and representative reads. Do not proceed on an untested restore.
3. **Migration inventory.** Review and apply [regular OT](supabase/migrations/20261213000100_regular_ot.sql) first for scope, uniqueness, eligibility, status, call actions and invoker history. Then [current lists](supabase/migrations/20261213000200_current_lists.sql) for catalog, holiday/assignment storage and policies. Review [PIN and explicit publication](supabase/migrations/20261214000100_staging_corrections.sql) against the installed PIN routine before applying. Preserve existing PIN and revocation rules. Finally apply [completion snapshots](supabase/migrations/20261215000100_completion_snapshots.sql). Check function ownership, search paths, exact signatures, table RLS, view grants and PostgREST relationship cache after each. Never install tests/hosted bootstrap SQL, test adapters or acceptance PIN issuer in production.
4. **Edge inventory.** Update ot-call-start, ot-call-action, ot-call-status, ot-call-complete and ot-call-cancel together. Add ot-holiday, ot-assignment and a production-specific ot-public-status. The last is currently staging-only. Replace the staging URL and allowed origin, restrict output to day and status booleans and keep privileged credentials server-side. Review and synchronize admin-login, admin-validate, admin-logout, admin-change-pin, employee-add, employee-edit, employee-remove, ot-hours-adjust, ot-adjustment-history and ot-new-job-pick. Confirm administrator PIN handling, current PIN checks, lockout, expiry, logout and revocation. Use production-only secret references, restricted database login, verified TLS hostname/CA and exact GitHub Pages origin. Test preflight, body tokens, opaque bearer paths, failure on unauthorized requests, expired sessions and foreign origins. Resolve admin-validate gateway compatibility without weakening authentication.
5. **Reconcile staff.** Require an owner-signed ID manifest and independent cross-check of department, staff source and linked history. Names or zero hours alone never prove synthetic status. Quarantine ambiguous rows. Only with specific cleanup approval, archive and deactivate confirmed synthetic IDs through supported controls, retaining dependent history. Never truncate, reseed, bulk reset or delete actual employees. Maintain a reversible ID mapping.
6. **Import after separate approval.** Load approved roster into an access-controlled temporary validation table. Check trimmed names against live limits, CI/Painter/CTA only, positive integral seniority unique per active department, no duplicate identities, explicit boolean prep qualification for CI only and false elsewhere. Require approved nonnegative integer starting hours in the correct field, zero in the other field and zero for both CTA fields. Compare counts and departmental totals to signed inputs. Resolve all seven existing records explicitly. Dry-run the transaction and compare exceptions, ranks and tie breaks. Apply a reviewed idempotent mapping in one transaction with audit totals, stopping on any mismatch. Keep files and staging credentials out of Pages and Git.
7. **Publish after sign-off.** Build the static Pages release with its existing production publishable configuration and relative paths including choices.js. Exclude staging banners, private Worker, fixtures, secrets and test tools. Verify no staging references in runtime assets. Publish the approved commit to the existing Pages source only after backend checks and owner authorization. Preserve the URL and refresh cached assets.
8. **Post-release gates.** Verify all five sections, logo, icon, colors, mobile scroll, history values and counts, signed-out controls, protected writes, login/logout, status, ranking and public boards from a fresh client. Check logs, RLS, network errors and preflight. Confirm physical iPhone and macOS Safari. Use a rehearsal clone for destructive tests, PIN changes and synthetic completions. Do not consume a production daily opportunity for a smoke test. Monitor the first authorized call, next New York midnight and assignment expiration with the owner. Reconcile totals before closing the window.

### Rollback

On a mismatch freeze writes, record the incident time and preserve new data. Roll back an open transaction immediately. For frontend-only faults republish the previously verified Pages artifact at the same URL when API-compatible. Otherwise restore the matching prior Edge versions, gateway settings, frontend and database routines as a coordinated release. Restore the verified backup or PITR point in isolation, reconcile post-cutover writes including completed calls, adjustments and snapshots with owner review, then authorize cutback. Do not replay completion twice, overwrite new history or restore revoked sessions. Recheck constraints, sequences, role boundaries, authentication, staff counts, balances and all five pages before reopening.

**Open gates:** hosted owner-session walkthrough, physical Safari, production status handler adaptation, security and rollback rehearsal, roster classification, import approval and explicit production authorization. No production action is authorized by this document.

## Acceptance screenshots

| Screen | Desktop | Mobile layout |
|---|---|---|
| Active | [1280 px](tests/review/step6/1280-active.png) | [390 px](tests/review/step6/390-active.png) |
| Add | [1280 px](tests/review/step6/1280-add.png) | [390 px](tests/review/step6/390-add.png) |
| Adjust Confirm | [1280 px](tests/review/step6/1280-adjust-confirm.png) | [390 px](tests/review/step6/390-adjust-confirm.png) |
| Adjust | [1280 px](tests/review/step6/1280-adjust.png) | [390 px](tests/review/step6/390-adjust.png) |
| Assignment | [1280 px](tests/review/step6/1280-assignment.png) | [390 px](tests/review/step6/390-assignment.png) |
| Administrator Login | [1280 px](tests/review/step6/1280-call-login.png) | [390 px](tests/review/step6/390-call-login.png) |
| Call | [1280 px](tests/review/step6/1280-call.png) | [390 px](tests/review/step6/390-call.png) |
| Cancel Confirm | [1280 px](tests/review/step6/1280-cancel-confirm.png) | [390 px](tests/review/step6/390-cancel-confirm.png) |
| Dashboard | [1280 px](tests/review/step6/1280-dashboard.png) | [390 px](tests/review/step6/390-dashboard.png) |
| Dropdown | [1280 px](tests/review/step6/1280-dropdown.png) | [390 px](tests/review/step6/390-dropdown.png) |
| Edit | [1280 px](tests/review/step6/1280-edit.png) | [390 px](tests/review/step6/390-edit.png) |
| Employees | [1280 px](tests/review/step6/1280-employees.png) | [390 px](tests/review/step6/390-employees.png) |
| History Three | [1280 px](tests/review/step6/1280-history-three.png) | [390 px](tests/review/step6/390-history-three.png) |
| History | [1280 px](tests/review/step6/1280-history.png) | [390 px](tests/review/step6/390-history.png) |
| Holiday Error | [1280 px](tests/review/step6/1280-holiday-error.png) | [390 px](tests/review/step6/390-holiday-error.png) |
| Holiday Public | [1280 px](tests/review/step6/1280-holiday-public.png) | [390 px](tests/review/step6/390-holiday-public.png) |
| Holiday | [1280 px](tests/review/step6/1280-holiday.png) | [390 px](tests/review/step6/390-holiday.png) |
| Invalid PIN | [1280 px](tests/review/step6/1280-invalid-pin.png) | [390 px](tests/review/step6/390-invalid-pin.png) |
| Job Pick | [1280 px](tests/review/step6/1280-job-pick.png) | [390 px](tests/review/step6/390-job-pick.png) |
| Login | [1280 px](tests/review/step6/1280-login.png) | [390 px](tests/review/step6/390-login.png) |
| Pending | [1280 px](tests/review/step6/1280-pending.png) | [390 px](tests/review/step6/390-pending.png) |
| PIN Confirm | [1280 px](tests/review/step6/1280-pin-confirm.png) | [390 px](tests/review/step6/390-pin-confirm.png) |
| PIN | [1280 px](tests/review/step6/1280-pin.png) | [390 px](tests/review/step6/390-pin.png) |
| Public Pending After Refresh | [1280 px](tests/review/step6/1280-public-pending.png) | [390 px](tests/review/step6/390-public-pending.png) |
| Ready | [1280 px](tests/review/step6/1280-ready.png) | [390 px](tests/review/step6/390-ready.png) |
| Remove | [1280 px](tests/review/step6/1280-remove.png) | [390 px](tests/review/step6/390-remove.png) |
| Reset | [1280 px](tests/review/step6/1280-reset.png) | [390 px](tests/review/step6/390-reset.png) |
| Signed Out | [1280 px](tests/review/step6/1280-signed-out.png) | [390 px](tests/review/step6/390-signed-out.png) |
