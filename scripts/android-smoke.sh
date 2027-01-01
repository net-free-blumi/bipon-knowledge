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
adb logcat > shots/logcat-live.txt &
timeout 60 adb shell am start -W -n $PKG/.MainActivity
sleep 12
echo '--- after launch'; grep -E ' Bipon *:|CONSOLE|FATAL|Fatal signal' shots/logcat-live.txt | tail -25; free -m | head -2
adb get-state || { echo 'EMULATOR DIED'; tail -40 shots/logcat-live.txt; exit 1; }
 adb exec-out screencap -p > shots/2-loaded.png
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 1; sleep 6; adb exec-out screencap -p > shots/3-rotated.png
adb shell settings put system user_rotation 0; sleep 4
adb shell dumpsys activity activities | grep -E 'ResumedActivity|topResumed' | tee shots/activity.txt
# פתיחה שנייה מאפס: מדידת מהירות
adb shell am force-stop $PKG; sleep 2; timeout 60 adb shell am start -W -n $PKG/.MainActivity; sleep 8
# כניסה עם טביעת אצבע: מדליקים את ההגדרה ישירות, מגדירים קוד לטלפון, ובודקים שהאתר נשאר נעול עד לאימות
lock_test() {
  local dir=/data/data/$PKG/shared_prefs own log=shots/logcat-live.txt
  adb root; sleep 3; adb wait-for-device
  adb shell am force-stop $PKG
  own=$(adb shell stat -c %U /data/data/$PKG | tr -d '\r')
  adb shell "mkdir -p $dir; echo '<map><boolean name=\"on\" value=\"true\" /></map>' > $dir/lock.xml; chown -R $own:$own $dir; restorecon -R $dir"
  adb shell locksettings set-pin 1234
  adb logcat > shots/logcat-lock.txt & log=shots/logcat-lock.txt
  timeout 60 adb shell am start -W -n $PKG/.MainActivity; sleep 5
  adb exec-out screencap -p > shots/4-lock-prompt.png
  grep -q 'Bipon *: locked' $log || { echo 'LOCK: did not lock'; return 1; }
  adb shell input keyevent 4; sleep 2
  adb shell input keyevent 4; sleep 2
  timeout 60 adb shell am start -W -n $PKG/.MainActivity; sleep 3
  adb exec-out screencap -p > shots/5-locked.png
  grep -q 'Bipon *: unlocked' $log && { echo 'LOCK: opened without a code'; return 1; }
  # עדכון עצמי של שירותי Google באמולטור יכול לסגור את האפליקציה באמצע, ובאנדרואיד 8 ה-Enter נופל לפעמים על "ביטול" במסך הקוד. לכן עד 3 ניסיונות
  local try pid
  for try in 1 2 3; do
    adb shell am force-stop $PKG; timeout 60 adb shell am start -W -n $PKG/.MainActivity; sleep 5
    pid=$(adb shell pidof $PKG)
    echo "--- code, try $try"; adb shell date; adb shell dumpsys activity activities | grep -E 'ResumedActivity|topResumed'; adb shell dumpsys window | grep mCurrentFocus
    # באנדרואיד 8 הפוקוס לא תמיד על שדה הקוד, ואז Enter לוחץ על "ביטול". לכן נוגעים קודם בשדה
    if adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; then
      adb shell cat /sdcard/ui.xml | tr '>' '\n' > shots/code-screen.xml
      echo "focused: $(grep 'focused="true"' shots/code-screen.xml | grep -o 'class="[^"]*"\|resource-id="[^"]*"' | tr '\n' ' ')"
      set -- $(grep 'class="android.widget.EditText"' shots/code-screen.xml | head -1 | grep -o 'bounds="[^"]*"' | tr -c '0-9' ' ')
      [ $# = 4 ] && adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2)) && sleep 1
    fi
    adb shell input text 1234; sleep 1; adb shell date; adb shell dumpsys window | grep mCurrentFocus; adb shell input keyevent 66; sleep 5
    grep -q 'Bipon *: unlocked' $log && break
    [ "$(adb shell pidof $PKG)" = "$pid" ] && echo 'code screen was cancelled' || echo 'app process was closed by the system'
  done
  adb exec-out screencap -p > shots/6-unlocked.png; sleep 5; adb exec-out screencap -p > shots/7-unlocked-later.png
  grep ' Bipon *:' $log
  grep -q 'Bipon *: unlocked' $log || { echo 'LOCK: code did not open the app'; return 1; }
  echo 'LOCK OK'
}
lock_result=0; lock_test || lock_result=1
adb logcat -d > shots/logcat.txt
grep -E ' Bipon *:|chromium.*ERROR|CONSOLE' shots/logcat.txt | tail -20
if grep -A3 'FATAL EXCEPTION' shots/logcat.txt | grep -q "$PKG"; then echo 'APP CRASHED'; grep -A25 'FATAL EXCEPTION' shots/logcat.txt; exit 1; fi
grep -q bipon shots/activity.txt || { echo 'App not in foreground'; exit 1; }
exit $lock_result
