#!/usr/bin/env bash
source "$(dirname "$0")/android-env.sh"
# Fail-closed smoke: pid + απουσία crash + ΦΡΕΣΚΟΣ δείκτης boot (native ή JS).
set -e
PKG=app.intranet.mobile
adb logcat -G 16M 2>/dev/null || true
adb shell am force-stop $PKG
adb shell run-as $PKG rm -f files/boot.txt files/crash.txt 2>/dev/null || true
adb logcat -c 2>/dev/null || true
adb logcat -v time > /tmp/intranet_boot_log.txt 2>&1 &
LP=$!
adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
sleep 8
kill $LP 2>/dev/null || true
PID=$(adb shell pidof $PKG | tr -d '\r')
if [ -z "$PID" ]; then
  echo "SMOKE FAIL: η διαδικασία δεν ζει" >&2
  grep -iE "FATAL|AndroidRuntime" /tmp/intranet_boot_log.txt | tail -20 >&2 || true
  exit 1
fi
CRASH=$(adb shell run-as $PKG cat files/crash.txt 2>/dev/null | tr -d '\r')
if [ -n "$CRASH" ]; then echo "SMOKE FAIL: crash.txt -> $CRASH" >&2; exit 1; fi
BOOT=$(adb shell run-as $PKG cat files/boot.txt 2>/dev/null | tr -d '\r')
if [ -z "$BOOT" ]; then
  echo "SMOKE FAIL: κανένας δείκτης boot" >&2
  grep -iE "BOOT_MARK|Uncaught|Capacitor/Console" /tmp/intranet_boot_log.txt | tail -25 >&2 || true
  exit 1
fi
echo "SMOKE OK (pid=$PID, boot=$BOOT)"
