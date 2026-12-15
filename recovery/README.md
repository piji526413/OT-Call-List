# OTCS · PJ's Mac backup and recovery guide

**Option A • Supabase Free • No deployment.** The primary location is a private folder in your Mac home directory. Keep it outside Git, Desktop, Documents and sync services. Only Part 1 is needed to create keys. No Supabase access is needed for it.

## 1. Prepare the Mac and create the keys

1. In **Apple menu → About This Mac**, check the version. Catalina 10.15.5 is obsolete. Use **System Preferences → Security & Privacy → FileVault** to check disk encryption. Keep its recovery method safe. Avoid entering production credentials on an unpatched Mac. If it cannot be secured, keep it offline as ciphertext storage and use a trusted, updated existing computer for database access.
2. Download the Step 11 commit ZIP from the GitHub report link, double-click it and open **Applications → Utilities → Terminal**. Type `cd ` with a trailing space, drag the extracted OT-Call-List folder onto Terminal, then press Return. Run the following from that folder. These scripts use Bash, OpenSSL-compatible commands and shasum. No OpenPGP account, subscription or installer is required for the key step.
3. Check the installed tools and start local setup.

```bash
/usr/bin/openssl version
/usr/bin/shasum -a 256 recovery/mac-setup.sh
PATH=/usr/bin:/bin:/usr/sbin:/sbin /bin/bash recovery/mac-setup.sh
```

4. When asked for the first PEM passphrase, choose a unique long recovery passphrase, confirm it, then re-enter it for the certificate. For the second key choose a different signing passphrase, confirm it and re-enter it when asked for signing.key. The final sample decryption uses the recovery passphrase. Terminal hides your typing. Never type these into chat, a shell command, a Git file or a website.
5. Require **Local key test passed**. The script creates passphrase-protected RSA-3072 recovery and signing keys in `~/OTCS-Private/keys`. The two SHA-256 lines for recovery.crt and signing.pub are public fingerprints. Record them on paper separately. The script refuses to overwrite an existing folder. If any command fails, preserve the folder, stop and report only the tool name and sanitized error. Do not downgrade encryption. Catalina execution needs this local test.
6. Using Finder **Go → Go to Folder**, enter `~/OTCS-Private/keys`. Copy the whole keys folder to an existing, separate, encrypted offline device. Test the spare by setting OTCS_KEYS to its absolute folder path and repeating the archive readability check below. Keep recovery passphrases separately in a trusted offline location. Never upload either private key. Losing the recovery key or its passphrase loses the backup. Do not rotate keys without preserving the originals for older archives.

## 2. Before a real capture

Use a trusted, patched system. A compatible PostgreSQL 17 client suite is required for the current PG17 server. Verify `pg_dump --version`, `pg_restore --version` and `psql --version`. If current binaries cannot run on Catalina, use a trusted existing Linux or supported Mac with PG17 for capture. Keep the encrypted archive on PJ's Mac. For a separate capture host transfer only the verified public recovery certificate and signing public key, and provision a dedicated passphrase-protected local signing identity there with its own pinned public key. Never send the recovery private key to the capture host. If using a separate signing identity, use that identity's signing.pub for verification and retain its fingerprint with the archive.

- In the Supabase Dashboard select the production project, open **Connect**, and privately confirm the project reference, database, host and username with a second reviewer. Use the direct endpoint or session pooler on port 5432, never transaction pooling. Use the provider CA and verify-full. Do not change passwords. Use an authorized existing database account that can read every application row despite RLS and inspect dependencies. A browser key, Admin PIN or service API key is not a database login. An incomplete permission set is a stop condition.
- Create a private `~/.pg_service.conf` entry on the backup host with a plain-text editor. Replace placeholders locally, leave out the password and restrict the file with `chmod 600 ~/.pg_service.conf`. Use an interactive database password prompt or a protected libpq password file with mode 600. Do not put credentials in URLs, shell history, environment variables or the inventory.

```ini
[otcs_backup]
host=EXACT_VERIFIED_DNS_HOST
port=5432
dbname=postgres
user=VERIFIED_DATABASE_USER
sslmode=verify-full
sslrootcert=/absolute/path/to/provider-ca.crt
options=-c default_transaction_read_only=on -c lock_timeout=5000
```

- Privately prepare `~/OTCS-Private/inventory.txt` with mode 600. Record UTC cutoff, project identity, PostgreSQL version, role owners and memberships, grants including database and extension privileges, dependency creation order, reviewed migration ledger, counters and aggregate control totals. Include frozen Pages build, deployed Edge sources or immutable archive references, gateway flags, domains, redirects, Auth settings, network rules, jobs and secret *references*. Preserve their actual recovery materials separately in existing protected storage. Do not include passwords, keys or individual personnel information. Confirm current roles, external routines, schema dependencies, extensions and settings can be recreated. The dependency export is metadata, not executable role creation SQL.
- Confirm no other schemas, managed users, Storage files, Vault secrets, external data or scheduled writers are in scope. The capture guard checks several of these but cannot prove complete visibility. If the scope changes, expand and rehearse the process first. Freeze writers through authorized maintenance controls for a release checkpoint. A single pg_dump snapshot is consistent, but sequence values and separate metadata queries can move during writes.

