import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMusicRepo, musicList } from '../ui/core/musicrepo.js';

const data = {
  creators: [{ id: 'c1', username: 'Miles', deleted: false }, { id: 'c2', username: 'Empty', deleted: false }],
  collections: [{ id: 'p1', name: 'Night', deleted: false }],
  items: [
    { id: 'a1', kind: 'audio', creatorId: 'c1', album: 'Blue', collectionIds: ['p1'], filePath: '/1', deleted: false },
    { id: 'a2', kind: 'audio', creatorId: 'c1', album: 'Blue', collectionIds: [], filePath: '/2', deleted: false },
    { id: 'a3', kind: 'audio', creatorId: 'c1', album: '', collectionIds: [], filePath: '/3', deleted: false },
    { id: 'v1', kind: 'video', creatorId: 'c1', filePath: '/4', deleted: false }
  ]
};

test('musicList: artist/playlist/all φιλτράρουν σωστά', () => {
  assert.equal(musicList(data, 'artist:c1').length, 3);
  assert.equal(musicList(data, 'playlist:p1').length, 1);
  assert.equal(musicList(data, 'all').length, 3);
  assert.equal(musicList(data, null).length, 3);
});

