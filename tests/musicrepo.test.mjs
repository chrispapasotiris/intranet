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

test('αποθετήριο: μετράει μόνο ήχους, κρύβει άδειους καλλιτέχνες', () => {
  const r = buildMusicRepo(data);
  assert.deepEqual(r.artists.map(a => a.name), ['Miles']);
  assert.equal(r.all, 3);
  assert.equal(r.albums.length, 2);
  assert.equal(r.playlists[0].count, 1);
});
test('album key: ομαδοποίηση ανά καλλιτέχνη+άλμπουμ, κενό → Χωρίς άλμπουμ', () => {
  const r = buildMusicRepo(data);
  const blue = r.albums.find(a => a.name === 'Blue');
  assert.equal(blue.count, 2);
  assert.equal(musicList(data, 'album:' + blue.key).length, 2);
  assert.equal(musicList(data, 'album:' + r.albums.find(a => a.name === 'Χωρίς άλμπουμ').key).length, 1);
});
test('musicList: artist/playlist/all φιλτράρουν σωστά', () => {
  assert.equal(musicList(data, 'artist:c1').length, 3);
  assert.equal(musicList(data, 'playlist:p1').length, 1);
  assert.equal(musicList(data, 'all').length, 3);
  assert.equal(musicList(data, null).length, 3);
});

test('αλφαβητική σειρά σε καλλιτέχνες/άλμπουμ/playlists και favorites filter', () => {
  const d = {
    creators: [{ id: 'c1', username: 'Ζέτα', deleted: false }, { id: 'c2', username: 'Άλφα', deleted: false }],
    collections: [{ id: 'p1', name: 'Ωμέγα', deleted: false }, { id: 'p2', name: 'Άλφα', deleted: false }],
    items: [
      { id: 'a1', kind: 'audio', creatorId: 'c1', album: 'β', collectionIds: ['p1'], filePath: '/1', starred: true, deleted: false },
      { id: 'a2', kind: 'audio', creatorId: 'c2', album: 'α', collectionIds: ['p2'], filePath: '/2', starred: false, deleted: false }
    ]
  };
  const r = buildMusicRepo(d);
  assert.deepEqual(r.artists.map(a => a.name), ['Άλφα', 'Ζέτα']);
  assert.deepEqual(r.albums.map(a => a.name), ['α', 'β']);
  assert.deepEqual(r.playlists.map(p => p.name), ['Άλφα', 'Ωμέγα']);
  assert.deepEqual(musicList(d, 'favorites').map(i => i.id), ['a1']);
});
