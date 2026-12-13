import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BRIDGE_VERSION, buildSnapshot, publicItem, filterItems, reportPatch, parseCall, sessions, uri } from '../ui/core/bridge.js';
const d = {
  creators: [{ id: 'c1', username: 'muse', categoryId: 'k1' }, { id: 'c2', username: 'x' }],
  categories: [{ id: 'k1', name: 'rock' }],
  items: [
    { id: 'v1', kind: 'video', title: 'a', creatorId: 'c1', starred: true, filePath: '/a/v.mp4', notes: 'SECRET', ocrText: 'SECRET' },
    { id: 'v2', kind: 'video', title: 'b', creatorId: 'c1', seenAt: '2026-01-01', filePath: '/a/w.mp4', collectionIds: ['s1'] },
    { id: 'a1', kind: 'audio', title: 's1', creatorId: 'c1', filePath: '/a/s.mp3', durationMs: 2000, starred: true },
    { id: 'a2', kind: 'audio', title: 's2', creatorId: 'c1', filePath: '/a/t.mp3', durationMs: 3000 },
    { id: 'd1', kind: 'audio', title: 'del', creatorId: 'c1', filePath: '/a/d.mp3', deleted: true }
  ]
};
const s = buildSnapshot(d, '1.3.1');
test('version και whitelist: χωρίς notes/ocrText/filePath', () => {
  assert.equal(s.bridge, BRIDGE_VERSION);
  const j = JSON.stringify(publicItem(s.items[0]));
  for (const bad of ['SECRET', 'notes', 'ocrText', 'filePath', '/a/v.mp4']) assert.equal(j.includes(bad), false, bad);
  assert.equal(publicItem(s.items[0]).streamUri, uri('stream', 'v1'));
});
test('tombstones έξω, artist folder = όλα τα tracks με άθροισμα', () => {
  assert.equal(s.items.some(i => i.id === 'd1'), false);
  const a = s.artists.find(x => x.id === 'c1');
  assert.equal(a.trackCount, 2);
  assert.equal(a.durationMs, 5000);
  assert.deepEqual(filterItems(s.items, { kind: 'audio', artistId: 'c1' }).map(i => i.id), ['a1', 'a2']);
});
test('φίλτρα: favorites/category/collection/unseenOnly', () => {
  assert.deepEqual(filterItems(s.items, { kind: 'video', source: 'favorites' }).map(i => i.id), ['v1']);
  assert.deepEqual(filterItems(s.items, { kind: 'video', source: 'category', id: 'k1' }).map(i => i.id), ['v1', 'v2']);
  assert.deepEqual(filterItems(s.items, { kind: 'video', source: 'collection', id: 's1' }).map(i => i.id), ['v2']);
  assert.deepEqual(filterItems(s.items, { kind: 'video', unseenOnly: true }).map(i => i.id), ['v1']);
});
test('όρια και άκυρες κλήσεις', () => {
  assert.ok(filterItems(s.items, { kind: 'audio', limit: 9999 }).length <= 200);
  assert.equal(parseCall('nope', '{}').error, 'bad_request');
  assert.equal(parseCall('videos', '{bad').error, 'bad_request');
  assert.equal(parseCall('videos', '{"limit":0}').error, 'bad_request');
  assert.equal(parseCall('videos', '{"source":"x"}').error, 'bad_request');
  assert.equal(parseCall('audio', '{"artistId":"c1"}').method, 'audio');
});
test('report και sessions', () => {
  const p = reportPatch({}, { positionMs: 1200.6, completed: true });
  assert.equal(p.positionMs, 1201);
  assert.ok(p.seenAt && p.lastPlayedAt);
  assert.equal(reportPatch({ seenAt: 'x' }, { completed: true }).seenAt, undefined);
  const r = sessions(1000);
  r.grant('app.rhythmos', 'v1', 0);
  assert.equal(r.has('app.rhythmos', 'v1'), true);
  assert.equal(r.purge(5000), 0);
  r.grant('app.rhythmos', 'v2', 9000);
  r.revoke('app.rhythmos');
  assert.equal(r.has('app.rhythmos', 'v2'), false);
});
