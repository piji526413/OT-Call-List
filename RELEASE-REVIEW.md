# OTCS pre-production review · 2026-12-13

> Historical report. [Current Version 8 deployment plan](OTCS_FINAL_DEPLOYMENT_PLAN.md) — PJ waived the dedicated backup requirements for this release. Production remains on hold.

See the [December 14 security checkpoint](tests/hosted/SECURITY.md) for the updated admin implementation, gateway findings and private acceptance preview.

**Decision — hold production.** The migration and application logic passed isolated replay. The production authentication gateway, legacy database transport and physical iPhone path require further verification. No production change, data import, merge or launch has been authorized.

## Read-only parity review

Inspected original PostgreSQL definitions, constraints, indexes, grants, RLS, ten deployed administrative Edge sources and gateway settings. No production row or secret values were copied. The original administrator code remains authoritative. Never deploy tests/hosted, its SQL or the local test fixtures to production.

| Area | Original | Staging and consequence |
|---|---|---|
| Login v10 | Four-digit PIN, bcrypt, one active credential, failed attempt window, hashed random token, eight-hour expiration | Same browser shape. Singleton credential and failure counter with timed lockout differ from the original rolling five failures in fifteen minutes. |
| Validate v1, logout v1, change PIN v2 | Token in JSON. Revocation timestamps and PIN rotation invalidate sessions. Original validate has gateway JWT verification enabled. | Custom administrator token validated in SQL. Staging deletes sessions and disables gateway JWT checks on these handlers. Staging success does not establish production gateway compatibility. |
| Employee add/edit/remove v2 | Bearer token. Active department/seniority uniqueness, positive seniority and 150-character name checks. Remove deactivates staff. | Staging uses a 120-character table limit and broader active-call restrictions. Original add/edit do not share all the staging lockouts. |
| Hours v2, history v1, New Job Pick v2 | Bearer token. Adjustment ledger enforces department, nonzero delta, nonnegative totals and arithmetic. History pages contain 20 entries. Reset rechecks PIN and clears the selected department's adjustments. | The synthetic ledger has fewer constraints and stores a name snapshot. It cannot demonstrate full production auditing semantics. |
| Privileges | Non-superuser ot_auth_backend without BYPASSRLS. Private RLS permits scoped credential/session reads and attempt/session inserts. Public browser roles lack private schema usage and employee writes. | Staging begins with its own injected database URL and switches role inside each transaction. It exposes a smaller admin dispatcher rather than the original individual functions. |
| Transport | All ten original administrator handlers use postgres.js ssl require. In 3.4.7 this disables peer certificate verification. | Development OT handlers require certificate verification, one DNS hostname and an optional trusted PEM CA. Staging uses a separate connection adapter. |

## Verification evidence

- In a disposable PostgreSQL 17.11 database, rebuilt the inspected schema definitions, roles, policies, constraints, triggers and original administrator SQL with synthetic records. Replayed the regular and current-list migrations in order, including a replay with the original history view present. Verified view read grants, denied anonymous completion, backend action and employee function access. Neither migration replaces the original administrative routines.
- Served the original administrator handler bodies locally with the runtime entry hook adapted for local routing, PostgREST 12.2.3, Deno and development OT handlers. Tested login/validation, employee create/edit/remove, adjustments and history, reset, PIN change, re-login and logout. Tested CI cancellation, combined completion, T/C, N/C, CTA, refresh recovery, history, holiday save/commit/edit/recommit and assignment publication. Browser runs passed at desktop and 320, 375, 390 and 430 CSS pixels with Chromium touch emulation. No page-wide overflow in the measured views. Navigation, fields and touch targets were enlarged for phones. This local route did not reproduce Supabase gateway JWT enforcement.
- A synthetic TLS server negotiated TLS 1.3 as ot_auth_backend. An untrusted CA and mismatched DNS name were rejected. A raw IP with a trusted CA skipped hostname matching in the driver. The development client now rejects IP literals and invalid host strings before connecting. Existing production transport has not been changed. No actual production connection secrets were read.
- Database, Chromium, native concurrent integration, isolated Kong/PostgREST/Deno, staging preview checks, Deno lint/type checks and npm audit passed. The title, H1 and footer use Local 100 Work Equipment Overtime Call System (OTCS).
- Direct hosted access failed with proxy CONNECT 403 and Chromium tunnel failure. WebKit could not complete a run here. Previous hosted HTTP tests used the staging-only administrative implementation. Follow [manual preview instructions](tests/hosted/MANUAL.md) for the outstanding hosted browser and iPhone Safari tests. No physical-device, direct hosted browser or live production login pass is claimed.

## Release gates

1. Reproduce the original admin-validate JWT setting on an isolated gateway. The browser sends a publishable apikey and a custom token in the body, without an Authorization JWT. Supabase documents [JWT validation behavior](https://supabase.com/docs/guides/functions/auth-headers). Validate a secure gateway configuration with the existing server-side session checks, including unauthorized and expired requests. Obtain explicit authorization before changing any production configuration.
2. Harden the original administrator handlers' TLS configuration in a separately reviewed change preserving their business logic. Verify the intended DNS name, CA chain and restricted database role from a hosted runtime. Keep credentials exclusively in the project secret manager. Never put the database password, CA contents, service key, PIN or bearer token in a frontend build, commit, screenshot or log. Confirm failure for an untrusted certificate and wrong hostname.
3. Complete the manual checklist on hosted staging, including a real iPhone and direct browser CORS from an approved isolated test origin. Verify midnight expiry, duplicate prevention and the production-style admin contracts. Do not repoint the public website. Obtain separate approval for production release and any actual employee import.

## Deployment sequence after explicit approval

1. Record the exact reviewed commit, website artifact, gateway configuration, previous Edge versions, schema definitions and grants. Take an encrypted recoverable backup and verify a restore offline. Check missing or duplicate session dates, dependent objects and active sessions. Stop on any conflict. Keep regular and admin writes paused throughout cutover.
2. Apply only the two reviewed migrations in order, first 20261213000100_regular_ot.sql then 20261213000200_current_lists.sql. Do not install the staging baseline. Check RLS, grants, invoker view, eleven holidays, indexes and original administrative signatures. The start signature now requires scope.
3. Deploy the seven development endpoints with their shared module and reviewed per-function authentication configuration. Keep the original ten administrative functions. Confirm connection and authorization gates independently. Never run the old start client against the new database.
4. Publish the matching frontend to the existing URL only after launch approval. Check static assets, public visibility, administrator access and mobile rendering. Avoid synthetic production writes or consuming a real OT date. Resume writes only after confirmation. Monitor errors, locks, duplicates, visibility and totals.

## Rollback

Before commit, roll back the failed transaction. After any committed step, pause writes and preserve new records and diagnostics. If only a compatible frontend changed, restore its last reviewed artifact. For incompatible schema or API changes, restore the matching database routines, indexes, constraints, views, grants, gateway configuration, Edge versions and frontend together from the verified pre-release package. Preserve new CTA records, selected hours, holiday state and messages separately for reconciliation. Never blindly drop the new tables, apply a staging bootstrap or restore over later employee activity. If writes occurred, reconcile against the backup in isolation and obtain approval for a data recovery decision. Verify hours, history, authentication and visibility before reopening.
