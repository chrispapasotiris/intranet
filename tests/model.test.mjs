import { test } from 'node:test';
import assert from 'node:assert/strict';
import { uid, createCreator, createCategory, createItem, normalizeStamps, softDelete, restore, EPOCH } from '../ui/core/model.js';

test('uid μοναδικό', () => {
  const s = new Set(Array.from({ length: 1000 }, uid));
  assert.equal(s.size, 1000);
});
test('creator απαιτεί username', () => {
  assert.throws(() => createCreator({}), /username/);
  assert.equal(createCreator({ username: '  tech  ' }).username, 'tech');
});
test('category απαιτεί όνομα, έγκυρο χρώμα', () => {
  assert.throws(() => createCategory({}), /name/);
  assert.equal(createCategory({ name: 'engineering', color: '#AABBCC' }).color, '#aabbcc');
});
test('item απορρίπτει άγνωστο kind, δέχεται video/image/audio/link', () => {
  assert.throws(() => createItem({ kind: 'podcast' }), /kind/);
  assert.equal(createItem({ kind: 'audio' }).kind, 'audio');
  assert.equal(createItem({ kind: 'video' }).kind, 'video');
  assert.equal(createItem({ kind: 'image', mime: 'image/jpeg' }).mime, 'image/jpeg');
  assert.equal(createItem({ kind: 'link', url: 'https://x.com/a/status/1' }).status, 'linked');
});
test('normalizeStamps διατηρεί υπάρχουσες χρονοσφραγίδες', () => {
  const old = '2020-01-01T00:00:00.000Z';
  assert.equal(normalizeStamps({ updatedAt: old, createdAt: old }).updatedAt, old);
});
test('λείπουσα χρονοσφραγίδα → EPOCH, όχι τώρα', () => {
  assert.equal(normalizeStamps({}).updatedAt, EPOCH);
});
test('deleted διατηρείται μέσα από normalize', () => {
  assert.equal(normalizeStamps({ deleted: true }).deleted, true);
});
test('softDelete → tombstone, restore αντιστρέφει', () => {
  const c = createCreator({ username: 'a' });
  const d = softDelete(c);
  assert.equal(d.deleted, true);
  assert.ok(Date.parse(d.updatedAt) >= Date.parse(c.updatedAt));
  assert.equal(restore(d).deleted, false);
});
test('sha256 και durationMs περνούν στο item', () => {
  const i = createItem({ kind: 'video', sha256: 'ab'.repeat(32), durationMs: 5000 });
  assert.equal(i.sha256.length, 64);
  assert.equal(i.durationMs, 5000);
});
