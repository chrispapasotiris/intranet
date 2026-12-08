import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractUrl } from '../ui/core/share.js';

test('βρίσκει url μέσα σε μικτό κείμενο/caption', () => {
  assert.equal(extractUrl('δες αυτό https://youtu.be/abc123?t=42 🔥'), 'https://youtu.be/abc123?t=42');
});
test('κόβει trailing标点 χωρίς να πειράζει query', () => {
  assert.equal(extractUrl('κοίτα https://x.com/a/status/1, λέει'), 'https://x.com/a/status/1');
});
test('κείμενο χωρίς url → null', () => {
  assert.equal(extractUrl('απλά λόγια'), null);
  assert.equal(extractUrl(''), null);
});
