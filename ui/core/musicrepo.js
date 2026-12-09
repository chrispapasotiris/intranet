/* Ξεχωριστό μουσικό αποθετήριο: καλλιτέχνες / άλμπουμ / playlists, ανεξάρτητα από το visual. */
export function buildMusicRepo(data) {
  const audio = data.items.filter(i => !i.deleted && i.kind === 'audio' && i.filePath);
  const artists = data.creators.filter(c => !c.deleted)
    .map(c => ({ id: c.id, name: c.username, count: audio.filter(i => i.creatorId === c.id).length }))
    .filter(a => a.count)
    .sort((a, b) => a.name.localeCompare(b.name, 'el'));
  const albumsMap = new Map();
  for (const i of audio) {
    const key = (i.creatorId || '') + '|' + (i.album || 'Χωρίς άλμπουμ');
    if (!albumsMap.has(key)) albumsMap.set(key, { key, name: i.album || 'Χωρίς άλμπουμ', artist: (data.creators.find(c => c.id === i.creatorId) || {}).username || '', count: 0 });
    albumsMap.get(key).count++;
  }
  const playlists = data.collections.filter(c => !c.deleted)
    .map(c => ({ id: c.id, name: c.name, count: audio.filter(i => (i.collectionIds || []).includes(c.id)).length }))
    .filter(p => p.count);
  const albums = [...albumsMap.values()].sort((a, b) => a.name.localeCompare(b.name, 'el'));
  const playlistsSorted = playlists.slice().sort((a, b) => a.name.localeCompare(b.name, 'el'));
  return { artists, albums, playlists: playlistsSorted, all: audio.length };
}
export function musicList(data, sel) {
  const audio = data.items.filter(i => !i.deleted && i.kind === 'audio' && i.filePath);
  if (sel === 'favorites') return audio.filter(i => i.starred);
  if (!sel || sel === 'all') return audio;
  if (sel.indexOf('artist:') === 0) return audio.filter(i => i.creatorId === sel.slice(7));
  if (sel.indexOf('playlist:') === 0) return audio.filter(i => (i.collectionIds || []).includes(sel.slice(9)));
  if (sel.indexOf('album:') === 0) {
    const key = sel.slice(6);
    return audio.filter(i => ((i.creatorId || '') + '|' + (i.album || 'Χωρίς άλμπουμ')) === key);
  }
  return audio;
}
