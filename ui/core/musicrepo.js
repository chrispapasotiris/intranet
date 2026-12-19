/* Μουσικό αποθετήριο: καλλιτέχνες και playlists. Χωρίς άλμπουμ. */
export function buildMusicRepo(data) {
  const audio = data.items.filter(i => !i.deleted && i.kind === 'audio' && i.filePath);
  const artists = data.creators.filter(c => !c.deleted)
    .map(c => ({ id: c.id, name: c.username, count: audio.filter(i => i.creatorId === c.id).length }))
    .filter(a => a.count)
    .sort((a, b) => a.name.localeCompare(b.name, 'el'));
  const playlists = data.collections.filter(c => !c.deleted)
    .map(c => ({ id: c.id, name: c.name, count: audio.filter(i => (i.collectionIds || []).includes(c.id)).length }))
    .filter(p => p.count);
  const playlistsSorted = playlists.slice().sort((a, b) => a.name.localeCompare(b.name, 'el'));
  return { artists, playlists: playlistsSorted, all: audio.length };
}
export function musicList(data, sel) {
  const audio = data.items.filter(i => !i.deleted && i.kind === 'audio' && i.filePath);
  if (sel === 'favorites') return audio.filter(i => i.starred);
  if (!sel || sel === 'all') return audio;
  if (sel.indexOf('artist:') === 0) return audio.filter(i => i.creatorId === sel.slice(7));
  if (sel.indexOf('playlist:') === 0) return audio.filter(i => (i.collectionIds || []).includes(sel.slice(9)));
  return audio;
}
