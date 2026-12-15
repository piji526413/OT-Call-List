#!/bin/bash
# Offline readability only. No server connection or SQL execution.
set -euo pipefail
umask 077
ulimit -c 0
here=$(cd "$(dirname "$0")" && pwd)
keys="${OTCS_KEYS:-$HOME/OTCS-Private/keys}"
bash "$here/verify.sh" "${1:?Archive directory required}"
cd "$1"
decrypt() {
  openssl smime -decrypt -binary -inform DER -in "$1.enc" -recip "$keys/recovery.crt" -inkey "$keys/recovery.key"
}
decrypt inventory >/dev/null
decrypt dependencies >/dev/null
decrypt app | pg_restore --file=/dev/null
echo 'All encrypted streams readable. No database contacted.'
