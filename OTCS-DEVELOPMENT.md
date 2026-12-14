# Local 100 Work Equipment Overtime Call System (OTCS)

See the [December 14 security checkpoint](tests/hosted/SECURITY.md) for the updated admin implementation, gateway findings and private acceptance preview.

Development snapshot for `ot-call-integration` at base `06a2122`, December 13, 2026. The website URL and existing administrative endpoints are unchanged. No deployment or production writes.

## Implementation

1. `supabase/migrations/20261213000100_regular_ot.sql` targets the existing OTCS schema, not a blank database. The start function serializes requests and fixes the date in America/New_York. Completion locks the session, rejects an empty call, rechecks staff eligibility and updates only selected employees. A partial unique index covers all completed sessions collectively. Existing regular calls retain their dates and unknown historical scopes. New Job Pick and adjustments do not create regular sessions.
2. `supabase/functions` contains start, action, cancel, complete and status handlers with a shared POST implementation. The approved site origin is unchanged. These use the existing custom administrator bearer token, SHA-256 digest, private validation functions and OT_AUTH_DB_* connection settings. Gateway JWT validation is disabled for these five functions because the administrator token is not a Supabase JWT. The server must validate every token. No secret values are in the source.
3. `ot-call.js`, `ot-ui.js`, `ot.css`, `index.html` and the logout event in `admin-auth.js` connect the controls. CTA stays separate at the bottom, unranked and eligible in every scope. New CTA actions use job_type CTA and zero hours. No CTA hours or snapshots are written. A P/S/C action for CI or Painter adds eight hours. Explicit N/C consumes one opportunity and adds zero. Clearing deletes a pending action. Cancellation discards the unfinished session. Neither consumes the date. T/C starts off and is enabled for a selected action. The latest completed call shows green T/C indicators until another call begins.
4. History reads completed sessions and their actions through existing RLS. Set HISTORY_DATES in `ot-ui.js` to change the default of three. The hours column shows current hours. P/S/C cells show recorded responses by original date. N/C and unselected cells stay blank. The SQL history view uses invoker rights and original dates. Previously recorded history is retained.
5. Tests use only synthetic data. The administrator token remains in memory. A full refresh requires administrator sign-in again, then restores the active session and saved responses. Reconnection with a valid login restores work automatically. Status failure disables writes and offers retry. Unsaved changes are never replayed automatically.

## Production read-only findings

Supabase plugin project zlwjqgdleetuliyroevp. Aggregate checks found zero null dates, zero active sessions, no duplicate completed dates and zero completed sessions whose New York completion date differed from their original date. The four public tables have RLS enabled. The private schema denies usage to anon and authenticated. The backend login is neither superuser nor BYPASSRLS. The existing history view was owner-executed and readable by both browser roles. The draft changes it to security_invoker. No employee rows were requested.

## Reproducible checks

- Run `npm ci --ignore-scripts` and `npm test` with Node and Chromium available. Override CHROMIUM if needed. The in-memory PGlite suite checks authorization, RLS, action edits, N/C, inactive staff, all scopes including CTA, unchanged employee and snapshot row versions, cancellation, empty calls, simulated midnight, duplicates and hour totals. Chromium intercepts all requests, substitutes synthetic configuration and checks login/logout, disabled controls, T/C, recovery, errors, date order and colors.
- With Deno 2 and PostgreSQL 17 tools on PATH as a non-root user, run `bash tests/integration.sh`. It creates a fresh private temporary cluster with TCP disabled. It stops the cluster on exit and leaves its synthetic data and logs in the temporary directory. Never load tests/fixture.sql into an existing project. The test injects a Unix socket connection into the real handlers and replaces administrator validation with a synthetic digest check. Two simultaneous starts and two simultaneous completions must each produce exactly one success and one conflict.
- Run `deno check --node-modules-dir=none --no-lock tests/integration.ts supabase/functions/ot-call-*/index.ts` and `deno lint supabase/functions tests/integration.ts`.

All three test suites passed locally, including native PostgreSQL 17.11. No live Supabase gateway, PostgREST embedding, production credentials, real administrator mutations or website launch were exercised. Synthetic fixtures model the relevant existing functions and policies only.

## Remaining release work

Repeat the read-only compatibility checks before release. The migration refuses active sessions, null dates and duplicate completed dates. Validate against a separate Supabase staging copy with synthetic data, including the real admin login, role grants, PostgREST response shape, TLS, gateway CORS, refresh and existing employee administration, PIN, adjustments and New Job Pick workflows. Confirm external consumers support the CTA job type. Preserve a recovery snapshot and prior function definitions before any approved rollout. Coordinate migration, all five handlers and frontend together because the start function now requires a scope. Do not run a legacy start handler against the upgraded database. No production changes, employee import, merge or launch are authorized by this work.

Security review: The driver option require disables certificate checks. The checkpoint enforces certificate and hostname validation. If staging uses a private CA, configure OT_AUTH_DB_CA with the trusted PEM certificate before testing. Never disable verification.

## Phases 323 and 324

The regular OT checkpoint was pushed to ot-call-integration at cf67a8681d94c934a8af09bd4ba3e1ed5aee4f47. Remote main was 0c3d9f2342ff3cc40fff4e5cc231f4c2d39679d7 before and after the push. No production actions were taken.

The following work is separate from that checkpoint.