## 3. Encrypted manual capture and verification

From the extracted repository root, only on the approved host after the above gates, verify both public fingerprints against the paper record. Use an encrypted local disk with private permissions. The commands below read application data and never deploy.

```bash
umask 077
export OTCS_KEYS="$HOME/OTCS-Private/keys"
export PGSERVICE=otcs_backup
export OTCS_INVENTORY="$HOME/OTCS-Private/inventory.txt"
export OTCS_OUTPUT="$HOME/OTCS-Private/backups/$(date -u +%Y%m%dT%H%M%SZ)"
shasum -a 256 "$OTCS_KEYS/recovery.crt" "$OTCS_KEYS/signing.pub"
bash recovery/capture.sh
bash recovery/verify.sh "$OTCS_OUTPUT"
```

Stop on any error. Never use a partial directory. The application dump streams into AES-256 encrypted CMS with an RSA-wrapped key. Separate encrypted files hold dependency metadata and the inventory. A detached RSA signature covers a SHA-256 manifest of all three ciphertexts. Verify **before every decryption** using trusted public files outside the archive. No plaintext dump is written. The inventory and service file still require local protection. Never upload the folder to GitHub.

On the trusted recovery system with the recovery key and PG17 client, run the following. If files were moved, substitute the new absolute backup folder for OTCS_OUTPUT. The check reads every stream without executing SQL. Enter the recovery passphrase when prompted.

```bash
bash recovery/check-archive.sh "$OTCS_OUTPUT"
```

## 4. Second copy and retention

The Mac is the primary location. Another folder on that Mac does not protect against theft or disk loss. If you already own a suitable encrypted removable disk, connect it and use the actual Finder volume name in place of BackupDisk.

```bash
bash recovery/offsite.sh "$OTCS_OUTPUT" "/Volumes/BackupDisk"
```

The helper copies only the three encrypted files, manifest and signature to a new directory on a different filesystem. Eject and reconnect, run `bash recovery/check-archive.sh "/Volumes/BackupDisk/OTCS-REPLACE_WITH_TIMESTAMP"`, then eject and store it at a different secure address away from the recovery keys. An existing independent private computer can hold those same five files via a trusted encrypted transfer. No suitable second device means off-site protection remains open. Do not purchase services or use public links.

Suggested maintenance schedule for PJ's approval: after each operating day, before any migration or cleanup, and after accepted changes. Keep at least two verified generations and the pre-change recovery point until reconciliation. Set retention under Local 100 policy and available capacity. Record UTC time, operator, source revision, counts, fingerprint verification, second location and last successful rehearsal privately. No automatic schedule or deletion is enabled. Changes after the last successful backup require a separate reconciliation record.

## 5. Isolated restore gate and future incident response

1. Run `bash tests/recovery.sh` on an isolated Linux test system with PG17.12 tools, pgcrypto, OpenSSL, shasum, Deno and cached postgres@3.4.7. It accepts no production URL. This synthetic exercise is separate from a real archive rehearsal.
2. Before release, authorize a protected rehearsal of the actual archive on a **fresh empty**, compatible PostgreSQL instance, private Unix socket only, no jobs, outbound connections or public listeners. Use encrypted disk, private temporary files and an independent reviewer. Never point this process at the live project. No destructive restore or overwrite is authorized.
3. Verify the signature, hashes and readability from the second copy. In the isolated environment review decrypted inventory and dependencies privately. Recreate required extensions in the correct schemas and roles without production passwords or unnecessary login privileges. Map managed roles explicitly. Verify ownership, grants, default privileges and search paths. Keep external access disabled.
4. Pipe authenticated, decrypted app.enc into `pg_restore --list` and review the table of contents. The rehearsal found the default public schema already present. Exclude only its redundant CREATE SCHEMA entry after confirming matching ownership. Preserve ACLs, policies and comments. Stop for any unexpected collision. Never use --clean, DROP, --no-acl or a blanket ignore-errors option.
5. Use the decryption invocation in check-archive.sh with an explicitly reviewed local Unix socket and empty database in place of its null output. Restore using `pg_restore --single-transaction --exit-on-error --use-list=reviewed.list --host=/private/test/socket --dbname=otcs_empty`. Review the archive as executable SQL before granting restore privileges. Obtain independent confirmation of the target. Discard a failed attempt only under separate authorization.
6. Compare every table count, employee and adjustment links, totals, latest session/day, snapshots, sequences, indexes, constraints, triggers, routines, ownership, RLS predicates and grants. Verify lockout and session expiry/revocation using synthetic sessions only on a masked clone. Never test real PINs on a clone. Quarantine restored sessions. Reconcile later revocations, lockout state, awards and legitimate writes before any live recovery. Do not revive old sessions.
7. Record recovery duration, latest recoverable transaction cutoff, any gaps and PJ's sign-off. Actual incident recovery requires a separate plan and explicit authorization for live actions. Stop writers, preserve intervening changes and logs, recover in isolation, reconcile deltas once, and verify URL, Edge bindings, configuration and security before considering reopening.
