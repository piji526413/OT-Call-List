# OTCS staging review · December 14, 2026

[Open private staging](https://otcs-staging-acceptance.funsquid8192.chatgpt.site) · [Consolidated requirements](../../OTCS_REQUIREMENTS.md)

Version 4 deployed successfully to the existing owner-only site. The Sites artifact commit is d920f91e2efa903f462b8d0f463fba4198a6002b. The development branch is ot-call-integration. GitHub main stayed at 0c3d9f2342ff3cc40fff4e5cc231f4c2d39679d7. No production release, production database changes, employee import or owner PIN change occurred.

## Implementation and evidence

Numbers correspond to the consolidated brief. Browser evidence uses the generated staging assets in Chromium with isolated responses. Database evidence uses PGlite with the original administrator schema and synthetic employees. Hosted checks are listed separately below.

| Section | Changes and checks |
|---|---|
| 1 · Isolation | Preserved the staging-only package, current audience and separate staging backend. Saved the brief. Checked the earlier uploads, development notes, prior review images and holiday fixtures. Original December 13 source mockups were unavailable. |
| 2 · Design | Retained the union logo, full name and staging banner. Updated case, table alignment, row colors, action groups, department icons, form focus and dialogs. Inspected both widths. Native select menus retain platform keyboard and touch support. Operating systems may override option colors. |
| 3 · Calls | Removed department selection and redundant status prompts. Starts use Combined. Tested actions, clearing, N/C, CTA, T/C, cancellation, recovery after sign-in, selection-only updates, duplicate-day refusal and completed-call protection. Checked hours and seniority sorting and post-completion refresh. |
| 4 · History | Three seniority-ordered sections use up to five actual completed dates. CI and Painter use Hours and Action, CTA uses action only. Checked nonconsecutive dates, qualification marks, prior balances and horizontal scrolling. Missing balances show a dash. Only one completed date exists on staging. |
| 5 · Holidays | All eleven names matched both earlier uploads, fixture and staging catalog. Steward chooses the observed work date manually. Tested start, explicit Pending publication, Final, editing, replacement, public read permissions and denied writes. Start replaces the old list after confirmation and stays private until publication. No standalone withdraw action was added. |
| 6 · Assignment | Shared login opens in context. Tested plain text, multiline overwrite, clearing and expiration. Database tests verified New York midnight and browser tests simulated expiry. |
| 7 · Login | Shared masked PIN accepts 4–72 digits, limited by bcrypt input length. Tested login and logout UI with synthetic responses, credential verification and lockout in isolation. |
| 8 · Dashboard | Verified four cards and their navigation, status and red Log Out control. |
| 9 · Employees | Checked department groups, qualification indicators and action controls. Tested uniqueness, inactive seniority reuse and zero initial balances in the synthetic schema. |
| 10 · Edit | Opened and canceled the form. Exercised name, seniority and qualification changes through the isolated database function. Department remains disabled. |
| 11 · Remove | Checked employee-specific dialog and cancellation. Tested deactivation on a synthetic CTA record. |
| 12 · Add | Verified disabled empty submission, valid submission state and hidden qualification controls for CTA. Form follows the staging database's 120-character name limit. |
| 13 · Adjustments | Verified signed preview, negative balance rejection, confirmation cancellation, history and database pagination across 21 entries. |
| 14 · New Job Pick | Verified warning, fresh PIN input and confirmation cancellation. Database checks covered active call refusal, department isolation, adjustment removal and prior OT history preservation. |
| 15 · PIN | Checked disabled invalid submission, longer matching entries and cancellation. In-memory tests changed only disposable credentials and verified session revocation. |
| 16–17 · Regression and delivery | All four npm test suites passed. JavaScript syntax, duplicate IDs, package routing, no unexpected browser errors and page widths passed. See captures and file inventory below. |

## Hosted checks and limitations

Supabase staging confirmed five active synthetic employees out of five, one completed regular call, one Final holiday list, unchanged committed-only read policy, anonymous history read access and no anonymous holiday updates. The three deployed PIN handlers were retrieved and matched their prior source except for the length validator. Database PIN validation was verified by inspecting the function definition.

Automatic review rejected an earlier draft migration that would expose unfinished lists and insert balance records for unselected workers. That draft was never applied. The deployed design keeps drafts private and writes no additional employee snapshots. History carries the latest recorded balance forward. Manual adjustments or resets between recorded snapshots may leave an unselected worker's historical balance incomplete. No past values were backfilled.

The workspace proxy rejected direct gateway access with HTTP CONNECT 403. Live end-to-end owner login, real hosted PostgREST embedding and physical Safari/iPhone behavior remain unverified. The screenshots show synthetic fixtures, including five illustrative completed dates. They do not represent the hosted data. No real PIN was used.

## Reproduce

Run `npm ci --ignore-scripts`, then `npm test` with Chromium available. Set `SHOTS=tests/review` to regenerate images. Never load test fixtures into a live database.

## Screenshots

| View | Desktop | Phone layout |
|---|---|---|
| Add | [1280 px](1280-add.png) | [390 px](390-add.png) |
| Adjust Confirm | [1280 px](1280-adjust-confirm.png) | [390 px](390-adjust-confirm.png) |
| Adjust | [1280 px](1280-adjust.png) | [390 px](390-adjust.png) |
| Assignment | [1280 px](1280-assignment.png) | [390 px](390-assignment.png) |
| Call | [1280 px](1280-call.png) | [390 px](390-call.png) |
| Dashboard | [1280 px](1280-dashboard.png) | [390 px](390-dashboard.png) |
| Edit | [1280 px](1280-edit.png) | [390 px](390-edit.png) |
| Employees | [1280 px](1280-employees.png) | [390 px](390-employees.png) |
| History | [1280 px](1280-history.png) | [390 px](390-history.png) |
| Holiday Public | [1280 px](1280-holiday-public.png) | [390 px](390-holiday-public.png) |
| Holiday | [1280 px](1280-holiday.png) | [390 px](390-holiday.png) |
| Job Pick | [1280 px](1280-job-pick.png) | [390 px](390-job-pick.png) |
| Login | [1280 px](1280-login.png) | [390 px](390-login.png) |
| Pin Confirm | [1280 px](1280-pin-confirm.png) | [390 px](390-pin-confirm.png) |
| Pin | [1280 px](1280-pin.png) | [390 px](390-pin.png) |
| Remove | [1280 px](1280-remove.png) | [390 px](390-remove.png) |
| Reset | [1280 px](1280-reset.png) | [390 px](390-reset.png) |

## File inventory

- OTCS_REQUIREMENTS.md
- admin-auth.js
- admin-change-pin.js
- boards.js
- index.html
- new-job-pick.js
- ot-ui.js
- ot.css
- package.json
- supabase/functions/admin-change-pin/index.ts
- supabase/functions/admin-login/index.ts
- supabase/functions/ot-new-job-pick/index.ts
- supabase/migrations/20261214000100_staging_corrections.sql
- tests/browser.mjs
- tests/corrections.mjs
- tests/hosted/routes.mjs
- tests/review/README.md
- tests/review/*.png (34 captures)
