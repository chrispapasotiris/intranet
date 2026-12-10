import { test } from 'node:test';
import assert from 'node:assert/strict';
import { releaseAssetDigest } from '../ui/core/updatedigest.js';
const rel = { tag_name: 'v1.1.0', assets: [{ name: 'app-release.apk', state: 'uploaded', digest: 'sha256:' + 'ab'.repeat(32) }] };
test('έγκυρο digest → επιστρέφεται lowercase', () => {
  assert.equal(releaseAssetDigest(rel, 'v1.1.0', 'app-release.apk'), 'ab'.repeat(32));
});
test('λάθος tag / λείπον asset / λείπον digest → fail-closed', () => {
  assert.throws(() => releaseAssetDigest(rel, 'v9.9.9', 'app-release.apk'));
  assert.throws(() => releaseAssetDigest(rel, 'v1.1.0', 'other.apk'));
  assert.throws(() => releaseAssetDigest({ tag_name: 'v1.1.0', assets: [{ name: 'app-release.apk', state: 'uploaded' }] }, 'v1.1.0', 'app-release.apk'));
});
