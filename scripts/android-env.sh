#!/usr/bin/env bash
export PATH="/home/god/android-sdk/platform-tools:$PATH"
# Εντοπισμός Android SDK/platform-tools για μη-διαδραστικά κελύφη (npm scripts)
for d in "$ANDROID_HOME" "$ANDROID_SDK_ROOT" "$HOME/Android/Sdk" /usr/lib/android-sdk /opt/android-sdk; do
  if [ -n "$d" ] && [ -x "$d/platform-tools/adb" ]; then
    export ANDROID_HOME="$d"
    export PATH="$d/platform-tools:$PATH"
    break
  fi
done
