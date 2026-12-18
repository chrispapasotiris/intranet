import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const app = readFileSync('ui/app.js', 'utf8');
const ver = readFileSync('ui/version.js', 'utf8');
const gp = existsSync('android/app/build.gradle') ? 'android/app/build.gradle' : 'android/app/build.gradle.kts';
const gradle = readFileSync(gp, 'utf8');
test('έκδοση: μία πηγή για JS και Android', () => {
  assert.ok(ver.includes("APP_VERSION = '" + pkg.version + "'"));
  assert.ok(app.includes("from './version.js'"));
  assert.ok(app.includes('buildBridgeSnapshot(store.data, APP_VERSION)'));
  assert.equal(/buildBridgeSnapshot\(store\.data, '\d+\.\d+\.\d+'\)/.test(app), false);
  const esc = pkg.version.replace(/\./g, '\\.');
  assert.ok(new RegExp('versionName\\s*=?\\s*"' + esc + '"').test(gradle), 'versionName != package.json');
});
test('versionCode: μονοτονικό, ποτέ υποβάθμιση', () => {
  const p = pkg.version.split('.').map(Number);
  const target = p[0] * 10000 + p[1] * 100 + p[2];
  const m = gradle.match(/versionCode\s*=?\s*(\d+)/);
  assert.ok(m, 'δεν βρέθηκε versionCode');
  assert.ok(Number(m[1]) >= target, 'versionCode ' + m[1] + ' < ' + target);
});
