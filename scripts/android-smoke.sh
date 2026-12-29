#!/usr/bin/env bash
# בדיקת עשן על אמולטור: מתקין, פותח, מסובב, ומוודא שהאפליקציה לא קורסת. צילומים ב-shots/
set -uo pipefail
mkdir -p shots; PKG=com.bipon.knowledge
apk=$(find build-out -name '*qa*.apk' | head -1)
# דילוג על מסך הפתיחה של Chrome, ואימות הדומיין גם לפני שהחתימה פורסמה באתר
adb shell "echo '_ --disable-fre --no-default-browser-check --no-first-run --disable-digital-asset-link-verification-for-url=https://bipon-1.vercel.app' > /data/local/tmp/chrome-command-line"
adb shell am set-debug-app --persistent com.android.chrome
adb shell pm list packages | grep -i -E 'chrome|webview' | tee shots/browser.txt
adb shell dumpsys package com.android.chrome | grep versionName | head -1 | tee -a shots/browser.txt
adb install "$apk" || exit 1
adb logcat -c
timeout 60 adb shell am start -W -n $PKG/.LauncherActivity
sleep 4; adb exec-out screencap -p > shots/1-start.png
sleep 25; adb exec-out screencap -p > shots/2-loaded.png
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 1; sleep 6; adb exec-out screencap -p > shots/3-rotated.png
adb shell settings put system user_rotation 0; sleep 4
adb shell dumpsys activity activities | grep -E 'ResumedActivity|topResumed' | tee shots/activity.txt
adb logcat -d > shots/logcat.txt
if grep -A3 'FATAL EXCEPTION' shots/logcat.txt | grep -q "$PKG"; then echo 'APP CRASHED'; grep -A25 'FATAL EXCEPTION' shots/logcat.txt; exit 1; fi
grep -q -i -E 'chrome|bipon' shots/activity.txt || { echo 'App not in foreground'; exit 1; }
