import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findDuplicate } from '../ui/core/dedupe.js';

const item = (sha, size, dur) => ({ sha256: sha, sizeBytes: size, durationMs: dur, deleted: false });

test('ίδιο hash → exact duplicate', () => {
  assert.equal(findDuplicate([item('aa', 100, 5000)], { sha256: 'aa', sizeBytes: 100, durationMs: 5000 }).type, 'exact');
});
test('ίδιο μέγεθος+διάρκεια, διαφορετικό hash → ΟΧΙ duplicate', () => {
  const r = findDuplicate([item('aa', 100, 5000)], { sha256: 'bb', sizeBytes: 100, durationMs: 5000 });
  assert.equal(r.type, 'none');
  assert.equal(r.note, 'same-size-duration');
});
test('tombstone δεν μετράει ως duplicate', () => {
  const dead = { ...item('aa', 100, 5000), deleted: true };
  assert.equal(findDuplicate([dead], { sha256: 'aa', sizeBytes: 100, durationMs: 5000 }).type, 'none');
});
test('εικόνες: ίδιο hash → exact, χωρίς διάρκεια', () => {
  assert.equal(findDuplicate([item('cc', 2048, 0)], { sha256: 'cc', sizeBytes: 2048, durationMs: 0 }).type, 'exact');
});
