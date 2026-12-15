#!/bin/bash
# Copy one verified ciphertext set to an already mounted dedicated external disk.
set -euo pipefail
umask 077
here=$(cd "$(dirname "$0")" && pwd)
src="${1:?Source directory required}"
volume="${2:?Mounted external volume required}"
[[ "$volume" = /Volumes/* && -d "$volume" && ! -L "$volume" ]]
[[ "$(stat -f %d "$volume")" != "$(stat -f %d "$src")" ]]
bash "$here/verify.sh" "$src"
dest="$volume/OTCS-$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -m 700 "$dest"
for name in app.enc dependencies.enc inventory.enc SHA256SUMS SHA256SUMS.sig; do
  cp "$src/$name" "$dest/$name"
done
sync
bash "$here/verify.sh" "$dest"
echo "Verified copy at $dest"
