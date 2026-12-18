// Γράφει το ui/version.js από το package.json, ώστε η έκδοση να έχει μία πηγή.
import { readFileSync, writeFileSync } from 'node:fs';
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const out = "// Παράγεται από το scripts/sync-version.mjs. Μία πηγή έκδοσης: package.json.\n"
  + "export const APP_VERSION = '" + pkg.version + "';\n";
const cur = readFileSync('ui/version.js', 'utf8');
if (cur !== out) { writeFileSync('ui/version.js', out); console.log('version: ' + pkg.version); }
else console.log('version: ήδη συγχρονισμένο ' + pkg.version);
