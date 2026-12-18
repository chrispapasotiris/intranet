// Μία πηγή έκδοσης: package.json → ui/version.js και android versionName/versionCode.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const V = pkg.version;
const js = "// Παράγεται από το scripts/sync-version.mjs. Μία πηγή έκδοσης: package.json.\n"
  + "export const APP_VERSION = '" + V + "';\n";
if (readFileSync('ui/version.js', 'utf8') !== js) {
  writeFileSync('ui/version.js', js);
  console.log('version.js: ' + V);
}
const p = V.split('.').map(Number);
const target = p[0] * 10000 + p[1] * 100 + p[2];
const path = existsSync('android/app/build.gradle') ? 'android/app/build.gradle' : 'android/app/build.gradle.kts';
let g = readFileSync(path, 'utf8');
const before = g;
g = g.replace(/versionName(\s*=?\s*)"[^"]*"/, 'versionName$1"' + V + '"');
const m = g.match(/versionCode\s*=?\s*(\d+)/);
const cur = m ? Number(m[1]) : 0;
if (target > cur) g = g.replace(/versionCode(\s*=?\s*)\d+/, 'versionCode$1' + target);
if (g !== before) {
  writeFileSync(path, g);
  console.log('gradle: ' + V + ' / versionCode ' + Math.max(cur, target));
} else {
  console.log('gradle: ήδη συγχρονισμένο ' + V);
}
