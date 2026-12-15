# OTCS Step 13 · Hosted staging authentication

**The hosted two-layer validation path passed. Production is unchanged and awaits PJ.** This updates the authentication finding in the [launch checklist](OTCS_LAUNCH_CHECK.md). The earlier expectation of a gateway-only denial for a missing bearer differs from the observed provider behavior below.

## Method

Only the isolated staging admin-validate-parity route was deployed. Version 3 is active with verify_jwt enabled. The accepted staging admin-validate v6 remained unchanged. The workspace CONNECT 403 persisted, so Supabase's [HTTP extension](https://supabase.com/docs/guides/database/extensions/http) called the staging project's own HTTPS endpoint from staging. Its installation was transaction-local and rolled back. These were live hosted requests with synthetic sessions. No production key or endpoint was used.

## Observations

| Input | Hosted result |
|---|---|
| OPTIONS with staging origin and requested headers | 204 with matching origin, POST, OPTIONS and permitted authorization, apikey and content-type |
| Reviewed public JWT and valid synthetic session | 200, valid true, no-store |
| Malformed bearer, altered signature, or neither key nor bearer | 401 before handler execution, corroborated by gateway logs |
| Publishable key only with valid body session | 401 in hardened handler. Provider compatibility behavior can mint a JWT and invoke the handler |
| Foreign origin with valid credentials | 403 |
| Approved bearer with expired, revoked, unknown or malformed body token | 401, valid false |
| Staging logout then reuse of previously valid session | Logout returned 200 and revoked true. Reuse returned 401, valid false |

The original handler was reachable with a publishable key alone. An intermediate attempt to read the legacy public JWT from the hosted environment failed closed with 503. The final handler checks the SHA-256 digest of the reviewed public bearer before reading the session body. This public bearer does not confer administrator rights. The original independent session hash, expiry and revocation checks remain mandatory. No PIN entry, password change or lockout modification occurred. The five-failure, 15-minute predicate and expiry/revocation predicate were confirmed in staging. The three short-lived test rows were removed by exact ID and hash. Post-checks found zero fixtures and no HTTP extension.

## Release conditions

Use the updated offline builder with the target project's approved public anon JWT. It pairs the validation client's Authorization header with a digest in the packaged validator. Keep verify_jwt enabled. Never copy a staging digest or use a secret key. The packaged guard matched the deployed guard after normalizing only the digest. The focused offline packaging test passed. The frozen source and production application were not edited. Key rotation requires regenerating both artifacts together.

A correctly provider-signed but expired **gateway** JWT was unavailable. No claim is made that this separate provider expiry case was exercised. Expired **OTCS sessions** were denied live. The builder rejects expired inputs and the digest rejects a different token. The observed missing-header denial occurred in the handler when a publishable key remained present. PJ should explicitly accept these verification limits or require further evidence before execution.

Retain the [JWT transition plan](OTCS_FINAL_DEPLOYMENT_PLAN.md) because legacy-key support is time-limited. Check target key availability and expiry before cutover. Stop if unsupported or if the hosted result differs. No relaxation of the gateway, PIN, lockout or session controls is authorized. No data from the private Step 12 package or manifests belongs in the release repository.
