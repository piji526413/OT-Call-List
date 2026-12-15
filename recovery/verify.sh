#!/bin/bash
# Use only trusted public files checked against separately recorded fingerprints.
set -euo pipefail
umask 077
keys="${OTCS_KEYS:-$HOME/OTCS-Private/keys}"
cd "${1:?Backup directory required}"
for f in app.enc dependencies.enc inventory.enc SHA256SUMS SHA256SUMS.sig; do
  [[ -s "$f" && ! -L "$f" ]] || exit 1
done
openssl dgst -sha256 -verify "$keys/signing.pub" -signature SHA256SUMS.sig SHA256SUMS
shasum -a 256 app.enc dependencies.enc inventory.enc | cmp - SHA256SUMS
echo 'Signed archive integrity passed'
