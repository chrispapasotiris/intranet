import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify } from '../ui/core/classify.js';
import { createItem } from '../ui/core/model.js';
import { buildSharePayload } from '../ui/core/sharefeed.js';

test('classify: audio mime και επεκτάσεις', () => {
  assert.equal(classify('audio/mpeg', 'x.bin'), 'audio');
  assert.equal(classify('', 'track.flac'), 'audio');
  assert.equal(classify('', 'song.M4A'), 'audio');
});
test('model: audio kind + album/cover/lastPlayed defaults', () => {
  const i = createItem({ kind: 'audio', album: 'Kind of Blue', coverPath: '/x.cover.jpg' });
  assert.equal(i.kind, 'audio');
  assert.equal(i.album, 'Kind of Blue');
  assert.equal(i.coverPath, '/x.cover.jpg');
  assert.equal(i.lastPlayedAt, '');
});
test('share feed v1: το audio δεν διαρρέει προς ρυθμό', () => {
  const p = buildSharePayload({ creators: [], categories: [], collections: [], items: [{ id: 'a', kind: 'audio', starred: true, deleted: false }] }, { type: 'favorites' });
  assert.equal(p.items.length, 0);
});
