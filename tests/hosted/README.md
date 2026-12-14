# OTCS hosted staging verification

See the [December 14 security checkpoint](SECURITY.md) for the updated admin implementation, gateway findings and private acceptance preview.

On December 13, 2026 the Supabase plugin quoted $0 per month for one new Free project in the existing organization. OTCS-Staging is mssoduthknkzaxizzptm in us-east-1. The organization remained on Free after creation. These support files are for this disposable staging environment only. Keep them outside automatic release migrations.

## Provisioning record

- Checked project name, reference and organization. Only the new empty database received writes. No production rows, secrets or authentication records were loaded.
- Installed the baseline schema, private session validation, role grants, triggers and RLS. Applied the branch migrations regular_ot then current_lists. Installed admin.sql for the additional administrator endpoints and synthetic roster. Added foreign key indexes from harden.sql.
- The first baseline attempt failed due to a quoting error in generated SQL. Corrected the dollar quotes and verified installation. A separate local PostgreSQL replay also passed.
- The test used a temporary staging HTTP extension to originate HTTPS requests from PostgreSQL. The workspace proxy returned HTTP 403 before a direct client connection. A post-test grant check still reported anonymous function execution, so the extension was dropped. The final files intentionally omit the temporary client and its temporary grants.
- The existing administrator backend source was absent from this branch. The staging implementation follows the browser contracts using private bcrypt verification, bounded PIN attempts, hashed eight-hour sessions and session revocation. This is not evidence of parity with the deployed production administrator implementation.
- The staging-only runtime uses its own Supabase DB URL, verified TLS and a transaction-local switch to ot_auth_backend. This exercises the shared development handlers with a staging connection adapter. Production credential configuration remains untested. Credentials and session values are excluded from this record.
- Each deployed bundle has runtime.ts, the development _shared/ot.ts as ot.ts and a small index.ts. The bundle-local runtime import uses ./ot.ts. Entry points call serveOT with start, action, status, cancel, complete, holiday or assignment. Administrative functions call serveAdmin with the exact endpoint name. The handlers validate the custom administrator token themselves.

## Verification results

All 16 functions reported ACTIVE. HTTPS requests tested the hosted gateway, preflight, permitted origin, denied origin and PostgREST. Invalid or missing sessions were rejected. Anonymous PostgREST assignment writes were denied. Public reads returned no pending calls or holiday drafts. All seven public tables had RLS.

Administrator testing covered login, validation, creating and editing a synthetic employee, adding eight hours, reading adjustment history, New Job Pick reset, soft removal, PIN rotation, old PIN rejection, replacement login, logout and stale token rejection. No administrator sessions remained active.

CI and Painter sessions were canceled and restarted. Empty completion and an out-of-scope action were rejected. Combined completion recorded P, N/C and a CTA C. Recovery returned saved selections and T/C. Only the selected CI employee gained eight hours. No unselected or CTA history was created. The history view returned P and a blank action for N/C. Reopening the same date and canceling the completed session failed as required.

The eleven names matched the approved list. Independence Day retained July 3 as the test work date. Invalid C was rejected. Save, commit, edit, withdrawal, recommit and replacement with Christmas passed. Assignment publishing, replacement and clear passed. The expiry was 05:00 UTC the following day, midnight in New York. Actual elapsed midnight was simulated locally only.

The final fixture has five active synthetic employees, a removed test employee, one completed regular call, one committed Christmas list and no assignment. The daily rule blocks a second completion on that date. Repeated bootstrap or destructive reset is unnecessary.

## Release gaps

The real browser-to-hosted path still needs a browser on a network that can reach the staging URL with a separately isolated UI configuration. Local Chromium used intercepted requests. Test the original administrative backend and the production-style restricted connection configuration in isolation before considering release. The performance advisor marked two new foreign key indexes unused on this small dataset. Retained them for coverage. No production rollout is authorized.
