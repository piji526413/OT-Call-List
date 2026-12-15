# Protected test-data retirement procedure

PJ confirmed that all 13 Step 9 employee records are test data. That confirmation establishes provenance only. This procedure requires separate written execution approval. Keep it outside the automatic migration chain. No IDs or exports belong in Git.

## Before the window

1. Use the private Step 9 ID list to construct an exact, signed allowlist with row digests. Require a second reviewer. Expect seven active and six inactive employees, four adjustments on one active employee and zero sessions, calls or snapshots. Confirm the four adjustment IDs and their test provenance against the affected employee and audit trail. Treat any unlinked or unexpected row, changed value, new dependency or real employee as a stop condition.
2. Capture schema, constraints, triggers, foreign keys in both directions, sequence positions and any non-FK references, including boards. Inspect other writers. Rehearse on an isolated recovery copy. Obtain explicit approval for the exact employee and adjustment manifest, retention period, archive custodian and rollback window. No name pattern, date range or activity flag can substitute for identity.
3. After authorization, block all writers including old clients, drain transactions and verify no open call. Take the full verified recovery backup before migration and another consistent checkpoint immediately before cleanup. Export the exact employee and adjustment rows with every original column, ID, timestamp and balance. Encrypt, checksum and store two access-restricted immutable copies outside the application. Record UTC timestamp, project, schema version, archive digest and approvers in the private audit log. Restore-test and reconcile before proceeding.

## Proposed future transaction

- After schema verification, before real roster import and with maintenance still active, start one restricted operator transaction. Set short lock timeouts and lock employee, adjustment and related OT tables in a consistent order against concurrent writes. Recheck the signed manifest, row hashes, counts and inbound dependencies under lock. Roll back on any difference.
- Archive all 13 employee rows and four linked adjustments as one unit. Merely changing active flags can leave test adjustments visible in adjustment history. With explicit removal approval, remove only exact allowlisted adjustment IDs tied to the approved employee first, then the exact 13 employee IDs. Compare returned rows against archived digests. Require exactly four and 13 matches respectively. Never truncate, cascade, disable constraints, reset sequences, run a job pick or change authentication records. If audit rules forbid removal, stop and obtain a separate approved segregation design.
- Verify zero residual test references, no orphan rows and unchanged unrelated data, sequences and security configuration. Require independent review of counts before commit. On any mismatch roll back the entire transaction. Keep signed evidence of the decision, counts and archive checksums. Verify the roster, adjustment history and boards privately after commit. Keep maintenance active until release checks pass.

## Recovery

Before commit use transaction rollback. After commit and before any new writes, restore the archived parents first and adjustments second with original identities and timestamps in a checked transaction. Verify exact hashes, links, active flags, totals and collision-free sequence positions without rewinding counters. If schema or IDs conflict, stop and use the rehearsed full recovery procedure. After any legitimate writes, preserve the delta and reconcile on an isolated copy before PJ approves recovery. Never overwrite later employee balances, revive revoked sessions or duplicate an OT opportunity.
