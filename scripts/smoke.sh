#!/usr/bin/env bash
# Fail-closed smoke: pid + απουσία crash.txt + ΦΡΕΣΚΟ boot marker από το JS render.
# Το uiautomator dump δεν είναι αξιόπιστο σε WebView· το boot.txt είναι.
set -e
PKG=app.intranet.mobile
adb shell am force-stop $PKG
adb shell run-as $PKG rm -f files/crash.txt 2>/dev/null || true
adb shell run-as $PKG rm -f files/boot.txt 2>/dev/null || true
adb logcat -c 2>/dev/null || true
adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
sleep 6
PID=$(adb shell pidof $PKG | tr -d '\r')
if [ -z "$PID" ]; then
  echo "SMOKE FAIL: η διαδικασία δεν ζει" >&2
  adb shell run-as $PKG cat files/crash.txt 2>/dev/null | head -20 >&2
  exit 1
fi
CRASH=$(adb shell run-as $PKG cat files/crash.txt 2>/dev/null | tr -d '\r')
if [ -n "$CRASH" ]; then echo "SMOKE FAIL: crash.txt -> $CRASH" >&2; exit 1; fi
BOOT=$(adb shell run-as $PKG cat files/boot.txt 2>/dev/null | tr -d '\r')
if [ -z "$BOOT" ]; then
  echo "SMOKE FAIL: το JS δεν ολοκλήρωσε boot render (κανένα boot.txt)" >&2
  exit 1
fi
echo "SMOKE OK (pid=$PID, boot=$BOOT)"
