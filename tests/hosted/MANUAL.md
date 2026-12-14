# OTCS staging browser walkthrough

## Owner walkthrough on Safari

1. On the iMac, sign in with the owner ChatGPT account and open the [private preview](https://otcs-staging-acceptance.funsquid8192.chatgpt.site). Use the same account on iPhone Safari. No local installation is required. Confirm the yellow OTCS-STAGING banner and synthetic names before testing. Stop if either is missing. If Catalina cannot complete sign-in, try the iPhone. Never bypass certificate warnings.
2. Open the [OTCS-Staging SQL editor](https://supabase.com/dashboard/project/mssoduthknkzaxizzptm/sql/new) as project owner. Verify the project reference, then run only the statement below once. It rotates the staging PIN and signs out existing test sessions. Keep the returned four digits private. Do not share a screenshot.

```sql
select ot_private.issue_acceptance_pin();
```

3. In the preview select Administration, enter the PIN and sign in. Use the same PIN on both devices. Check public pages before login and after logout. Test call cancellation and recovery before completion. Only one regular completion is possible per New York day across both devices. Test with synthetic names only. Check the roster, T/C, history, holiday draft and commit, and publish and clear a test assignment. Check portrait and landscape. Avoid changing the PIN until both devices have been tested.
4. Log out on both devices. Report device, Safari version, page and symptom without credentials.

## Optional local fallback

Use an approved workstation with Node.js 22 or later and HTTPS access to the following project only.

- Project [OTCS-Staging](https://supabase.com/dashboard/project/mssoduthknkzaxizzptm)
- Reference `mssoduthknkzaxizzptm`
- Synthetic employees and a staging-only administrator PIN

## Start the preview

1. Check out the reviewed `ot-call-integration` commit. From the repository root run the commands below in Bash. Obtain the **publishable** key from the staging dashboard under Settings → API Keys. Never supply a secret key, production key, database password or service-role credential.
2. Run the preview. No package install is required for the server.

```bash
read -rs -p 'Staging publishable key: ' OTCS_STAGING_PUBLISHABLE_KEY
echo
export OTCS_STAGING_PUBLISHABLE_KEY
node tests/hosted/preview.mjs
```

3. Open **http://127.0.0.1:4173/** and verify the yellow OTCS-STAGING banner. Stop if it is absent, if a real name appears or if the gateway cannot be reached. Never serve the repository root with a generic file server. The normal site configuration still targets production.
4. Use a private browser window. For iPhone, use a trusted SSH client with local forwarding from iPhone loopback port 4173 to the workstation's 127.0.0.1 port 4173 over an existing authorized SSH connection. Keep the tunnel active and open the same loopback URL in Safari. Never expose the preview on a LAN, public tunnel or public website. If forwarding is unavailable, use an approved device lab or Mac Safari Responsive Design Mode and record the device test as outstanding.
5. Sign in with an independently provisioned staging PIN. The automated test PIN is intentionally absent from the repository. If no current PIN is available, the staging owner must provision a fresh one securely before the administrator walkthrough. Do not share PINs in tickets, screenshots or logs.
6. When done, log out, close the browser window, stop Node with Ctrl+C, close any tunnel and run `unset OTCS_STAGING_PUBLISHABLE_KEY`.

The server binds to IPv4 loopback, checks Host and Origin, restricts paths, serves an in-memory replacement for the normal Supabase config, disables caching and forwards only supported requests over certificate-verified HTTPS to the fixed staging hostname. It does not follow redirects. This verifies a browser-to-staging path through a local relay. It does not verify direct cross-origin production requests.

## Acceptance checklist

Record OS, browser version, viewport, date, result and sanitized errors. Use synthetic records only. Coordinate shared state with other testers. A new holiday list replaces the previous list, New Job Pick resets the selected department and a completed regular session consumes its New York date.

- Check the full title, navigation, roster, ranking and separate CTA section. Test portrait, landscape, large text, keyboard open and scrolling across long names and wide tables. Confirm neither Action nor T/C is cut off.
- Public visitors can see completed calls, published holiday selections and current announcements. No draft, administrative write controls or pending calls should appear.
- Sign in and test add, edit, adjustment history, department reset and soft removal with disposable synthetic staff. Verify PIN rotation invalidates the old login and logout revokes access. Coordinate a replacement PIN with the staging owner through a secure channel.
- On an eligible day, start and cancel CI and Painter calls. Start Combined, change and clear a selection, use P/S/C, N/C and T/C, leave a person blank, refresh and sign in again. Check reconnection before completing. Confirm the daily lock, hours, green dot and three dates with only P/S/C subcolumns. If already completed, wait until the next eligible New York date. Do not remove the lock or alter dates.
- Check all eleven holiday names. Enter a different observed work date without adding a holiday. Save a draft, verify privacy in another browser, commit, withdraw by editing and recommit. Confirm regular hours stay unchanged.
- Publish, edit and clear a plain-text assignment. Verify public display in another browser, then leave a test message for a New York midnight transition. Check an already-open tab, a suspended phone tab after resume and a fresh browser.
- Treat any blank login, incorrect date, unexpected authorization, certificate error, accidental production request or mobile clipping as a release blocker. Never disable TLS checks or use production credentials to troubleshoot.
