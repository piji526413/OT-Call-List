#!/bin/bash
# Local only. Never overwrite an existing recovery identity.
set -euo pipefail
umask 077
root="$HOME/OTCS-Private"
mkdir -m 700 "$root"
cd "$root"
mkdir -m 700 keys backups
cd keys
openssl genrsa -aes256 -out recovery.key 3072
openssl req -new -x509 -sha256 -days 3650 -key recovery.key -subj /CN=OTCS-Recovery -out recovery.crt
openssl genrsa -aes256 -out signing.key 3072
openssl rsa -in signing.key -pubout -out signing.pub
shasum -a 256 recovery.crt signing.pub
printf 'OTCS recovery check\n' | openssl smime -encrypt -aes256 -binary -outform DER -out sample.enc recovery.crt
openssl dgst -sha256 -sign signing.key -out sample.sig sample.enc
openssl dgst -sha256 -verify signing.pub -signature sample.sig sample.enc
openssl smime -decrypt -binary -inform DER -in sample.enc -recip recovery.crt -inkey recovery.key | grep -Fx 'OTCS recovery check'
echo 'Local key test passed'
