import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const app = readFileSync('ui/app.js', 'utf8');
const ver = readFileSync('ui/version.js', 'utf8');
test('έκδοση: μία πηγή, κανένα καρφωτό νούμερο στο bridge', () => {
  assert.ok(ver.includes("APP_VERSION = '" + pkg.version + "'"));
  assert.ok(app.includes("from './version.js'"));
  assert.ok(app.includes('buildBridgeSnapshot(store.data, APP_VERSION)'));
  assert.equal(/buildBridgeSnapshot\(store\.data, '\d+\.\d+\.\d+'\)/.test(app), false);
});
