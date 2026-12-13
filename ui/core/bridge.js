/* Γέφυρα προς ρυθμό v2: whitelist μεταδεδομένα + read-only ροές.
 * Αρχεία και βάση μένουν στο Intranet· ο πελάτης δεν γράφει τίποτα. */
export const BRIDGE_VERSION = 2;
export const AUTHORITY = 'app.intranet.mobile.bridge';
export const PERMISSION = 'app.intranet.mobile.permission.BRIDGE';
export const MAX_LIMIT = 200;
const MIME = { audio: 'audio/mpeg', video: 'video/mp4', image: 'image/jpeg' };
export const uri = (kind, id) => 'content://' + AUTHORITY + '/' + kind + '/' + id;
export function publicItem(i) {
  return {
    id: i.id, kind: i.kind, title: i.title, artist: i.artist || null,
    artistId: i.artistId || null, category: i.category || null, categoryId: i.categoryId || null,
    collections: i.collections || [], durationMs: i.durationMs || 0, sizeBytes: i.sizeBytes || 0,
    seen: !!i.seen, starred: !!i.starred, mime: i.mime || MIME[i.kind] || 'application/octet-stream',
    streamUri: uri('stream', i.id), artUri: uri('art', i.id)
  };
}
export function buildSnapshot(data, version) {
  const cr = (data.creators || []).filter(c => !c.deleted);
  const ct = (data.categories || []).filter(c => !c.deleted);
  const items = (data.items || []).filter(i => !i.deleted && i.filePath).map(i => {
    const c = cr.find(x => x.id === i.creatorId) || null;
    return {
      id: i.id, kind: i.kind, title: i.title || '', artist: c ? c.username : null,
      artistId: i.creatorId || null, categoryId: c ? c.categoryId || null : null,
      category: c ? (ct.find(x => x.id === c.categoryId) || {}).name || null : null,
      collections: i.collectionIds || [], durationMs: i.durationMs || 0, sizeBytes: i.sizeBytes || 0,
      seen: !!i.seenAt, starred: !!i.starred, mime: MIME[i.kind] || 'application/octet-stream',
      path: i.filePath, artPath: i.coverPath || null
    };
  });
  const aud = items.filter(i => i.kind === 'audio');
  return {
    bridge: BRIDGE_VERSION, app: 'intranet', version: version || '',
    generatedAt: new Date().toISOString(),
    categories: ct.map(c => ({ id: c.id, name: c.name, count: items.filter(i => i.categoryId === c.id).length })),
    artists: cr.filter(c => aud.some(i => i.artistId === c.id)).map(c => {
      const t = aud.filter(i => i.artistId === c.id);
      return { id: c.id, name: c.username, trackCount: t.length, durationMs: t.reduce((s, i) => s + i.durationMs, 0) };
    }),
    items
  };
}
export const buildBridgeSnapshot = buildSnapshot;
export function filterItems(items, o) {
  o = o || {};
  const lim = Math.max(1, Math.min(MAX_LIMIT, o.limit || 50));
  const out = [];
  for (const i of items) {
    if (o.kind && i.kind !== o.kind) continue;
    if ((o.favorites || o.source === 'favorites') && !i.starred) continue;
    if (o.unseenOnly && i.seen) continue;
    if (o.source === 'category' && i.categoryId !== o.id) continue;
    if (o.source === 'collection' && !(i.collections || []).includes(o.id)) continue;
    if (o.artistId && i.artistId !== o.artistId) continue;
    out.push(i);
    if (out.length >= lim) break;
  }
  return out;
}
export function reportPatch(item, r) {
  const now = new Date().toISOString();
  const p = { lastPlayedAt: now };
  if (typeof r.positionMs === 'number' && r.positionMs >= 0) p.positionMs = Math.round(r.positionMs);
  if (r.completed && !item.seenAt) p.seenAt = now;
  return p;
}
export function parseCall(method, json) {
  const ok = ['handshake', 'categories', 'artists', 'videos', 'audio', 'item', 'report', 'endSession'];
  if (ok.indexOf(method) < 0) return { error: 'bad_request' };
  let a = {};
  try { a = json ? JSON.parse(json) : {}; } catch { return { error: 'bad_request' }; }
  if (a.limit !== undefined && (typeof a.limit !== 'number' || a.limit < 1)) return { error: 'bad_request' };
  if (a.source && ['favorites', 'category', 'collection'].indexOf(a.source) < 0) return { error: 'bad_request' };
  return { method, args: a };
}
export function sessions(ttl) {
  const m = new Map();
  const t = ttl || 43200000;
  const at = n => (typeof n === 'number' ? n : Date.now());
  return {
    grant(p, id, now) {
      const s = m.get(p) || { at: at(now), ids: new Set() };
      s.at = at(now); s.ids.add(id); m.set(p, s);
    },
    has(p, id) { const s = m.get(p); return !!s && s.ids.has(id); },
    revoke(p) { m.delete(p); },
    purge(now) { const n = at(now); for (const [k, v] of m) if (n - v.at > t) m.delete(k); return m.size; }
  };
}
