import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSharePayload, SHARE_VERSION } from '../ui/core/sharefeed.js';

const data = {
  creators: [{ id: 'c1', username: 'remy', categoryId: 'k1', deleted: false }, { id: 'c2', username: 'other', categoryId: 'k2', deleted: false }],
  categories: [{ id: 'k1', name: 'engineering', deleted: false }, { id: 'k2', name: 'misc', deleted: false }],
  collections: [{ id: 's1', name: 'top', deleted: false }],
  items: [
    { id: 'i1', kind: 'video', title: 'a', sha256: 'x', creatorId: 'c1', starred: true, collectionIds: ['s1'], notes: 'ΙΔΙΩΤΙΚΟ', ocrText: 'ΙΔΙΩΤΙΚΟ', deleted: false },
    { id: 'i2', kind: 'video', title: 'b', sha256: 'y', creatorId: 'c1', starred: false, collectionIds: [], deleted: false },
    { id: 'i3', kind: 'image', title: 'c', sha256: 'z', creatorId: 'c2', starred: true, collectionIds: [], deleted: false },
    { id: 'i4', kind: 'video', title: 'del', sha256: 'w', creatorId: 'c1', starred: true, deleted: true }
  ]
};

test('favorites: μόνο starred, όχι tombstones', () => {
  const p = buildSharePayload(data, { type: 'favorites' });
  assert.deepEqual(p.items.map(i => i.id), ['i1', 'i3']);
});
test('category: φιλτράρει μέσω δημιουργού', () => {
  const p = buildSharePayload(data, { type: 'category', id: 'k1' });
  assert.deepEqual(p.items.map(i => i.id), ['i1', 'i2']);
});
test('collection: φιλτράρει μέσω ένταξης', () => {
  const p = buildSharePayload(data, { type: 'collection', id: 's1' });
  assert.deepEqual(p.items.map(i => i.id), ['i1']);
});
test('σχήμα: version σταθερό, χωρίς notes/ocr/διαδρομές', () => {
  const p = buildSharePayload(data, { type: 'favorites' });
  assert.equal(p.version, SHARE_VERSION);
  assert.equal(p.app, 'intranet-share');
  assert.equal(p.deepLink, 'intranet://item/');
  const s = JSON.stringify(p);
  assert.ok(!s.includes('ΙΔΙΩΤΙΚΟ'));
  assert.ok(!s.includes('filePath'));
  assert.ok(!s.includes('notes'));
});
