/* Επιλεκτική ροή προς άλλες εφαρμογές (ρυθμός): ΜΟΝΟ ό,τι επιτρέψει ο χρήστης.
 * Χωρίς σημειώσεις/OCR/διαδρομές αρχείων — μόνο μεταδεδομένα + deep link. */
export const SHARE_VERSION = 1;
export function buildSharePayload(data, source) {
  const live = data.items.filter(i => !i.deleted && (i.kind === 'video' || i.kind === 'image'));
  const creatorOf = i => data.creators.find(c => c.id === i.creatorId && !c.deleted) || null;
  const catName = id => (data.categories.find(c => c.id === id && !c.deleted) || {}).name || null;
  let picked;
  if (source.type === 'category') picked = live.filter(i => (creatorOf(i) || {}).categoryId === source.id);
  else if (source.type === 'collection') picked = live.filter(i => (i.collectionIds || []).includes(source.id));
  else picked = live.filter(i => i.starred);
  return {
    app: 'intranet-share',
    version: SHARE_VERSION,
    exportedAt: new Date().toISOString(),
    source: { type: source.type, id: source.id || null, name: source.name || null },
    deepLink: 'intranet://item/',
    categories: data.categories.filter(c => !c.deleted).map(c => ({ id: c.id, name: c.name })),
    collections: data.collections.filter(c => !c.deleted).map(c => ({ id: c.id, name: c.name })),
    items: picked.map(i => ({
      id: i.id, kind: i.kind, title: i.title, sha256: i.sha256,
      creatorId: i.creatorId, creator: (creatorOf(i) || {}).username || null,
      categoryId: (creatorOf(i) || {}).categoryId || null,
      categoryName: catName((creatorOf(i) || {}).categoryId),
      collections: (i.collectionIds || []).map(id => (data.collections.find(c => c.id === id && !c.deleted) || {}).name).filter(Boolean),
      durationMs: i.durationMs || 0, sizeBytes: i.sizeBytes || 0,
      seen: !!i.seenAt, url: i.url || null
    }))
  };
}
