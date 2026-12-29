#!/usr/bin/env bash
# בדיקת עשן על אמולטור: מתקין, פותח, מסובב, ומוודא שהאפליקציה לא קורסת. צילומים ב-shots/
set -uo pipefail
mkdir -p shots; PKG=com.bipon.knowledge
apk=$(find build-out -name '*qa*.apk' | head -1)
adb shell pm list packages | grep -i -E 'chrome|webview' | tee shots/browser.txt
adb shell dumpsys package com.android.chrome | grep versionName | head -1 | tee -a shots/browser.txt
adb shell dumpsys webviewupdate | grep -i current | tee -a shots/browser.txt
adb install "$apk" || exit 1
adb logcat -c
timeout 60 adb shell am start -W -n $PKG/.MainActivity
adb exec-out screencap -p > shots/1-start.png
sleep 15; adb exec-out screencap -p > shots/2-loaded.png
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 1; sleep 6; adb exec-out screencap -p > shots/3-rotated.png
adb shell settings put system user_rotation 0; sleep 4
adb shell dumpsys activity activities | grep -E 'ResumedActivity|topResumed' | tee shots/activity.txt
# פתיחה שנייה מאפס: מדידת מהירות
adb shell am force-stop $PKG; sleep 2; timeout 60 adb shell am start -W -n $PKG/.MainActivity; sleep 8
adb logcat -d > shots/logcat.txt
grep -E ' Bipon *:|chromium.*ERROR|CONSOLE' shots/logcat.txt | tail -20
if grep -A3 'FATAL EXCEPTION' shots/logcat.txt | grep -q "$PKG"; then echo 'APP CRASHED'; grep -A25 'FATAL EXCEPTION' shots/logcat.txt; exit 1; fi
grep -q bipon shots/activity.txt || { echo 'App not in foreground'; exit 1; }