- Apply the current-lists migration only in an approved isolated environment. The migration seeds exactly eleven corporate holidays in calendar order. Columbus Day, Employee Birthday and Personal Day are excluded. Choose the corporate holiday and supply the applicable observed work date. The system retains that date under the original holiday slot without automatically shifting it or creating another entry. The catalog and picker are checked against tests/holidays.json.

  New Year's Day, Martin Luther King Jr. Day, Presidents' Day, Memorial Day, Juneteenth, Independence Day, Labor Day, Veterans Day, Thanksgiving Day, Black Friday, Christmas Day.
- The Holiday OT tab loads all active employees including CTA. Blank selections are omitted. Save draft persists changes. Commit publishes the list. Editing immediately withdraws it until recommitted. Starting a replacement discards the previous list. Revisions reject stale overwrites. A new draft or published list receives a server timestamp displayed in New York time. The holiday function never writes employee records, regular hours or regular OT history.
- The OT Job Assignment tab displays plain text, up to 4,000 characters. Publishing overwrites the singleton. Clearing deletes it. PostgreSQL computes the next New York midnight from server time and RLS hides expired text. The browser also clears the display on a timer and refreshes on visibility changes and every 30 seconds. The last expired value may remain inaccessible to the public until overwritten or cleared. Neither feature maintains an application history table. Ordinary database backup retention is unchanged.
- Both endpoints use server-validated administrator sessions. The approved OT Job Assignment workflow uses the existing administrator login for publishing, editing, overwriting and clearing messages. No separate steward login is required. No client-side role flag is trusted. Public readers cannot write, access pending holiday lists or retrieve expired assignments through the table policies.
- Updated tests pass in isolated Chromium and PostgreSQL 17.11 using the two new Edge handlers, along with the regular OT regression suite. Tested invalid and stale writes, unpublished rows, P/S-only choices, replacement, employee invariance, unauthorized requests, text rendering, overwrite, expiry and clear. Browser traffic uses test fixtures. Hosted Supabase gateway, TLS, production authentication and real PostgREST are outside these tests.

### Staging assessment

The connected organization uses Free. Supabase grants two free projects across qualifying organizations. One project was visible. On December 13, 2026 the Supabase cost tool quoted $0 per month for another project in the existing organization. A quote does not reserve capacity. Confirm the free allocation again before provisioning. A second free project would allow gateway and API verification with independent synthetic data and credentials. Docker is available for a local CLI stack without hosted charges. Paid branching requires a paid plan. Pro starts at $25/month plus default Micro branch compute from $0.01344/hour (about $9.81 for 730 hours) and other applicable usage. Pricing sources are [billing](https://supabase.com/docs/guides/platform/billing-on-supabase) and [branch usage](https://supabase.com/docs/guides/platform/manage-your-usage/branching). No hosted staging resource was provisioned. A fresh project needs the baseline schema, roles, authentication functions and policies before these incremental migrations. Never use the synthetic test validator for a hosted project.

### Isolated HTTP regression

Run `bash tests/staging/run.sh` with Docker Compose v2, Bash 4+ and Deno 2. The test downloads dependencies, then runs a disposable PostgreSQL cluster, PostgREST, Kong and the holiday and assignment Deno handlers on a shared loopback network with no external network interface or published ports. Its local-only authentication fixture and gateway key must never be deployed. The script removes the stack on exit.

The HTTP suite passed with three synthetic employees. It covers missing API keys, unauthorized writes, catalog reads, an observed Independence Day work date, unpublished drafts, publication, assignment writes, public reads and clearing. PostgreSQL integration also checks rejected changes with invalid sessions, stale updates, expiration, employee invariance and concurrent requests. Chromium checks administrator login, logout, PIN change, employee management, adjustments and New Job Pick client requests with intercepted responses. Full administrator backend behavior, TLS and hosted Supabase routing still need a separately approved project with real authentication code and synthetic records.

## Final verification follow-up

See [pre-production review and rollback plan](RELEASE-REVIEW.md) and the [staging-only browser guide](tests/hosted/MANUAL.md). These supersede the earlier staging assessment. The hosted staging project exists. Production release remains on hold.

## December 13–14 recovery checkpoint

Baseline 6461d72. The original port 3000 preview and four proposed Git revisions were unavailable. The owner supplied two green desktop references. Adapted their green masthead, mint department tables, icon navigation and bottom call controls to the approved title, existing logo, five pages, separate T/C and unranked CTA. Retained the eleven holidays and existing admin-only employee management. Removed duplicate hidden retry buttons. No production configuration or migrations changed.

The private staging generator now supplies only a browser-safe staging publishable key at runtime. The browser contacts the fixed OTCS-Staging domain directly. This supersedes the same-origin Worker relay described in tests/hosted/SECURITY.md. For the 17 staging bundles only, the exact allowed origin is https://otcs-staging-acceptance.funsquid8192.chatgpt.site. Preserve server-side session validation and the production origin in production source. Do not copy staging bundles into production.

Run node tests/hosted/acceptance-test.mjs for packaging and isolation, node tests/hosted/preview-test.mjs for layout and node tests/browser.mjs for isolated regression. These are not evidence of live connectivity. Hosted REST returned five synthetic employees. Login and status preflights accepted the staging origin and login rejected an unrelated origin. Workspace CONNECT 403 prevents direct hosted browser verification. Remaining gates include the owner checking private sign-in, all five pages, administrator status, and desktop and physical iPhone Safari layouts. No production approval.
