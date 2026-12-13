#!/usr/bin/env bash
# Τρέχει οτιδήποτε με χαμηλή προτεραιότητα και σκληρή οροφή μνήμης.
set -eo pipefail
AVAIL=$(awk '/MemAvailable/{print int($2/1024)}' /proc/meminfo)
echo "διαθέσιμη RAM: ${AVAIL}MB"
if [ "$AVAIL" -lt 1200 ]; then
  echo "ΛΙΓΗ RAM — κλείσε browser/άλλα πριν από build"
  exit 1
fi
if command -v systemd-run >/dev/null 2>&1; then
  exec systemd-run --user --scope -q -p MemoryMax=3G -p MemoryHigh=2500M -p CPUQuota=150% \
    nice -n 19 ionice -c3 "$@"
fi
exec nice -n 19 ionice -c3 "$@"
