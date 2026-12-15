# OTCS Version 8 staging verification

[Open owner-only staging](https://otcs-staging-acceptance.funsquid8192.chatgpt.site)

The Sites service reported deployment `appgdep_6b209c931c188191820e5b402220e1b5` succeeded. The version listing confirmed Version 8 and hosting commit `76ffb5b5b93286a9a4259a7e96143874e735106e`. Access remained owner-only.

Development branch `ot-call-integration` • [application commit 21c5594](https://github.com/piji526413/OT-Call-List/commit/21c559434c8ac525279a6b400cf3736a0804a886) • Version 7 baseline `1e08a8b4dea08a8bd818505c5314075cc473ff3e`.

Only ot-ui.js changed in the packaged assets. A fresh build compared byte-for-byte equal to the staging source Worker after deployment. Worker SHA-256 `9ce8de0ce712f17666472552ab1d1a565cdca26ccc452e9fbf9006411744407f`. No styles, icons, administrator authentication code, lockout rules, database configuration or Edge Functions changed.

## Results

| Scenario | Observed in automated tests |
|---|---|
| Eligible date | Call enabled after status confirmation. Cancel and Complete Call disabled. Exact status “OT Call: Not Started · Ready to start a call.” |
| Signed-out Call | Existing PIN dialog opened. Cancel, Escape and incorrect PIN produced zero starts. Valid retry started exactly once without another click. |
| Signed-in Call | Immediate start without another prompt. Independent administrator login did not start a call. |
| Other steward acts during login | A fresh status check prevented duplicate starts for both active and completed states. |
| Active session | All public controls disabled. After administrator login, the active call and selections recovered. Call disabled, Cancel and Complete Call enabled. Empty completion rejected. |
| Cancellation and completion | Cancellation restored eligibility. Completion locked all three controls. The database rejected another start on the same New York date. |
| Midnight | All four simulated scenarios passed, covering completed, public, overnight finish and overnight cancel. Prior-day indicators cleared, balances refreshed, and unfinished calls retained their original date. |
| Version 7 regressions | History layout and exact snapshots, adjustments and reset, employee administration, PIN validation, lockout predicate, holiday publication, public refresh, assignments, CTA and Tour Change checks passed. |
| Concurrency | Disposable PostgreSQL and Edge handler tests passed, including concurrent starts and completions. |

[Full regression log](tests/review/v8/regression.log) · [Additional browser checks](tests/review/v8/browser-extra.log) · [PostgreSQL integration](tests/review/v8/integration.log)

Executed npm test, the extended Chromium suite and bash tests/integration.sh with isolated synthetic data. The deployment was verified through hosting metadata and source comparison. The browser tests used intercepted API responses. Live owner authentication and physical Safari were not exercised. No staging call was consumed. No production writes, employee import, PIN change or GitHub main merge. Production remains on hold for PJ.
