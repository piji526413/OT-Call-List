# OTCS Step 11 · Backup and authentication verification

> Historical report. [Current Version 8 deployment plan](OTCS_FINAL_DEPLOYMENT_PLAN.md) — PJ waived the dedicated backup requirements for this release. Production remains on hold.

**PJ selected Option A, Supabase Free. Production remains on hold.** [Mac setup, encrypted capture, second copy and recovery guide](recovery/README.md). Inspection date 2026-12-15 UTC. The baseline 21c5594 and [release preparation 560716a](https://github.com/piji526413/OT-Call-List/tree/560716a) checksum manifests passed. No production writes, export, cleanup, credentials changed, deployment, main merge, paid service or destructive restore.

## Verified on the provider

- Production and staging reported healthy on Free. Production runs PostgreSQL 17.11. Read-only aggregate inspection showed zero Supabase Auth users, Storage buckets/objects, Vault entries, large objects or published application tables. OTCS uses private custom authentication data. Include it even when managed Auth is empty.
- Free provides no customer-selectable daily restore history, managed point-in-time recovery or managed clone entitlement. No current recovery point was demonstrated. WAL archiving is insufficient evidence. [Free pausing](https://supabase.com/docs/guides/platform/free-project-pausing) allows resuming a paused project for up to 90 days. This recovers the paused state, not an earlier pre-error date. Never pause to create a backup. [Backup policy](https://supabase.com/docs/guides/platform/backups) and [clone eligibility](https://supabase.com/docs/guides/platform/clone-project).
- Production admin-validate v1 is active with JWT verification on. Staging v6 is active with it off. Both handler sources hash body tokens and call the session predicate. The production public legacy key is enabled. Its signature format, algorithm, issuer, project, role, expiry and field set fit the Step 10 input guards. No key was logged, written to Git, embedded in a build or used for a live login. This checks configuration and format only. Actual signature acceptance remains unproven.
- **Hosted staging database passed** valid, expired, revoked, invalid and null checks against the installed validation routine. The synthetic rows used explicit temporary IDs in an exception-rolled-back subtransaction. No identity sequence was consumed and absence of the fixtures was checked. No production session was used.
- **Hosted Edge path blocked.** The workspace HTTPS proxy rejected the staging tunnel with CONNECT 403, including after retry. This was not a function response. The [prior hosted observation](tests/hosted/SECURITY.md) predates this test. Current staging also differs in gateway flags, so it cannot prove production parity.

## Demonstrated with synthetic data only

[Rehearsal](tests/recovery.sh) passed between two fresh PostgreSQL 17.12 clusters using private sockets and no TCP. The capture test substituted a socket assertion for provider TLS and used synthetic managed-schema placeholders. PG17 tools, pgcrypto and Linux OpenSSL were used. A pre-existing public schema initially blocked restoration. Filtering its single redundant creation entry from the restore list solved that without dropping anything.

- Captured and encrypted the two application schemas and dependency and inventory files. Signed the ciphertext checksums, read back a local replica and rejected a deliberately damaged synthetic copy. Verified all streams and restored the untouched replica in one transaction. Canonical logical export hashes matched.
- Verified 13 synthetic employees, seven active, four linked adjustments, synthetic password verification, lockout, grants and session state. Ran the accepted admin-validate logic against the restored database with the network listener and database connection adapted for isolation. Valid returned 200. Expired, revoked, unknown and malformed returned 401. No provider gateway was simulated as a pass.
- Separately ran passphrase-protected local key creation, signing and sample recovery using a disposable Linux home. No usable PJ keys were created. Catalina 10.15.5, actual production TLS and permissions, production archive completeness, independent media and disaster recovery time remain unverified.

## Recoverability boundary

The [capture script](recovery/capture.sh) covers public and ot_private definitions, rows, employee history, adjustments, sessions, PIN hashes, lockout attempts, sequences, grants, RLS, triggers, views, functions and in-schema dependencies as of the dump. Captured role and extension metadata must be reviewed and separately provisioned. Require a write freeze for release checkpoints. Recoverability starts only after a verified export. No data after its cutoff is automatically recoverable.

This archive alone cannot recreate managed Auth configuration/users, Storage files, project identity, DNS, signing keys, database role passwords, secret values, Edge deployments, Pages assets, provider logs, billing settings, external jobs or arbitrary cross-schema dependencies. Keep protected external recovery materials and reviewed configuration separately. The process stops for managed data outside the current scope. Never assume a table dump restores an entire Supabase project.

## Supported authentication direction

[Provider guidance](https://supabase.com/docs/guides/functions/auth-headers) supports user access JWTs, including asymmetric signing keys, with gateway verification enabled. A publishable key belongs in apikey. It cannot replace a bearer JWT. [Migration guidance](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys) describes legacy key support through the end of 2026. Treat the Step 10 public anon header as a conditional bridge. It never proves administrator identity.

Prefer a provider-issued short-lived Supabase Auth user access token for the gateway, with the existing independent PIN, opaque session, revocation and lockout checks retained. This requires reviewed user provisioning, admin identity binding, refresh/logout and error handling. There are currently no managed users. It is not a drop-in replacement. No provider, user or auth changes were made. Do not disable production JWT verification, introduce an unreviewed issuer or expose service secrets.

## PJ's remaining release gates

1. Follow the [Mac checklist](recovery/README.md). Confirm FileVault, create and test the two keys locally, record fingerprints, safeguard recovery materials separately and confirm a trusted PG17 capture host. Catalina is obsolete. Keep production credentials off unpatched devices.
2. Arrange an existing independent private disk or computer, prove the encrypted second copy can be read with the spare key and rehearse the actual backup in a fresh isolated database before deployment. One Mac alone cannot survive loss of that Mac. No independent destination, local PJ keys or actual protected export is available yet. No off-site storage was established.
3. Use a network that can reach staging. Confirm a separately approved isolated validation route with production-equivalent verification enabled before relying on the bridge. Test CORS, valid signed gateway plus valid body, absent/invalid/expired gateway JWT, valid gateway with expired/revoked/unknown body session, and logout. Require denial before the handler on bad gateway credentials and denial by the handler on bad sessions. Record sanitized statuses only. Never change production for this test.
4. Approve a supported authentication transition, recovery window and retention policy. The existing Step 10 roster, cleanup, device and execution gates still apply. PJ must explicitly authorize any live action.
