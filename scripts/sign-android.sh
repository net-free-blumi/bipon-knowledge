#!/usr/bin/env bash
# חותם על AAB ו-APK שנבנו ב-GitHub Actions, מחוץ ל-GitHub, עם מפתח ההעלאה.
# שימוש: scripts/sign-android.sh <תיקיית קלט> <תיקיית פלט> <bipon-upload.jks>   (הסיסמה במשתנה KEY_PASS)
set -euo pipefail
in=$1 out=$2 key=$3; : "${KEY_PASS:?}"; export KEY_PASS
mkdir -p "$out"; tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
aab=$(find "$in" -name '*release*.aab' | head -1) apk=$(find "$in" -name '*release*unsigned*.apk' | head -1)
jarsigner -keystore "$key" -storepass:env KEY_PASS -sigalg SHA256withRSA -digestalg SHA-256 -signedjar "$tmp/a.aab" "$aab" upload >/dev/null
zipalign -p -f 4 "$apk" "$tmp/a.apk"
apksigner sign --ks "$key" --ks-key-alias upload --ks-pass env:KEY_PASS --out "$tmp/b.apk" "$tmp/a.apk"
apksigner verify --min-sdk-version 24 --print-certs "$tmp/b.apk"
jarsigner -verify "$tmp/a.aab" | grep -q 'jar verified' && echo 'AAB signed'
cp "$tmp/a.aab" "$out/bipon.aab"; cp "$tmp/b.apk" "$out/bipon.apk"
