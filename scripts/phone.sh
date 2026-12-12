#!/usr/bin/env bash
set -eo pipefail
cd "$(dirname "$0")/.."
source scripts/android-env.sh
command -v adb >/dev/null || { echo "ΛΕΙΠΕΙ ΤΟ adb — εγκατάστησε platform-tools ή όρισε ANDROID_HOME"; exit 1; }
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
bash scripts/smoke.sh
