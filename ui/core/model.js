export const SCHEMA_VERSION = 1;
export const EPOCH = '1970-01-01T00:00:00.000Z';

export function uid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) + '-' + Math.random().toString(36).slice(2);
}

const isStamp = v => typeof v === 'string' && !Number.isNaN(Date.parse(v));

export function normalizeStamps(rec) {
  return {
    ...rec,
    createdAt: isStamp(rec.createdAt) ? rec.createdAt : EPOCH,
    updatedAt: isStamp(rec.updatedAt) ? rec.updatedAt : EPOCH,
    deleted: rec.deleted === true
  };
}

function reqString(v, label, max) {
  const s = String(v ?? '').trim();
  if (!s) throw new Error('Λείπει: ' + label);
  if (s.length > max) throw new Error('Πολύ μεγάλο: ' + label);
  return s;
}
const optString = (v, max) => String(v ?? '').trim().slice(0, max);

export function createCreator(input = {}) {
  const now = new Date().toISOString();
  return normalizeStamps({
    id: input.id || uid(),
    username: reqString(input.username, 'username', 80),
    displayName: optString(input.displayName, 120),
    profileUrl: optString(input.profileUrl, 2048),
    categoryId: input.categoryId || null,
    createdAt: input.createdAt || now,
    updatedAt: now
  });
}

export function createCategory(input = {}) {
  const now = new Date().toISOString();
  return normalizeStamps({
    id: input.id || uid(),
    name: reqString(input.name, 'name', 40),
    color: /^#[0-9a-fA-F]{6}$/.test(input.color || '') ? input.color.toLowerCase() : '',
    createdAt: input.createdAt || now,
    updatedAt: now
  });
}

export function createItem(input = {}) {
  if (!['video', 'image', 'audio', 'link'].includes(input.kind)) throw new Error('kind: video, image, audio ή link');
  const now = new Date().toISOString();
  return normalizeStamps({
    id: input.id || uid(),
    kind: input.kind,
    title: optString(input.title, 160),
    url: optString(input.url, 2048),
    rawUrl: optString(input.rawUrl, 2048),
    filePath: optString(input.filePath, 512),
    mime: optString(input.mime, 80),
    sha256: optString(input.sha256, 64),
    durationMs: Number(input.durationMs) || 0,
    creatorId: input.creatorId || null,
    status: ['linked', 'imported', 'downloaded'].includes(input.status) ? input.status : 'linked',
    sizeBytes: Number(input.sizeBytes) || 0,
    starred: input.starred === true,
    positionMs: Number(input.positionMs) || 0,
    watchLater: input.watchLater === true,
    tags: Array.isArray(input.tags) ? input.tags.slice(0, 12) : [],
    notes: optString(input.notes, 2000),
    thumbPath: optString(input.thumbPath, 512),
    seenAt: typeof input.seenAt === 'string' ? input.seenAt : '',
    collectionIds: Array.isArray(input.collectionIds) ? [...new Set(input.collectionIds)].slice(0, 40) : [],
    ocrText: optString(input.ocrText, 8000),
    album: optString(input.album, 160),
    artistTag: optString(input.artistTag, 120),
    importFolder: optString(input.importFolder, 120),
    coverPath: optString(input.coverPath, 512),
    lastPlayedAt: typeof input.lastPlayedAt === 'string' ? input.lastPlayedAt : '',
    createdAt: input.createdAt || now,
    updatedAt: now
  });
}

export function createCollection(input = {}) {
  const now = new Date().toISOString();
  return normalizeStamps({
    id: input.id || uid(),
    name: reqString(input.name, 'name', 60),
    createdAt: input.createdAt || now,
    updatedAt: now
  });
}

export function softDelete(rec) {
  return { ...rec, deleted: true, updatedAt: new Date().toISOString() };
}
export function restore(rec) {
  return { ...rec, deleted: false, updatedAt: new Date().toISOString() };
}
