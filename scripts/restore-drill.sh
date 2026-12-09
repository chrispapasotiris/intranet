#!/usr/bin/env bash
# Restore drill: αποδεικνύει ότι ένα backup ξαναφορτώνει σε ΚΑΘΑρή συσκευή.
# Χειροκίνητα βήματα σημειώνονται· το script επαληθεύει σχήμα/μετρήσεις και ζωή μετά.
set -e
PKG=app.intranet.mobile
B=${1:-/tmp/intranet-backup.json}
test -f "$B" || { echo "Λείπει backup: $B (Ρυθμίσεις → Backup JSON → αποθήκευση στο laptop)"; exit 1; }
node -e 'const d=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const o=d.data||d;for(const k of ["items","creators","categories"])if(!Array.isArray(o[k])){console.error("Λείπει "+k);process.exit(1)}console.log("σχήμα OK:",o.items.length,"items,",o.creators.length,"creators")' "$B"
echo ">> ΤΩΡΑ: Ρυθμίσεις → Εισαγωγή backup στη συσκευή (ή pm clear + εισαγωγή για άδεια συσκευή)."
echo ">> Μετά τρέξε: bash scripts/smoke.sh"
