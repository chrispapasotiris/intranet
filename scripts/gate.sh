#!/usr/bin/env bash
set -eo pipefail
cd "$(dirname "$0")/.."
echo "=== ΔΙΑΘΕΣΙΜΗ ΜΝΗΜΗ ΠΡΙΝ ==="
free -m | head -2
source scripts/android-env.sh
pkill -f GradleDaemon 2>/dev/null || true
npm run lint
npm test
npm run apk
npm run phone
echo "=== ΟΛΑ ΠΡΑΣΙΝΑ ==="
