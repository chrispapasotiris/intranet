import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const s = readFileSync('ui/app.js', 'utf8');
test('wiring: snapshot γράφεται μόνο με ρητή συγκατάθεση', () => {
  assert.ok(s.includes("from './core/bridge.js'"));
  assert.ok(s.includes('function syncBridgeSnapshot'));
  assert.ok(s.includes('prefs.bridgeProvider !== true'));
  assert.ok(s.includes("path: 'bridge/snapshot.json'"));
  assert.ok(s.includes('syncBridgeSnapshot();\n}'));
});
test('wiring: reports εφαρμόζονται μόνο από το Intranet', () => {
  assert.ok(s.includes('function ingestBridgeReports'));
  assert.ok(s.includes("path: 'bridge/reports.jsonl'"));
  assert.ok(s.includes('reportPatch(it, rep)'));
  assert.ok(s.includes("on('br_provider'"));
});
test('provider αρχείο υπάρχει (B2)', () => {
  assert.ok(existsSync('android/app/src/main/java/app/intranet/mobile/BridgeProvider.java'));
});
