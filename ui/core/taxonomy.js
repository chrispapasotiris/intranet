export const TAX_KINDS = ['genre', 'lang'];
export const taxField = kind => kind === 'genre' ? 'genreIds' : 'langIds';
export function taxonomies(data, kind) { return (data.categories || []).filter(c => !c.deleted && c.kind === kind); }
export function createTaxon(name, kind, now) {
  const n = String(name || '').trim();
  if (!n) throw new Error('Απαιτείται όνομα');
  if (!TAX_KINDS.includes(kind)) throw new Error('Άγνωστος τύπος');
  const t = now || new Date().toISOString();
  return { id: kind + '-' + n.toLowerCase().replace(/\s+/g, '-') + '-' + Math.random().toString(36).slice(2, 8), name: n, color: kind === 'genre' ? '#c2499f' : '#12808c', kind, deleted: false, createdAt: t, updatedAt: t };
}
export function assignTaxon(data, kind, taxonId, sel) {
  const f = taxField(kind);
  const creatorIds = new Set(sel.creatorIds || []);
  const itemIds = new Set(sel.itemIds || []);
  const creators = (data.creators || []).map(c => {
    if (!creatorIds.has(c.id)) return c;
    const ids = Array.from(new Set([...(c[f] || []), taxonId]));
    return { ...c, [f]: ids, updatedAt: new Date().toISOString() };
  });
  const touchedCreators = new Set(creators.filter(c => creatorIds.has(c.id)).map(c => c.id));
  const items = (data.items || []).map(i => {
    const viaCreator = i.kind === 'audio' && touchedCreators.has(i.creatorId);
    if (!itemIds.has(i.id) && !viaCreator) return i;
    const ids = Array.from(new Set([...(i[f] || []), taxonId]));
    return { ...i, [f]: ids, updatedAt: new Date().toISOString() };
  });
  return { creators, items };
}
export function convertTaxon(data, taxonId, newKind) {
  if (!TAX_KINDS.includes(newKind)) throw new Error('Άγνωστος τύπος');
  const t = (data.categories || []).find(c => c.id === taxonId);
  if (!t) throw new Error('Άγνωστη καταχώρηση');
  const from = taxField(t.kind);
  const to = taxField(newKind);
  const cats = data.categories || [];
  const crs = data.creators || [];
  const its = data.items || [];
  if (from === to) return { categories: cats, creators: crs, items: its };
  const now = new Date().toISOString();
  const move = r => {
    if (!(r[from] || []).includes(taxonId)) return r;
    return { ...r, [from]: r[from].filter(x => x !== taxonId), [to]: Array.from(new Set([...(r[to] || []), taxonId])), updatedAt: now };
  };
  return {
    categories: cats.map(c => c.id === taxonId ? { ...c, kind: newKind, color: newKind === 'genre' ? '#c2499f' : '#12808c', updatedAt: now } : c),
    creators: crs.map(move),
    items: its.map(move)
  };
}
export function tracksForTaxon(data, kind, taxonId) {
  const f = taxField(kind);
  const cr = new Map((data.creators || []).map(c => [c.id, c]));
  return (data.items || []).filter(i => !i.deleted && i.kind === 'audio' && i.filePath &&
    ((i[f] || []).includes(taxonId) || ((cr.get(i.creatorId) || {})[f] || []).includes(taxonId)));
}
export function taxonCounts(data, kind) {
  const out = {};
  for (const t of taxonomies(data, kind)) out[t.id] = tracksForTaxon(data, kind, t.id).length;
  return out;
}
export function removeTaxon(data, taxonId) {
  const f = taxField((data.categories || []).find(c => c.id === taxonId)?.kind || 'genre');
  return {
    categories: (data.categories || []).map(c => c.id === taxonId ? { ...c, deleted: true, updatedAt: new Date().toISOString() } : c),
    creators: (data.creators || []).map(c => (c[f] || []).includes(taxonId) ? { ...c, [f]: c[f].filter(x => x !== taxonId) } : c),
    items: (data.items || []).map(i => (i[f] || []).includes(taxonId) ? { ...i, [f]: i[f].filter(x => x !== taxonId) } : i),
  };
}
