# OTCS Version 8 · Final deployment plan and revised Step 11

> [Final preparation and remaining launch gates](OTCS_LAUNCH_CHECK.md) · [Non-deleting roster and December 14 procedure](release/v8/cutover/README.md)

**Hold deployment.** PJ accepted the Version 8 staging review. This document governs the current release and supersedes conflicting gates in earlier reports. Source [21c5594](https://github.com/piji526413/OT-Call-List/tree/21c5594) and release preparation [560716a](https://github.com/piji526413/OT-Call-List/tree/560716a) remain pinned. No authorization to deploy, change production, merge main, modify records or incur costs.

## Owner decision

| Release item | Current status |
|---|---|
| Mac encryption setup | Waived by PJ |
| Manual production backup | Waived by PJ |
| Off-site backup | Waived by PJ |
| Restoration rehearsal | Waived by PJ |

None counts as completed or verified for release. No keys, storage or recovery setup required. Existing tools remain optional. PJ accepts Free-plan data loss risk. Adjust OT Hours and Manage Employees can correct routine entries but cannot recover missing records or schema.

## Readiness evidence

- All three checksum manifests passed. The offline package, migration and public status tests passed. Private PostgreSQL concurrency, board and RLS checks and the full npm suite passed, including PIN flow, duplicate starts, history, CTA, midnight and unfinished sessions. No visual or application changes.
- [Production Pages](https://piji526413.github.io/OT-Call-List/) remains HTTPS, main root, build 0c3d9f2. Production is healthy on Free with 14 active handlers. Read-only counts remain 13 employees, seven active, four adjustments and no sessions, calls or history. Four public tables have RLS. call_scope is absent.
- **Hosted staging database passed** valid, invalid, null, expired and revoked session checks. Four recent failures plus one outside the 15-minute window did not block the synthetic identity. The fifth recent failure blocked it. Explicit fixture IDs avoided advancing sequences. Rollback and fixture absence were checked. No PIN guesses or real user lockout.
- Staging validator v6 logged 52 successful POSTs, one 401 and 46 successful preflights in the preceding 24 hours. These aggregate historical results do not identify individual test cases. All 18 staging functions have gateway JWT verification off. Production validator v1 requires it. Both projects report enabled legacy and publishable keys.
- **Hosted gateway parity remains unverified.** The workspace proxy refused staging OPTIONS with CONNECT 403 on retry, before Supabase could respond. There is no existing JWT-on staging validator. No gateway setting or deployment was changed.

## Technical gates

1. **Prove the hosted authentication path.** From a network reaching staging, use a PJ-authorized staging-only validator with verify_jwt enabled and the approved handler. Use only staging keys, the staging origin and synthetic sessions. Mirror the Step 10 header format with the staging project reference. Require OPTIONS 204, then a valid bearer and valid body session returning 200 and valid=true. With a valid body, reject missing, malformed, expired and incorrectly signed gateway JWTs before handler execution. With a valid gateway JWT, reject unknown, expired and revoked body tokens in the handler. Check logout, current PIN verification, eight-hour expiry, global five-failure window, CORS and trusted TLS. Correlate sanitized status and execution logs. Stop on unexplained acceptance or denial. Static configuration and a mocked header are insufficient.
2. **Preserve schema and records.** Current schema cannot run the new scoped calls. The first migration replaces the old start signature and two named constraints. Other scripts replace routine and view definitions. No frontend-only release. If preserving every existing definition is required, hold for a separately reviewed compatibility migration. Never run the existing series under an unchanged-schema instruction.
3. **Resolve operational roster eligibility.** Existing active test employees would appear in ranking and calls. The four test adjustments remain linked. Preserve all records and flags. Do not run cleanup, deactivate, reset, overwrite or import. Before real calls, PJ must approve a way to exclude test data from operational use and confirm the real roster. This is a business data decision, separate from hosted authentication.

## JWT transition recommendation

The enabled legacy public anon JWT matches the Step 10 input guards. The gateway must independently verify its signature. It conveys no administrator identity. A publishable key belongs in apikey and cannot replace a signed Authorization bearer. [Supabase's migration guide](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys) describes legacy support through the end of 2026. Treat the legacy header as temporary and do not assume availability after that window.

Use [provider-issued short-lived user access JWTs](https://supabase.com/docs/guides/functions/auth-headers) with supported asymmetric signing and gateway verification retained. Review identity enrollment and bind the verified user to the existing opaque OTCS session server-side. Require both checks. Retain PIN verification, lockout, expiry, revocation and logout. Refresh must never extend OTCS authorization. Test old and new paths separately in staging. This requires a reviewed change because the current system uses custom sessions. No new sign-in flow, provider accounts or security changes were introduced. If the bridge fails or expires, require the supported path before release.

## Execution sequence only after PJ's explicit authorization

1. Close the hosted gate. Record the approved authentication path, exact schema scope, roster decision and maintenance window. Recheck production target, branch, manifests, migration ledger, grants, secrets bindings and TLS. Block writers across clients. Defer for any active or overnight call, drift or unexpected row counts.
2. Only if PJ authorizes the specific schema changes, apply the [reviewed SQL](supabase/migrations) in order. Regular OT, current lists, PIN format and explicit publication, completion snapshots, then release permissions. Execute only pending reviewed changes. Check counts, constraints, RLS, SELECT-only history, PIN preservation, roles and API cache after each. No test bootstrap or cleanup.
3. Stage the coordinated 18-function release under maintenance with approved production gateway settings, restricted role and verified database hostname. Verify public date/status projection, protected actions, denial behavior and production-only references. Do not copy staging settings.
4. After separate main and publication authorization, publish only the reviewed Pages asset diff, preserving production config, URL, Local 100 visuals and icons. Check clean and cached clients, mobile layout, role controls, actual roster, history, assignments and New York date. Do not consume a daily call for testing.
5. Reopen only after PJ accepts the checks. Monitor the first authorized real call and midnight rollover. Stop writes on any discrepancy. Roll back open transactions. Revert Pages and handlers together only if compatible with the installed schema. A Git revert cannot undo committed SQL. Hold for a reviewed forward correction if compatibility is uncertain.
