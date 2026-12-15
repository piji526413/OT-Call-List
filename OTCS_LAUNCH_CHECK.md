# OTCS final production preparation · Hold launch

> [Step 13 hosted authentication results](OTCS_STEP_13_AUTH.md) supersede the earlier gateway status below. Production remains on hold.

Prepared from [8e9f02b](https://github.com/piji526413/OT-Call-List/commit/8e9f02b). The [release plan](OTCS_FINAL_DEPLOYMENT_PLAN.md) and PJ's waiver remain in effect. The [non-deleting cutover](release/v8/cutover/README.md) supersedes the earlier removal proposal. No production inspection or writes in this step, no deployment, account changes, main merge or purchases.

## Priority 1 — hosted authentication remains blocked

Staging admin-validate v6 still has gateway JWT verification off, as do all 18 staging routes. Production parity requires it on for that validator. The workspace proxy again rejected staging OPTIONS with CONNECT 403, including the approved retry. No provider response was obtained. Prior staged database session and lockout checks stand. They do not prove gateway enforcement.

The new [staging-only checker](tests/hosted/gateway-parity.mjs) pins the staging URL, disallows redirects and accepts only staging JWT claims. The [offline negative controls](tests/gateway-contract.mjs) distinguished expected behavior from a disabled gateway and an accepted expired session. These are simulations.

To close the gate, obtain authorization for an isolated staging validator with JWT on, and use a network that reaches it. From a trusted local runner call verifyStaging with staging-only apikey, anon and isolated valid, expired and revoked session fixtures in memory. No passwords or session strings in command lines, reports or Git. Verify preflight, 200 for the approved combination and 401 for missing or malformed bearer and invalid body sessions. Independently confirm provider rejection of expired and wrongly signed JWT fixtures before handler execution in sanitized logs. Recheck logout and lockout. Keep all PIN and session protections. Legacy public JWT support is transitional. Require a supported signed user JWT path before the bridge ceases to work. Never lower production verification to match staging.

## Reviewed execution order after approval only

Check the frozen manifests and actual migration ledger, block writers and stop for schema drift or an unfinished call. Apply only reviewed pending files, with error-stop and verification between files.

1. [Regular OT](supabase/migrations/20261213000100_regular_ot.sql) changes start signature, scope, constraints, eligibility and daily uniqueness.
2. [Current lists](supabase/migrations/20261213000200_current_lists.sql) installs protected boards with reference names only.
3. [Publication and PIN rules](supabase/migrations/20261214000100_staging_corrections.sql) preserves existing credentials. Stop if the installed validator differs.
4. [Completion snapshots](supabase/migrations/20261215000100_completion_snapshots.sql) awards and snapshots atomically.
5. [Release permissions](supabase/migrations/20261215000200_release_permissions.sql) restricts history grants and the status projection.

Then verify schema, RLS, triggers, grants and production-specific handlers under maintenance. Use the separate cutover transaction before Pages publication. Require explicit approval of schema changes, exclusion, roster, historical data, production deployment and main publication. Preserve URL and design. Reopen only after controls reconcile. A Pages revert cannot undo committed SQL.

## Isolated results and remaining decisions

- Frozen checksums, package composition, native PostgreSQL concurrency, RLS and board checks passed. [Import test](tests/cutover.mjs) passed all five SQL steps on a disposable fixture. All 13 prior synthetic records and four adjustments were preserved. Only the six new synthetic roster entries appeared under anonymous reads.
- December 14 fixture had five offers, three awards totaling 24 hours and five exact ranked snapshots. No CTA award or snapshot. Wrong opening basis, incorrect closing, wrong scope, duplicate seniority, invalid qualification, manifest drift and a second import were rejected.
- Chromium displayed December 14 history from imported rows in the unchanged Version 8 application. December 15 CI order was 10, 16, 16 with the seniority tie resolved. Painter order was 10, 24. CTA showed action only. The installed status query with a simulated clock showed completion at 23:59:59 New York and eligibility at midnight. CALL was available with that next-day result. This verifies synthetic behavior, not PJ's actual balances.
- Outstanding inputs are a signed exact test manifest, approved operational roster and seniority/qualification data, historical call scope and timestamps, complete response and Tour Change sheet, and reconciled pre-call and closing figures. If the historical roster differs or there were intervening changes, stop for a specific reconciliation. No actual employee file or call evidence was imported.
