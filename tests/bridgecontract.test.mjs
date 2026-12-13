import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
test('manifest: signature permission + exported provider με grants', () => {
  const m = readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
  assert.ok(m.includes('android:name="app.intranet.mobile.permission.BRIDGE"'));
  assert.ok(m.includes('android:protectionLevel="signature"'));
  assert.ok(m.includes('app.intranet.mobile.BridgeProvider'));
  assert.ok(m.includes('android:authorities="app.intranet.mobile.bridge"'));
  assert.ok(m.includes('android:grantUriPermissions="true"'));
});
test('provider: read-only ροή, grants/revoke, καμία διαρροή ιδιωτικών πεδίων', () => {
  const j = readFileSync('android/app/src/main/java/app/intranet/mobile/BridgeProvider.java', 'utf8');
  for (const s of ['MODE_READ_ONLY', 'enforceCallingPermission', 'grantUriPermission',
                   'revokeUriPermission', 'UnsupportedOperationException', 'MAX_LIMIT'])
    assert.ok(j.includes(s), s);
  assert.equal(j.includes('ocrText'), false);
  assert.equal(j.includes('"notes"'), false);
});
