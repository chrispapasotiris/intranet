#!/usr/bin/env bash
set -e
adb shell am force-stop app.intranet.mobile
adb logcat -c
adb shell monkey -p app.intranet.mobile -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
sleep 6
if adb logcat -d | grep -E "FATAL EXCEPTION|E AndroidRuntime|Uncaught" ; then
  echo "SMOKE FAIL: crash στην εκκίνηση" >&2
  exit 1
fi
echo "SMOKE OK"
