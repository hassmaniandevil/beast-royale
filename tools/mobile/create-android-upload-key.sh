#!/bin/bash
# App-specific upload key. No output of secrets, never reuse another app's key.
set -euo pipefail
umask 077
service='Beast Royale Android upload key'
account='com.aceunit.beastroyale'
keydir="$HOME/.android/beast-royale-signing"
key="$keydir/beast-royale-upload.p12"
if [[ -e "$keydir" ]] || security find-generic-password -s "$service" -a "$account" >/dev/null 2>&1; then
  echo 'Existing Beast Royale signing material found; not overwriting.' >&2; exit 1
fi
mkdir -m 700 "$keydir"
export BR_ANDROID_STORE_PASSWORD="$(openssl rand -hex 32)"
export BR_ANDROID_KEY_PASSWORD="$BR_ANDROID_STORE_PASSWORD"
# Store the password in the OS Keychain before generating the key.
security add-generic-password -s "$service" -a "$account" -w "$BR_ANDROID_STORE_PASSWORD" >/dev/null
keytool="/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home/bin/keytool"
"$keytool" -genkeypair -storetype PKCS12 -keystore "$key" -alias beast-royale-upload -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=Beast Royale Upload, O=ACE UNIT LTD' -storepass:env BR_ANDROID_STORE_PASSWORD -keypass:env BR_ANDROID_KEY_PASSWORD
chmod 600 "$key"
"$keytool" -exportcert -rfc -keystore "$key" -alias beast-royale-upload -storepass:env BR_ANDROID_STORE_PASSWORD -file store/release/BeastRoyale-upload-cert.pem
unset BR_ANDROID_STORE_PASSWORD BR_ANDROID_KEY_PASSWORD
echo 'Created dedicated Beast Royale upload key and public certificate; password stored in Keychain.'
