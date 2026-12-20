import { APP_VERSION } from './version.js';
import { coverCandidates, nativeSrc, placeCoverPlaceholder } from './core/cover.js';
import { buildBridgeSnapshot, reportPatch } from './core/bridge.js';
import { parseLRC, lyricsViewHTML, readLyricsAuto, saveLyricsUnified, syncLyricsTo, removeLyrics } from './lyrics.js';
import { stripInvisible } from './core/textclean.js';
import { mountLaser } from './core/laser.js';
import { electricField } from './core/fx.js';
import { Store } from './core/store.js';
import { memoryAdapter } from './core/memory-adapter.js';
import { idbAdapter } from './storage-idb.js';
import { sealBackup, openBackup } from './core/backup.js';
import { createCreator, createCategory, createItem, createCollection } from './core/model.js';
import { findDuplicate, fmtSize, fmtDur } from './core/dedupe.js';
import { classify } from './core/classify.js';
import { canonicalize } from './core/urls.js';
import { loadPrefs, savePrefs } from './core/prefs.js';
import { itemMatches, parseTags } from './core/search.js';
import { extractUrl } from './core/share.js';
import { encryptBackup, decryptBackup } from './core/crypto.js';
import { buildSharePayload } from './core/sharefeed.js';
import { buildMusicRepo, musicList } from './core/musicrepo.js';
import { taxonomies, createTaxon, assignTaxon, convertTaxon, tracksForTaxon, taxonCounts, removeTaxon } from './core/taxonomy.js';
import { sonesToPhon, phonToSones, compGains, allowedSeconds, weekKey } from './core/loudness.js';
import { makeQueue } from './core/queue.js';
import { CHANNELS, DEFAULT_CHANNELS, derive, randomChannels, VISUAL_CHANNELS } from './core/theme.js';
import { updaterBadge, wireUpdater } from './updater.js';
import { wireSync, initSync, syncBadge } from './sync.js';
import { hexRgb, mixRgb, rgbStr, rgbaStr } from './core/color.js';
// EARLY_CRASH: καταγραφή οποιουδήποτε σφάλματος boot σε αρχείο, πριν από κάθε άλλη λογική.
(function () {
  const W = (path, data) => { try {
    const I = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Importer;
    if (I && I.crashReport) { I.crashReport({ text: data }).catch(() => {}); return; }
    const F = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Filesystem;
    if (F) F.writeFile({ path, data, directory: 'DATA', recursive: true , encoding: 'utf8' }).catch(() => {});
  } catch {} };
  window.addEventListener('error', e => W('crash.txt', String((e && e.error && e.error.stack) || (e && e.message) || 'error')));
  window.addEventListener('unhandledrejection', e => W('crash.txt', String((e && e.reason && e.reason.stack) || (e && e.reason) || 'rejection')));
})();
let lyricsOn = false;
const lyrCache = new Map();
let lyrPanelKey = '';
let lyrLaserStop = null;
let lyrSyncStop = null;
let lyricsMin = false, lyricsAutoMin = false, chipTimer = null, lyrRestoreSlide = false;

let app = document.getElementById('app');
const overlayRoot = document.createElement('div');
overlayRoot.id = 'overlayroot';
document.body.appendChild(overlayRoot);
const adapter = ('indexedDB' in globalThis) ? idbAdapter() : memoryAdapter();
const store = await new Store(adapter).load();
let mutCount = 0, autoTimer = null;
function bump() {
  mutCount++;
  const ab = prefs.autoBackup;
  if (!ab || !ab.enabled || !ab.treeUri) return;
  if (mutCount < Math.max(1, ab.every || 10)) return;
  mutCount = 0;
  clearTimeout(autoTimer);
  autoTimer = setTimeout(() => { runAutoBackup(); runShareExport(); }, 1500);
}
for (const m of ['upsert', 'delete', 'replaceAll', 'setLink']) {
  const orig = store[m].bind(store);
  store[m] = async (...a) => { const r = await orig(...a); bump(); return r; };
}
function parseSource(val) {
  const v = val || 'favorites';
  if (v.indexOf('category:') === 0) { const id = v.slice(9); return { type: 'category', id, name: catName(id) }; }
  if (v.indexOf('collection:') === 0) { const id = v.slice(11); return { type: 'collection', id, name: colName(id) }; }
  return { type: 'favorites', id: null, name: 'Αγαπημένα' };
}
async function runShareExport() {
  const br = prefs.bridge;
  const E = P()?.Exporter;
  if (!br || !br.enabled || !br.treeUri || !E) return;
  try {
    const payload = buildSharePayload(store.data, parseSource(br.sourceVal));
    await E.saveToTree({ treeUri: br.treeUri, name: 'intranet-share.json', data: JSON.stringify(payload) });
    prefs = savePrefs({ bridge: { ...br, lastAt: new Date().toISOString(), count: payload.items.length } });
    const el = document.getElementById('br_stat');
    if (el) el.textContent = 'Τελευταίο: ' + prefs.bridge.lastAt.slice(0, 16).replace('T', ' ') + ' · ' + prefs.bridge.count + ' αντικείμενα';
  } catch (e) {
    const el = document.getElementById('br_stat');
    if (el) el.textContent = 'Αποτυχία share export: ' + (e.message || e);
  }
}
async function consumeDeepLink() {
  const B = P()?.LinkBridge;
  if (!B) return;
  let r; try { r = await B.getDeepLink(); } catch { return; }
  if (r && r.id && store.data.items.some(x => x.id === r.id)) { viewer = r.id; render(); }
}
setTimeout(consumeDeepLink, 700);

async function runAutoBackup() {
  const ab = prefs.autoBackup;
  const E = P()?.Exporter;
  if (!ab || !ab.enabled || !ab.treeUri || !E) return;
  try {
    let json = await sealBackup(store.exportData());
    if (ab.pass) json = await encryptBackup(json, ab.pass);
    await E.saveToTree({ treeUri: ab.treeUri, name: 'intranet-auto.json', data: json });
    prefs = savePrefs({ autoBackup: { ...ab, lastAt: new Date().toISOString() } });
    const el = document.getElementById('autostat');
    if (el) el.textContent = 'Τελευταίο αυτόματο: ' + prefs.autoBackup.lastAt.slice(0, 16).replace('T', ' ');
  } catch (e) {
    const el = document.getElementById('autostat');
    if (el) el.textContent = 'Αποτυχία αυτόματου backup: ' + (e.message || e);
  }
}
let prefs = loadPrefs();
let world = 'visual', mTab = 'artists', mSel = null, mReturn = null;
const MUSIC_CHANNELS = {
  dark: { primary: '#141019', secondary: '#f2ecf7', tertiary: '#c2499f', emissive: '#ffb454', highlight: '#ff5fd2' },
  light: { primary: '#f6f1f7', secondary: '#241a2b', tertiary: '#a03a8a', emissive: '#b26a1f', highlight: '#d61f9e' }
};
function hiSeed(mode) {
  const d = world === 'music' ? MUSIC_CHANNELS[mode] : DEFAULT_CHANNELS[mode];
  if (d && d.highlight) return d.highlight;
  const rgb = hexRgb((d && d.tertiary) || '#c2499f') || [194, 73, 159];
  return '#' + rgb.map(v => Math.round(v + (255 - v) * 0.4).toString(16).padStart(2, '0')).join('');
}
(function seedHighlight() {
  if (prefs.hiSeeded === true) return;
  const patch = {};
  for (const bank of ['musicChannels']) {
    const next = { ...(prefs[bank] || {}) };
    for (const mode of ['dark', 'light']) {
      const defs = bank === 'musicChannels' ? MUSIC_CHANNELS[mode] : DEFAULT_CHANNELS[mode];
      const ch = { ...(next[mode] || {}) };
      const seed = bank === 'musicChannels' ? defs.highlight : hiSeed(mode);
      const cur = String(ch.highlight).toLowerCase();
      if (ch.highlight === undefined || cur === String(defs.emissive).toLowerCase() || cur === String(defs.tertiary).toLowerCase()) ch.highlight = seed;
      next[mode] = ch;
    }
    patch[bank] = next;
  }
  patch.hiSeeded = true;
  prefs = savePrefs(patch);
})();
function themePref() {
  const t = (prefs.themes || {})[world];
  return ['light', 'dark', 'system'].includes(t) ? t : 'system';
}
function themeMode() {
  const t = themePref();
  if (t === 'light' || t === 'dark') return t;
  return prefersDark() ? 'dark' : 'light';
}
function lumLocal(h) {
  const c = hexRgb(h);
  if (!c) return 0;
  const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
}
function accentHi(tertiary, primary) {
  const t = hexRgb(tertiary) || [4, 164, 192];
  const to = lumLocal(primary) < 0.35 ? [255, 255, 255] : [0, 0, 0];
  return '#' + t.map((v, i) => Math.max(0, Math.min(255, Math.round(v + (to[i] - v) * 0.28))).toString(16).padStart(2, '0')).join('');
}
function chKeys() { return world === 'music' ? CHANNELS : VISUAL_CHANNELS; }
function channelsFor(mode) {
  for (const k of Object.keys(MUSIC_CHANNELS)) if (MUSIC_CHANNELS[k].highlight === undefined) MUSIC_CHANNELS[k].highlight = MUSIC_CHANNELS[k].tertiary;
  const music = world === 'music';
  const keys = music ? CHANNELS : VISUAL_CHANNELS;
  const bank = music ? (prefs.musicChannels || {}) : (prefs.channels || {});
  const defs = music ? MUSIC_CHANNELS[mode] : DEFAULT_CHANNELS[mode];
  const raw = { ...defs, ...(bank[mode] || {}) };
  const out = {};
  for (const k of keys) {
    const v = String(raw[k] || '');
    out[k] = /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : String(defs[k]).toLowerCase();
  }
  if (music) {
    const h = String(raw.highlight || '');
    out.highlight = /^#[0-9a-fA-F]{6}$/.test(h) ? h.toLowerCase() : out.tertiary;
  } else {
    out.highlight = accentHi(out.tertiary, out.primary);
  }
  return out;
}
function applyTheme() {
  const mode = themeMode();
  const vars = derive(channelsFor(mode));
  const root = document.documentElement;
  root.dataset.theme = mode;
  root.style.colorScheme = mode;
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
const ch = channelsFor(mode);
for (const k of CHANNELS) root.style.setProperty('--' + k, ch[k]);
root.style.setProperty('--highlight', ch.highlight || hiSeed(mode));
}
applyTheme();

try { const lb = await P()?.Importer?.libraryBase(); LIB_BASE = (lb && lb.base) || ''; } catch {}
const rekind=[];
for (const i of store.data.items) {
  if (i.kind === 'link' || !i.filePath) continue;
  const k = classify(i.mime, i.title);
  if (k !== i.kind) { i.kind = k; i.updatedAt = new Date().toISOString(); rekind.push(i); }
}
if (rekind.length) await store.bulkUpsert('items', rekind);
const fix=[];
for (const i of store.data.items) {
  let ch = false;
  if (!Array.isArray(i.tags)) { i.tags = []; ch = true; }
  if (typeof i.notes !== 'string') { i.notes = ''; ch = true; }
  if (typeof i.positionMs !== 'number') { i.positionMs = 0; ch = true; }
  if (typeof i.watchLater !== 'boolean') { i.watchLater = false; ch = true; }
  if (typeof i.thumbPath !== 'string') { i.thumbPath = ''; ch = true; }
  if (typeof i.seenAt !== 'string') { i.seenAt = ''; ch = true; }
  if (!Array.isArray(i.collectionIds)) { i.collectionIds = []; ch = true; }
  if (typeof i.ocrText !== 'string') { i.ocrText = ''; ch = true; }
  if (i.kind === 'audio' && i.filePath && (i.coverPath === undefined || i.coverPath === null || i.coverPath === '')) { i.coverPath = ''; }
  if (ch) { i.updatedAt = new Date().toISOString(); fix.push(i); }
}
if (fix.length) await store.bulkUpsert('items', fix);
const cfix=[];
for (const c of store.data.creators) {
  if (!Array.isArray(c.genreIds)) { c.genreIds = []; c.updatedAt = new Date().toISOString(); await store.upsert('creators', c); }
  if (!Array.isArray(c.langIds)) { c.langIds = []; c.updatedAt = new Date().toISOString(); await store.upsert('creators', c); }
  if (c.username.includes('/')) {
    c.username = c.username.split('/').filter(Boolean).pop() || c.username;
    c.updatedAt = new Date().toISOString();
    cfix.push(c);
  }
}
if (cfix.length) await store.bulkUpsert('creators', cfix);

let drawerOpen = false, searchOpen = false, catPanel = false, viewer = null;
let query = '', currentId = null, catFilter = null, moveEnabled = true, busy = false;
let feedKind = 'video', creatorTab = 'video', undoSnap = null, undoTimer = null;
let queue = [], queuePos = 0, hubOnlyUnseen = true, colId = null, feedShown = [];
const openCab = { add: false, media: false, cats: false, prefs: true, repo: false, link: false, cols: false, later: false, colors: false, integ: false, hist: false, bridge: false };
const cursors = new Map();
let bag = [];
let feedIO = null, activeIO = null, mo = null, spaceIO = null;

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const P = () => window.Capacitor?.Plugins;
let LIB_BASE = '';
const conv = p => {
  if (!p) return '';
  if (LIB_BASE && !String(p).startsWith(LIB_BASE + '/')) return '';
  return window.Capacitor?.convertFileSrc ? window.Capacitor.convertFileSrc(p) : p;
};
const creator = id => store.data.creators.find(c => c.id === id) || null;
const catName = id => (store.data.categories.find(c => c.id === id) || {}).name || null;
const colName = id => id === '__later' ? 'Θα το δω' : (store.live('collections').find(c => c.id === id) || {}).name || null;
const inCol = (i, id) => id === '__later' ? !!i.watchLater : (i.collectionIds || []).includes(id);
const isMedia = i => i.kind === 'video' || i.kind === 'image';
function cleanTitle(i) {
  let t = String(i.title || '');
  if (/^[0-9a-f]{64}\./i.test(t)) t = '';
  t = t.replace(/\.[a-z0-9]{2,4}$/i, '');
  return t || (i.kind === 'image' ? 'Εικόνα' : 'Βίντεο');
}
function shortUrl(u) {
  try { const x = new URL(u); return (x.hostname + x.pathname).replace(/\/$/, ''); }
  catch { return u; }
}
const ICON_MENU = '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
const ICON_SEARCH = '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg>';
const ICON_FILM = '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14M17 5v14M3 10h4M3 14h4M17 10h4M17 14h4"/></svg>';
const ICON_IMG = '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4 18l5-5 3 3 4-4 4 4"/></svg>';
const ICON_STAR = '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8-5.3-2.8-5.3 2.8 1-5.8-4.2-4.1 5.9-.9z"/></svg>';
const ICON_FS = '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
const ICON_SHARE = '<svg viewBox="0 0 24 24"><path d="M12 3v12M8 7l4-4 4 4M5 12v8h14v-8"/></svg>';
const ICON_PLUS = '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';
const ICON_BACK = '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>';
const ICON_BOOKMARK = '<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-6-4.5L6 21z"/></svg>';
const ICON_NOTE = '<svg viewBox="0 0 24 24"><path d="M5 4h14v12l-4 4H5z"/><path d="M15 20v-4h4"/></svg>';
const ICON_COL = '<svg viewBox="0 0 24 24"><path d="M4 7h16v13H4z"/><path d="M4 7l2-3h5l2 3"/><path d="M9 12h6"/></svg>';
const ICON_IMPORT = '<svg viewBox="0 0 24 24"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="M10 17l5-5-5-5"/><path d="M15 12H3"/></svg>';
const ICON_LYRICS = '<svg viewBox="0 0 24 24"><path d="M9 18V5l10-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="16" cy="16" r="3"/></svg>';
const ICON_PENCIL = '<svg viewBox="0 0 24 24"><path d="M4 20l4-1L20 7l-3-3L5 16l-1 4z"/></svg>';
const ICON_TRASH = '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/></svg>';
const ICON_SYNC = '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 0 1 13.6-5.7L20 8"/><path d="M20 4v4h-4"/><path d="M20 12a8 8 0 0 1-13.6 5.7L4 16"/><path d="M4 20v-4h4"/></svg>';
const ICON_UPDATE = '<svg viewBox="0 0 24 24"><path d="M12 4v10M8 10l4 4 4-4"/><path d="M5 19h14"/></svg>';
const ICON_CLOCK = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/></svg>';

function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function matches(c) {
  if (catFilter && c.categoryId !== catFilter) return false;
  if (!query) return true;
  return c.username.toLowerCase().includes(query.trim().toLowerCase());
}
function feedCreators() {
  if (colId) return store.live('creators').filter(c => store.live('items').some(i => i.creatorId === c.id && inCol(i, colId)));
  return currentId ? [creator(currentId)].filter(Boolean) : store.live('creators').filter(matches);
}
function itemsOf(c) {
  return store.live('items').filter(i => i.creatorId === c.id && i.filePath &&
    (colId ? inCol(i, colId)
      : feedKind === 'fav' ? (i.starred && isMedia(i))
      : feedKind === 'later' ? (i.watchLater && isMedia(i))
      : i.kind === feedKind) &&
    (!(!currentId && !colId && hubOnlyUnseen) || !i.seenAt));
}
function nextFeed() {
  if (!currentId && !colId) return queuePos < queue.length ? queue[queuePos++] : null;
  const src = feedCreators().filter(c => itemsOf(c).length);
  if (!src.length) return null;
  const list = itemsOf(src[0]);
  const key = (currentId || colId) + ':' + feedKind;
  let cur = cursors.get(key) || 0;
  if (cur >= list.length) cur = 0;
  cursors.set(key, cur + 1);
  return list[cur];
}
function resetFeed() {
  bag = []; cursors.clear(); feedShown = [];
  queue = (currentId || colId) ? [] : makeQueue(feedCreators().map(c => itemsOf(c)), { limit: prefs.dailyLimit || 0 });
  queuePos = 0;
}
function favCount() { return store.live('items').filter(i => i.starred && isMedia(i)).length; }
function closeSearch() { if (searchOpen) { searchOpen = false; render(); } }
function goHub() { currentId = null; colId = null; searchOpen = false; query = ''; drawerOpen = false; resetFeed(); render(); }

function saveUi() {
  prefs = savePrefs({ ui: { world, feedKind, mTab, mSel, currentId, colId } });
}
function restoreUi() {
  const u = prefs.ui || {};
  if (u.world === 'music' || u.world === 'visual') world = u.world;
  if (['video', 'image', 'fav', 'later'].includes(u.feedKind)) feedKind = u.feedKind;
  if (['artists', 'playlists'].includes(u.mTab)) mTab = u.mTab;
  if (u.currentId && store.data.creators.some(c => c.id === u.currentId && !c.deleted)) currentId = u.currentId;
  if (u.colId && (u.colId === '__later' || store.live('collections').some(c => c.id === u.colId))) colId = u.colId;
  if (typeof u.mSel === 'string' && (['now', 'favorites', 'all'].includes(u.mSel) || u.mSel.startsWith('artist:') || u.mSel.startsWith('playlist:'))) mSel = u.mSel;
}
function exitSelectionMode() {
  if (sel.mode) selExit();
}
let bridgeTimer = null;
function syncBridgeSnapshot() {
  if (bridgeTimer) clearTimeout(bridgeTimer);
  bridgeTimer = setTimeout(() => {
    bridgeTimer = null;
    const F = P() && P().Filesystem;
    if (F === null || F === undefined) return;
    if (prefs.bridgeProvider !== true) {
      F.deleteFile({ path: 'bridge/snapshot.json', directory: 'DATA' }).catch(() => {});
      return;
    }
    try {
      const snap = buildBridgeSnapshot(store.data, APP_VERSION);
      F.writeFile({ path: 'bridge/snapshot.json', data: JSON.stringify(snap),
        directory: 'DATA', recursive: true, encoding: 'utf8' }).catch(() => {});
    } catch {}
  }, 400);
}
async function ingestBridgeReports() {
  const F = P() && P().Filesystem;
  if (F === null || F === undefined || prefs.bridgeProvider !== true) return;
  try {
    const r = await F.readFile({ path: 'bridge/reports.jsonl', directory: 'DATA', encoding: 'utf8' });
    const lines = String(r.data || '').split('\n').filter(Boolean);
    for (const ln of lines) {
      let rep = null;
      try { rep = JSON.parse(ln); } catch { continue; }
      const it = store.live('items').find(x => x.id === rep.id);
      if (it === undefined) continue;
      Object.assign(it, reportPatch(it, rep));
      await store.upsert('items', it);
    }
    await F.deleteFile({ path: 'bridge/reports.jsonl', directory: 'DATA' }).catch(() => {});
    if (lines.length) render();
  } catch {}
}
function palInk() {
  try {
    if (typeof getComputedStyle !== 'function') return [0, 0, 0];
    const cs = getComputedStyle(document.documentElement);
    return hexRgb(cs.getPropertyValue('--bg')) || hexRgb(cs.getPropertyValue('--primary')) || [0, 0, 0];
  } catch { return [0, 0, 0]; }
}
function rgbHex(c) { return '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }
function palBeam() {
  try {
    if (typeof getComputedStyle !== 'function') return [255, 95, 210];
    const cs = getComputedStyle(document.documentElement);
    return hexRgb(cs.getPropertyValue('--tertiary')) || hexRgb(cs.getPropertyValue('--emissive')) || hexRgb(cs.getPropertyValue('--highlight')) || [255, 95, 210];
  } catch { return [255, 95, 210]; }
}
function palHi() {
  try {
    if (typeof getComputedStyle !== 'function') return [255, 95, 210];
    const cs = getComputedStyle(document.documentElement);
    return hexRgb(cs.getPropertyValue('--highlight')) || hexRgb(cs.getPropertyValue('--tertiary')) || [255, 95, 210];
  } catch { return [255, 95, 210]; }
}
function positionSeekButtons() {
  const row = document.querySelector('.pcontrols');
  if (row === null) return;
  const shift = (row.clientWidth / 7) * 0.1;
  const b = document.getElementById('pp_back');
  const f = document.getElementById('pp_fwd');
  if (b !== null) b.style.translate = (-shift).toFixed(2) + 'px 0';
  if (f !== null) f.style.translate = shift.toFixed(2) + 'px 0';
}
function alignLyricsHead() {
  try {
    const panel = document.querySelector('.lyrics-panel');
    if (panel === null) return;
    const label = Array.from(panel.querySelectorAll('*')).find(el => el.children.length === 0 && /ΣΤΙΧΟΙ/.test(el.textContent || ''));
    if (label === undefined) return;
    const row = label.parentElement;
    const grip = panel.querySelector('.lyr-grip');
    const sel = row.querySelector('select');
    const hull = panel.querySelector('.lyr-hull');
    const box = document.getElementById('lyrics_panel_container');
    const calm = prefs.lyricsTone === 'calm';
    if (box !== null) box.dataset.tone = calm ? 'calm' : 'vivid';
    let tone = document.getElementById('lyr_tone');
    if (tone === null) {
      tone = document.createElement('button');
      tone.id = 'lyr_tone';
      tone.type = 'button';
      tone.setAttribute('aria-label', 'Χρώμα πλαισίου: ήπιο ή ενεργειακό');
      tone.innerHTML = '<i class="lyr-dot-calm"></i><i class="lyr-dot-vivid"></i>';
      tone.onclick = e => {
        e.stopPropagation();
        prefs = savePrefs({ lyricsTone: prefs.lyricsTone === 'calm' ? 'vivid' : 'calm' });
        lyrPanelKey = '';
        mountLyricsPanel();
      };
    }
    let pen = document.getElementById('lyr_edit');
    if (pen === null) {
      pen = document.createElement('button');
      pen.id = 'lyr_edit';
      pen.type = 'button';
      pen.setAttribute('aria-label', 'Επεξεργασία ή διαγραφή στίχων του τρέχοντος τραγουδιού');
      pen.innerHTML = ICON_PENCIL;
      pen.onclick = e => {
        e.stopPropagation();
        const cur = Q[PS.index];
        if (cur) openLyricsEditor(cur.id);
      };
    }
    let tools = row.querySelector('.lyr-tools');
    if (tools === null) {
      tools = document.createElement('span');
      tools.className = 'lyr-tools';
    }
    if (pen.parentElement !== tools) tools.appendChild(pen);
    if (sel !== null && sel.parentElement !== tools) tools.appendChild(sel);
    row.appendChild(label);
    row.appendChild(tone);
    if (grip !== null) row.appendChild(grip);
    row.appendChild(tools);
    row.style.display = 'flex';
    row.style.alignItems = 'center';
    row.style.gap = '14px';
    row.style.gridTemplateColumns = 'none';
    if (grip !== null) {
      const gtc = palHi();
      grip.style.margin = '0 auto';
      grip.style.position = 'relative';
      grip.style.width = '66px';
      grip.style.height = '22px';
      grip.style.borderRadius = '999px';
      grip.style.display = 'grid';
      grip.style.placeItems = 'center';
      grip.style.background = 'rgba(' + gtc.join(',') + ',0.22)';
      grip.style.border = '1px solid rgba(' + gtc.join(',') + ',0.55)';
      grip.style.boxShadow = 'none';
      grip.style.color = rgbStr(gtc);
      grip.querySelectorAll('svg, path, span, i').forEach(n => {
        n.style.color = rgbStr(gtc);
        n.style.stroke = 'currentColor';
        n.style.opacity = '1';
      });
    }
    tone.setAttribute('aria-pressed', String(calm));
    const tc = palHi();
    const ink = palInk();
    if (calm) {
      if (hull !== null) { hull.style.backgroundColor = rgbStr(ink); hull.style.backgroundImage = 'none'; }
      panel.style.background = rgbStr(ink);
      panel.style.filter = 'none';
    } else if (hull !== null) {
      hull.style.backgroundColor = rgbStr(mixRgb(tc, ink, 0.82));
    }
  } catch {}
}
function rethemeSurfaces() {
  try {
    lyrPanelKey = '';
    mountLyricsAffordance();
    mountLyricsPanel();
    alignLyricsHead();
    mountLyricsChip();
    updatePlayerDOM();
  } catch {}
}
function ensurePlayerBindings() {
  const bind = (id, fn) => { const el = document.getElementById(id); if (el !== null && el.onclick === null) el.onclick = fn; };
  bind('pp_shuf', () => {
    PS.shuffle = PS.shuffle === false;
    if (PS.shuffle && Q.length > 1) {
      const cur = Q[PS.index];
      Q = [cur].concat(shuffleArr(Q.filter(x => x.id !== cur.id)));
      PS.index = 0;
    }
    saveQueue(); qSig = ''; renderQueue(); updatePlayerDOM();
  });
  bind('pp_rep', () => { PS.repeat = (PS.repeat + 1) % 3; saveQueue(); updatePlayerDOM(); });
  bind('pp_prev', () => musStep(-1));
  bind('pp_next', () => musStep(1));
  bind('pp_back', () => musSeek((PS.positionMs / 1000) - 10));
  bind('pp_fwd', () => musSeek((PS.positionMs / 1000) + 10));
  bind('pp_play', () => musToggle());
  bind('mb_play', () => musToggle());
  bind('mb_next', () => musStep(1));
}

const coverTried = new WeakSet();
const coverRaw = new WeakMap();
document.addEventListener('error', e => {
  const t = e.target;
  if (t === null || t.tagName !== 'IMG') return;
  if (t.closest('.gmedia, .frame, .viewer') !== null) return;
  artNext(t);
}, true);

function paintSeek() {
  const dur = musDur();
  const pos = Math.max(0, Math.min(PS.positionMs, dur > 0 ? dur : PS.positionMs));
  const pct = ((dur > 0 ? Math.min(1, pos / dur) : 0) * 100).toFixed(3) + '%';
  const bar = document.getElementById('pp_seek');
  const fl = document.getElementById('pp_seekfill');
  const th = document.getElementById('pp_seekthumb');
  if (fl) {
    fl.style.position = 'absolute';
    fl.style.left = '0';
    fl.style.top = '50%';
    fl.style.transform = 'translateY(-50%)';
    fl.style.height = '5px';
    fl.style.borderRadius = '999px';
    fl.style.width = pct;
    fl.style.background = 'var(--tertiary)';
    fl.style.boxShadow = 'none';
    fl.style.pointerEvents = 'none';
  }
  if (th) {
    th.style.position = 'absolute';
    th.style.top = '50%';
    th.style.left = pct;
    th.style.boxShadow = 'none';
    th.style.pointerEvents = 'none';
  }
  const cu = document.getElementById('pp_cur');
  if (cu) cu.textContent = fmtDur(pos);
  const du = document.getElementById('pp_dur');
  if (du) du.textContent = fmtDur(dur);
  const qt = document.getElementById('q_time');
  if (qt) qt.textContent = fmtDur(pos);
  if (bar) {
    if (bar.tabIndex < 0) bar.tabIndex = 0;
    bar.setAttribute('aria-valuemin', '0');
    bar.setAttribute('aria-valuemax', String(Math.round(dur / 1000)));
    bar.setAttribute('aria-valuenow', String(Math.round(pos / 1000)));
    bar.setAttribute('aria-valuetext', fmtDur(pos) + ' / ' + fmtDur(dur));
  }
}
function mediaSrc(it) {
  const base = conv(it.filePath);
  const v = it.updatedAt || it.sha256 || '';
  if (v === '') return base;
  return base + (base.indexOf('?') >= 0 ? '&' : '?') + 'v=' + encodeURIComponent(String(v).slice(0, 24));
}
function paletteSig() {
  const cs = getComputedStyle(document.documentElement);
  return ['--tertiary', '--emissive', '--highlight', '--surface', '--text', '--bg']
    .map(k => cs.getPropertyValue(k).trim()).join('|');
}
function coverSrc(p) {
  try { if (typeof conv === 'function') return conv(p); } catch {}
  return nativeSrc(p);
}
function isMiniArt(img) {
  return img.closest('.minibar, #minibar, .miniplayer, #miniplayer, .mbbody') !== null;
}
function dropArt(img) {
  const holder = img.parentElement;
  img.remove();
  if (holder !== null) {
    holder.dataset.noart = '1';
    if (holder.children.length === 0) holder.remove();
  }
}
function coverItemFor(img) {
  const host = img.closest('[data-id]');
  if (host !== null) {
    const it = store.live('items').find(x => x.id === host.dataset.id);
    if (it !== undefined) return it;
  }
  if (img.closest('#mb_cover, .mbart, .mbbody, #minibar, .minibar, #np_cover, .npcover') !== null) return Q[PS.index] || null;
  return null;
}
function artDrop(img) {
  if (isMiniArt(img)) { dropArt(img); return; }
  const holder = img.parentElement;
  img.remove();
  if (holder !== null && holder.dataset.covph !== '1') {
    holder.dataset.covph = '1';
    holder.insertAdjacentHTML('afterbegin', NOTE_SVG);
  }
}
function artNext(img) {
  const item = coverItemFor(img);
  if (item === null) { artDrop(img); return; }
  let meta = coverRaw.get(img);
  if (meta === undefined || meta.raws === undefined) {
    meta = { raws: coverCandidates(item), item };
    coverRaw.set(img, meta);
  }
  let i = parseInt(img.dataset.covi || '0', 10);
  const cur = img.getAttribute('src') || '';
  while (i < meta.raws.length) {
    const src = coverSrc(meta.raws[i]);
    i += 1;
    img.dataset.covi = String(i);
    if (src !== '' && src !== cur) { img.src = src; return; }
  }
  artDrop(img);
}
function wireMiniCover() {
  document.querySelectorAll('img#mb_cover, img#np_cover, #mb_cover img, #np_cover img, .mbart img, .mbbody img').forEach(img => {
    if (coverTried.has(img)) return;
    coverTried.add(img);
    const item = coverItemFor(img);
    const raws = item === null ? [] : coverCandidates(item);
    coverRaw.set(img, { raws, item });
    img.dataset.covi = '0';
    const cur = img.getAttribute('src') || '';
    if (cur === '' || cur === 'about:blank') { artNext(img); return; }
    if (raws.length > 0 && cur === coverSrc(raws[0])) img.dataset.covi = '1';
    if (img.complete && img.naturalWidth === 0) artNext(img);
    if (raws.length === 0) {
      if (isMiniArt(img)) { dropArt(img); return; }
      placeCoverPlaceholder(img);
    }
  });
}
function prefersDark() {
  try {
    if (typeof matchMedia !== 'function') return true;
    const m = matchMedia('(prefers-color-scheme: dark)');
    return m !== null && m.matches === true;
  } catch { return true; }
}
function watchSystemTheme() {
  try {
    if (typeof matchMedia !== 'function') return;
    const m = matchMedia('(prefers-color-scheme: dark)');
    if (m === null) return;
    const fn = () => {
      if (themePref() === 'system') { applyTheme(); rethemeSurfaces(); syncThemeSeg(); render(); }
    };
    if (typeof m.addEventListener === 'function') m.addEventListener('change', fn);
    else if (typeof m.addListener === 'function') m.addListener(fn);
  } catch {}
}
watchSystemTheme();
function syncThemeSeg() {
  const seg = document.getElementById('themeSeg');
  if (seg === null) return;
  const cur = themePref();
  seg.querySelectorAll('[data-theme-value]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.themeValue === cur)));
  let acc = '';
  try {
    if (typeof getComputedStyle === 'function') {
      const cs = getComputedStyle(document.documentElement);
      acc = String(cs.getPropertyValue('--hi') || cs.getPropertyValue('--tertiary') || '').trim();
    }
  } catch { acc = ''; }
  seg.style.setProperty('--seg-ink', (acc && lumLocal(acc) > 0.45) ? '#101418' : '#ffffff');
  const h = document.getElementById('themeHint');
  if (h !== null) h.textContent = cur === 'system'
    ? ('Ακολουθεί το σύστημα· τώρα ' + (themeMode() === 'dark' ? 'σκοτεινό' : 'φωτεινό') + '.')
    : (world === 'music' ? 'Μόνο για τη Μουσική.' : 'Μόνο για τα Βίντεο/Εικόνες.');
}
function mountThemeSeg() {
  const d = document.getElementById('drawer');
  if (d === null) return;
  try {
    if (document.documentElement.dataset.mode !== themeMode()) applyTheme();
  } catch {}
  if (document.getElementById('themeSeg') === null) {
    const wrap = document.createElement('section');
    wrap.className = 'dgroup';
    wrap.id = 'themeSec';
    const ICON = {
      light: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.2 5.2l1.6 1.6M17.2 17.2l1.6 1.6M18.8 5.2l-1.6 1.6M6.8 17.2l-1.6 1.6"/>',
      dark: '<path d="M20.2 14.6A8.6 8.6 0 0 1 9.4 3.8a8.6 8.6 0 1 0 10.8 10.8z"/>',
      system: '<rect x="3" y="4.5" width="18" height="12.5" rx="2"/><path d="M8.5 20.5h7M12 17v3.5"/>'
    };
    const L = { light: 'Φωτεινό', dark: 'Σκοτεινό', system: 'Σύστημα' };
    const btn = v => '<button class="dseg-btn" type="button" role="radio" data-theme-value="' + v + '" aria-checked="false">'
      + '<svg class="dic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + ICON[v] + '</svg>'
      + '<span>' + L[v] + '</span></button>';
    wrap.innerHTML = '<h3>Θέμα</h3>'
      + '<div class="dseg" id="themeSeg" role="radiogroup" aria-label="Θέμα">'
      + ['light', 'dark', 'system'].map(btn).join('')
      + '</div><p class="dhint" id="themeHint"></p>';
    d.insertBefore(wrap, d.firstChild);
    document.getElementById('themeSeg').addEventListener('click', e => {
      const b = e.target.closest('[data-theme-value]');
      if (b === null) return;
      prefs = savePrefs({ themes: { ...(prefs.themes || {}), [world]: b.dataset.themeValue } });
      applyTheme();
      rethemeSurfaces();
      syncThemeSeg();
      render();
    });
  }
  syncThemeSeg();
}
function render() {
  [feedIO, activeIO, mo, spaceIO].forEach(o => o && o.disconnect());
  feedIO = activeIO = mo = spaceIO = null;
  const cur = creator(currentId);
  const cats = store.live('categories');
const audioCreators = new Set(store.live('items').filter(i => i.kind === 'audio' && i.filePath).map(i => i.creatorId));
  const sugg = query.trim() ? store.live('creators').filter(matches).filter(c => world !== 'music' || audioCreators.has(c.id)).slice(0, 8) : [];
  const itemSugg = query.trim() ? store.live('items').filter(i => isMedia(i) && itemMatches(i, query) && (world !== 'music' || i.kind === 'audio') && (world !== 'music' || i.kind === 'audio')).slice(0, 6) : [];
  document.documentElement.dataset.world = world;
  applyTheme();
  let __html =
    '<div class="head"><div class="topbar">' +
    ((cur || colId) ? '<button class="icon-btn" id="homebtn" aria-label="Κεντρική ροή">' + ICON_BACK + '</button>' : '') +
    '<button class="icon-btn" id="menu" aria-label="Μενού">' + ICON_MENU + '</button>' +
    (searchOpen
      ? '<div class="searchwrap"><input id="q" type="text" placeholder="Όνομα δημιουργού…" value="' + esc(query) + '" autocomplete="off">' +
        '<div class="suggest">' + (sugg.length
          ? sugg.map(c => '<button data-open="' + esc(c.id) + '">' + esc(c.username) + (catName(c.categoryId) ? ' <span class="muted">· ' + esc(catName(c.categoryId)) + '</span>' : '') + '</button>').join('')
          : '<div class="muted">' + (query.trim() ? 'Κανένας δημιουργός ταιριάζει.' : 'Πληκτρολόγησε για προτάσεις.') + '</div>') +
        (itemSugg.length ? '<div class="grp">Υλικό</div>' + itemSugg.map(i => '<button data-openitem="' + esc(i.id) + '">' + (i.kind === 'image' ? '▣ ' : '▶ ') + esc(cleanTitle(i)) + ' <span class="muted">· ' + esc((creator(i.creatorId) || {}).username || '—') + '</span></button>').join('') : '') +
        '</div></div>'
      : '<div class="brand" id="brand">Intranet</div>') +
    '<button class="icon-btn" id="searchbtn" aria-label="Αναζήτηση">' + ICON_SEARCH + '</button>' +
    '<button class="icon-btn' + (feedKind === 'video' ? ' on' : '') + '" id="modevideo" aria-label="Βίντεο">' + ICON_FILM + '</button>' +
    '<button class="icon-btn' + (feedKind === 'image' ? ' on' : '') + '" id="modeimage" aria-label="Εικόνες">' + ICON_IMG + '</button>' +
    '<button class="icon-btn fav' + (feedKind === 'fav' ? ' on' : '') + '" id="modefav" aria-label="Αγαπημένα">' + ICON_STAR + (favCount() ? '<span class="badge" id="favbadge">' + favCount() + '</span>' : '') + '</button>' +
    '<button class="icon-btn heart' + (mSel === 'favorites' ? ' on' : '') + '" id="mfav" aria-label="Αγαπημένα τραγούδια">' + ICON_HEART + '</button>' +
    '<button class="icon-btn" id="sybtn" aria-label="Συγχρονισμός LAN">' + ICON_SYNC + '<span id="sybadge">' + syncBadge() + '</span></button>' +
    '<button class="icon-btn" id="upbtn" aria-label="Έλεγχος ενημέρωσης">' + ICON_UPDATE + '<span id="upbadge">' + updaterBadge() + '</span></button>' +
    '</div></div>' +
    '<div class="filterrow">' +
    '<div class="worldseg">' + WORLDS.map(x => '<button class="wseg' + (world === x.id ? ' on' : '') + '" data-world="' + esc(x.id) + '">' + x.label + '</button>').join('') + '</div>' +
    (world === 'visual' ? '<button class="chip" id="catbtn">' + (catFilter ? esc(catName(catFilter) || 'Κατηγορία') : 'Κατηγορία') + '</button>' : '') +
    ((!cur && !colId) ? '<button class="chip" id="seentgl">' + (hubOnlyUnseen ? 'Αθέατα' : 'Όλα') + '</button>' : '') +
    (cur && cur.categoryId ? '<button class="chip amber" id="uncat" title="Αφαίρεση από κατηγορία">× ' + esc(catName(cur.categoryId)) + '</button>' : '') +
    (cur ? '<span class="who">' + esc(cur.username) + '</span><span class="sp">' +
      '<button class="btn small" id="assigncat">' + (catName(cur.categoryId) ? esc(catName(cur.categoryId)) : '+ κατηγορία') + '</button>' +
      '<button class="btn small" id="movecreator">Μεταφορά</button>' +
      '<button class="btn small danger" id="delcreator">Διαγραφή</button>' +
      '<button class="btn small" id="allbtn">Όλοι</button></span>'
      : colId ? '<span class="who">' + esc(colName(colId) || 'Συλλογή') + '</span><span class="sp">' +
        (colId !== '__later' ? '<button class="btn small" id="colrename">Μετονομασία</button>' +
        '<button class="btn small danger" id="coldel">Διαγραφή</button>' : '') +
        '<button class="btn small" id="allbtn">Όλοι</button></span>'
      : world === 'music' ? '<span class="muted" style="margin-left:auto">' + esc(selLabel()) + '</span>' : '<span class="muted" style="margin-left:auto">Όλοι οι δημιουργοί</span>') +
    '</div>' +

    (world === 'music' ? musicWorld() : cur ? creatorSpace(cur) : colId ? collectionView() : '<main><div class="hub" id="hub">' + hubView() + '</div></main>') +

    (drawerOpen ? '<div class="scrim" id="scrim"></div>' : '') +
    '<div class="drawer' + (drawerOpen ? ' open' : '') + '" id="drawer">' +
    cabinet('prefs', 'Ρυθμίσεις',
      '<label class="check"><input type="checkbox" id="autoplay"' + (prefs.autoplay ? ' checked' : '') + '> Αυτόματη αναπαραγωγή βίντεο</label>' +
      '<div class="row"><span class="muted">Ημερήσιο όριο προβολών (0 = χωρίς)</span><input type="number" id="dlim" min="0" value="' + (prefs.dailyLimit || 0) + '"></div>') +
    cabinet('add', 'Προσθήκη δημιουργού',
      '<input type="text" id="newc" placeholder="username">' +
      '<div class="row"><button class="btn" id="addc">Δημιουργία φακέλου</button></div>') +
    cabinet('media', 'Εισαγωγή / Εξαγωγή media',
      '<div class="row"><button class="btn" id="pickv">Πολλαπλή επιλογή</button><button class="btn" id="pickf">Ολόκληρος φάκελος</button></div>' +
      '<label class="check"><input type="checkbox" id="move"' + (moveEnabled ? ' checked' : '') + '> Μεταφορά — διαγραφή πηγής μετά την εισαγωγή</label>' +
      '<div class="bar" id="bar" hidden><span id="fill"></span></div><p class="muted" id="prog"></p>' +
      '<label class="check"><input type="checkbox" id="encchk"> Κρυπτογράφηση αντιγράφου</label>' +
      '<input type="password" id="encpass" placeholder="κωδικός (για κρυπτογράφηση)">' +
      '<div class="row"><button class="btn small" id="exp">Backup JSON</button><button class="btn small" id="imp">Εισαγωγή backup</button></div>') +
    (world === 'music' ? cabinet('mset', 'Ρυθμίσεις μουσικής', musicSettingsHTML()) + cabinet('mfix', 'Τακτοποίηση καλλιτεχνών', mergeHTML()) + cabinet('mexp', 'Εξαγωγή ήχων πίσω', exportAudioHTML()) : '') +
    cabinet('bridge', 'Σύνδεση με ρυθμό',
      '<label class="check"><input type="checkbox" id="br_en"' + (prefs.bridge && prefs.bridge.enabled ? ' checked' : '') + '> Ενεργή σύνδεση</label>' +
      '<label class="check"><input type="checkbox" id="br_provider"' + (prefs.bridgeProvider ? ' checked' : '') + '> Γέφυρα v2 — ροή σε ρυθμό (χωρίς αντίγραφα)</label>' +
      '<div class="row"><span class="muted">Πηγή</span><select id="br_src">' +
      '<option value="favorites">Αγαπημένα</option>' +
      store.live('categories').map(c => '<option value="category:' + c.id + '">Κατηγορία: ' + esc(c.name) + '</option>').join('') +
      store.live('collections').map(c => '<option value="collection:' + c.id + '">Συλλογή: ' + esc(c.name) + '</option>').join('') +
      '</select></div>' +
      '<div class="row"><button class="btn small" id="br_pick">Φάκελος</button><button class="btn small" id="br_now">Εξαγωγή τώρα</button></div>' +
      '<p class="muted" id="br_stat">' + (prefs.bridge && prefs.bridge.lastAt ? 'Τελευταίο: ' + esc(prefs.bridge.lastAt.slice(0, 16).replace('T', ' ')) + ' · ' + (prefs.bridge.count || 0) + ' αντικείμενα' : 'Ανενεργό.') + '</p>') +
    cabinet('auto', 'Αυτόματο backup',
      '<p class="muted" id="autostat">' + (prefs.autoBackup && prefs.autoBackup.lastAt ? 'Τελευταίο: ' + esc(prefs.autoBackup.lastAt.slice(0, 16).replace('T', ' ')) : 'Ανενεργό.') + '</p>' +
      '<div class="row"><button class="btn small" id="autopick">Φάκελος προορισμού</button></div>' +
      '<label class="check"><input type="checkbox" id="autoen"' + (prefs.autoBackup && prefs.autoBackup.enabled ? ' checked' : '') + '> Ενεργό</label>' +
      '<input type="password" id="autopass" placeholder="κωδικός (προαιρετικά)" value="' + esc((prefs.autoBackup || {}).pass || '') + '">' +
      '<div class="row"><span class="muted">Ανά</span><input type="number" id="autoevery" min="1" value="' + ((prefs.autoBackup || {}).every || 10) + '"><span class="muted">αλλαγές</span></div>') +
    cabinet('integ', 'Ακεραιότητα',
      '<div class="row"><button class="btn" id="intgo">Έλεγχος ακεραιότητας</button></div><div id="intout"></div>') +
    cabinet('hist', 'Ιστορικό',
      '<p class="muted">Σημεία επαναφοράς: κάθε συγχώνευση, διαγραφή ή εισαγωγή backup αφήνει ένα στιγμιότυπο της βιβλιοθήκης. Πάτα ένα για να γυρίσεις σε εκείνη τη στιγμή — τα αρχεία στον δίσκο δεν αλλάζουν, μόνο η οργάνωση.</p>' +
      '<div class="catlist">' + store.snapshots.slice().sort((x, y) => y.at.localeCompare(x.at)).map(sn => '<button data-snaprestore="' + esc(sn.id) + '">' + esc(sn.reason) + ' · ' + esc(sn.at.slice(0, 16).replace('T', ' ')) + '<span class="muted">' + ((sn.data.items || []).filter(i => !i.deleted).length) + ' αντικ.</span></button>').join('') + '</div>') +
    cabinet('colors', 'Χρώματα',
      chKeys().map(k => '<div class="swatchrow"><span class="muted">' + ({ primary: 'Primary', secondary: 'Secondary', tertiary: 'Tertiary', emissive: 'Emissive', highlight: 'Highlight' })[k] + '</span>' +
        '<input type="color" id="ch_' + k + '" value="' + esc(channelsFor(themeMode())[k]) + '">' +
        '<input type="text" id="hx_' + k + '" value="' + esc(channelsFor(themeMode())[k]) + '" maxlength="7" spellcheck="false"></div>').join('') +
      '<div class="row"><button class="btn small" id="chreset">Default</button><button class="btn small" id="chrand">Τυχαία</button><button class="btn small" id="chcopy">Αντιγραφή παλέτας</button></div>') +
    cabinet('later', 'Θα το δω',
      '<div class="catlist"><button data-colopen="__later">Άνοιγμα λίστας<span class="muted">' + store.live('items').filter(i => i.watchLater).length + '</span></button></div>') +
    cabinet('cols', 'Συλλογές',
      '<input type="text" id="newcolname" placeholder="όνομα συλλογής">' +
      '<div class="row"><button class="btn" id="addcol">Δημιουργία</button></div>' +
      '<div class="catlist">' + store.live('collections').map(c => '<button data-colopen="' + esc(c.id) + '">' + esc(c.name) + '<span class="muted">' + store.live('items').filter(i => inCol(i, c.id)).length + '</span></button>').join('') + '</div>') +
    cabinet('link', 'Καθαρισμός συνδέσμου',
      '<input type="text" id="linkin" placeholder="https://…">' +
      '<div class="row"><button class="btn" id="linkgo">Φιλτράρισμα</button></div>' +
      '<div id="linkout"></div>') +
    (world === 'music' ? '' : cabinet('repo', 'Αποθετήριο',
      world === 'music'
        ? '<div class="catlist">' + buildMusicRepo(store.data).artists.map(a => '<button data-mopen="artist:' + a.id + '">' + esc(a.name) + '<span class="muted">' + a.count + '</span></button>').join('') + '</div>'
        : '<div class="catlist">' + store.live('creators').filter(c => store.live('items').some(i => i.creatorId === c.id && i.kind !== 'audio')).slice().sort((a, b) => a.username.localeCompare(b.username, 'el')).map(c => '<button data-open="' + esc(c.id) + '">' + esc(c.username) + '<span class="muted">' + store.live('items').filter(i => i.creatorId === c.id && i.kind !== 'audio').length + '</span></button>').join('') + '</div>')) +
    cabinet('cats', 'Κατηγορίες',
      '<input type="text" id="newcat" placeholder="όνομα κατηγορίας">' +
      '<div class="row"><button class="btn" id="addcat">Δημιουργία</button></div>' +
      '<div class="catlist">' + cats.map(c => '<button data-cat="' + esc(c.id) + '" class="' + (catFilter === c.id ? 'on' : '') + '">' + esc(c.name) + '<span class="muted">' + store.live('creators').filter(x => x.categoryId === c.id).length + ' δημιουργοί</span></button>').join('') + '</div>') +
    '</div>' +

    (catPanel ? catPanelView() : '') +
    (viewer ? viewerView() : '') + miniBarHTML() +
    (undoSnap ? '<div class="undoBar" id="undoBar"><span>Η ενέργεια καταγράφηκε.</span><button class="btn small warn" id="undo">Αναίρεση</button></div>' : '');
  if (world === 'music') {
    __html = __html
      .replace(/<button class="chip" id="seentgl">[^<]*<\/button>/g, '')
      .replace(/<button class="chip" id="catbtn">[^<]*<\/button>/g, '')
      .replace(/<button class="chip amber" id="uncat">[^<]*<\/button>/g, '')
      .replace(/<button class="chip" id="np_open">[^<]*<\/button>/g, '')
      .replace(/<button class="chip" id="mrepo_open">[^<]*<\/button>/g, '')
      .replace(/<span class="muted" style="margin-left:auto">[^<]*<\/span>/g, '');
  }
  const __cut = __html.indexOf('<div class="scrim"') >= 0 ? __html.indexOf('<div class="scrim"') : __html.indexOf('<div class="drawer');
  app.innerHTML = __html.slice(0, __cut);
  overlayRoot.innerHTML = __html.slice(__cut);
  wire();
  wireUpdater();
  bindTaxSelect();
  wireTax();
  initSync({ store, render });
  wireSync();
  bindSlots();
  bindResume();
  if (viewer) bindGestures();
  if (currentId || colId) mountSpace(); else mountHub();
  const head = document.querySelector('.head');
  const fr = document.querySelector('.filterrow');
  if (head && fr) document.documentElement.style.setProperty('--chrome', (head.offsetHeight + fr.offsetHeight) + 'px');
  if (undoSnap) {
    clearTimeout(undoTimer);
    undoTimer = setTimeout(() => { undoSnap = null; const b = document.getElementById('undoBar'); if (b) b.remove(); }, 5000);
  }
  saveUi();
  const oroot = document.getElementById('overlayroot');
  if (oroot) oroot.insertAdjacentHTML('beforeend', selFooterHTML());
  mountLyricsAffordance();
  mountLyricsPanel();
  alignLyricsHead();
  ensurePlayerBindings();
  positionSeekButtons();
  wireMiniCover();
mountThemeSeg();
syncBridgeSnapshot();
}

const VISUAL_CABS = ['add', 'cats', 'later', 'prefs'];
function cabinet(key, title, body) {
  if (world === 'music' && VISUAL_CABS.includes(key)) return '';
  return '<div class="cabinet"><button data-cab="' + esc(key) + '">' + title + '<span>' + (openCab[key] ? '−' : '+') + '</span></button>' +
    '<div class="body"' + (openCab[key] ? '' : ' hidden') + '>' + body + '</div></div>';
}

function hubView() {
  const any = feedCreators().some(c => itemsOf(c).length);
  if (!any) return '<div class="empty"><p>' + (feedKind === 'fav'
    ? 'Κανένα αγαπημένο ακόμα. Πάτα το αστεράκι πάνω δεξιά σε ό,τι θεωρείς χρήσιμο.'
    : feedKind === 'later'
    ? 'Κενή λίστα «θα το δω». Σημείωσε υλικό με το ρολόι.'
    : 'Δεν υπάρχει περιεχόμενο για προβολή.<br>Πρόσθεσε δημιουργό και media από το μενού.') + '</p>' +
        '</div>';
  if (feedKind === 'image') return '<div class="hfeed" id="feed"></div>' +
    '<button class="hnav prev" id="hprev" aria-label="Προηγούμενη">‹</button>' +
    '<button class="hnav next" id="hnext" aria-label="Επόμενη">›</button>';
  return '<div class="feed" id="feed"></div><div class="gtoast" id="feedtoast"></div>';
}

function linkBar(i) {
  if (i.url) return '<button class="linkbtn" data-share="' + esc(i.id) + '" title="' + esc(i.url) + '">' + ICON_SHARE + '<span class="lt">' + esc(shortUrl(i.url)) + '</span></button>';
  return '<button class="linkbtn add" data-addlink="' + esc(i.id) + '">' + ICON_PLUS + '<span class="lt">Σύνδεσμος</span></button>';
}

function slotHTML(i) {
  const c = creator(i.creatorId);
  const who = c ? c.username : '—';
  const star = '<button class="star' + (i.starred ? ' on' : '') + '" data-star="' + esc(i.id) + '" aria-label="Αγαπημένο">' + ICON_STAR + '</button>' +
    '<button class="tlater' + ((i.collectionIds || []).length ? ' on' : '') + '" data-save="' + esc(i.id) + '" aria-label="Αποθήκευση σε συλλογή">' + ICON_BOOKMARK + '</button>' +
    '<button class="tcol' + (i.watchLater ? ' on' : '') + '" data-later="' + esc(i.id) + '" aria-label="Θα το δω">' + ICON_CLOCK + '</button>';
  const meta = '<div class="meta"><span class="t"><strong>' + esc(who) + '</strong> · ' + esc(cleanTitle(i)) + '</span>' + linkBar(i) + '</div>';
  if (i.kind === 'image') {
    const cls = feedKind === 'image' ? 'hslot' : 'slot';
    return '<section class="' + cls + '"><div class="frame">' + star +
      '<img loading="lazy" src="' + esc(conv(i.filePath)) + '" alt="">' + meta + '</div></section>';
  }
  return '<section class="slot"><div class="frame">' + star +
    '<video controls playsinline preload="metadata" src="' + esc(conv(i.filePath)) + '"></video>' +
    '<button class="fs" data-fs="' + esc(i.id) + '" aria-label="Πλήρης οθόνη">' + ICON_FS + '</button>' + meta + '</div></section>';
}

function mountHub() {
  if (currentId || colId || feedKind === 'audio') return;
  const feed = document.getElementById('feed');
  if (!feed) return;
  feed.addEventListener('scroll', () => { if (searchOpen) closeSearch(); }, { passive: true });
  const batch = feedKind === 'image' ? 5 : 3;
  const endCard = () => '<section class="' + (feedKind === 'image' ? 'hslot' : 'slot') + ' endcard"><div><h2>Τέλος ουράς</h2>' +
    '<p class="muted">' + (prefs.dailyLimit ? 'Έφτασες το ημερήσιο όριο προβολών.' : 'Τα είδες όλα για αυτή την ουρά.') + ' Η ροή δεν είναι ατέρμονη.</p>' +
    '<div class="row"><button class="btn" id="qrestart">Νέα ουρά (αθέατα)</button><button class="btn" id="qall">Δείξε και τα προβεβλημένα</button></div></div></section>';
  const append = n => {
    let html = '';
    for (let k = 0; k < n; k++) { const i = nextFeed(); if (!i) break; feedShown.push(i.id); html += slotHTML(i); }
    if (html) feed.insertAdjacentHTML('beforeend', html);
    bindSlots();
    if (!html || queuePos >= queue.length) {
      if (!currentId && !colId) { if (feed.querySelector('.endcard') === null) feed.insertAdjacentHTML('beforeend', endCard()); if (feedIO) { feedIO.disconnect(); feedIO = null; } }
    }
  };
  const restored = feedShown.map(id => store.data.items.find(x => x.id === id)).filter(Boolean);
if (restored.length) { feed.insertAdjacentHTML('beforeend', restored.map(slotHTML).join('')); bindSlots(); }
else append(batch);
const sent = document.createElement('div');
  sent.className = 'sentinel';
  feed.appendChild(sent);
  feedIO = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { append(batch); feed.appendChild(sent); } }, { root: feed, rootMargin: '700px' });
  feedIO.observe(sent);
  if (feedKind !== 'image') {
    activeIO = new IntersectionObserver(es => es.forEach(e => {
      const v = e.target.querySelector('video');
      if (!v) return;
      if (e.isIntersecting && e.intersectionRatio >= 0.6) { if (prefs.autoplay) v.play().catch(() => {}); }
      else v.pause();
    }), { root: feed, threshold: [0, 0.6] });
    mo = new MutationObserver(() => feed.querySelectorAll('.slot:not([data-io])').forEach(s => { s.dataset.io = '1'; activeIO.observe(s); }));
    mo.observe(feed, { childList: true });
    feed.querySelectorAll('.slot').forEach(s => { s.dataset.io = '1'; activeIO.observe(s); });
  }
  if (feedKind === 'image') {
    const seenIO = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting || e.intersectionRatio < 0.6) return;
      const b = e.target.querySelector('[data-star]');
      if (!b) return;
      const i = store.data.items.find(x => x.id === b.dataset.star);
      if (i && !i.seenAt) { i.seenAt = new Date().toISOString(); store.upsert('items', i); }
    }), { root: feed, threshold: [0.6] });
    feed.querySelectorAll('.hslot').forEach(sl => seenIO.observe(sl));
  }
  const prev = document.getElementById('hprev'), next = document.getElementById('hnext');
  if (prev) prev.onclick = () => feed.scrollBy({ left: -feed.clientWidth, behavior: 'smooth' });
  if (next) next.onclick = () => feed.scrollBy({ left: feed.clientWidth, behavior: 'smooth' });
}

function bindSlots() {
  document.querySelectorAll('[data-star]:not([data-bound])').forEach(b => {
    b.dataset.bound = '1';
    b.onclick = async e => {
      e.stopPropagation();
      const i = store.data.items.find(x => x.id === b.dataset.star);
      if (!i) return;
      i.starred = !i.starred;
      i.updatedAt = new Date().toISOString();
      await store.upsert('items', i);
      b.classList.toggle('on', i.starred);
      const n = favCount();
      const badge = document.getElementById('favbadge');
      if (badge) badge.textContent = n;
      else if (n) { const mb = document.getElementById('modefav'); if (mb) mb.insertAdjacentHTML('beforeend', '<span class="badge" id="favbadge">' + esc(n) + '</span>'); }
      if (feedKind === 'fav' && !i.starred) { const sl = b.closest('.slot, .hslot'); if (sl) sl.remove(); }
    };
  });
  document.querySelectorAll('[data-colopen]').forEach(b => b.onclick = () => {
    colId = b.dataset.colopen; currentId = null; creatorTab = 'video';
    drawerOpen = false; searchOpen = false; query = ''; resetFeed(); render();
  });
  document.querySelectorAll('[data-save]:not([data-bound])').forEach(b => {
    b.dataset.bound = '1';
    b.onclick = async e => {
      e.stopPropagation();
      const i = store.data.items.find(x => x.id === b.dataset.save);
      if (!i) return;
      const r = await ask(saveSheetHTML(i));
      if (r.v !== 'ok') return;
      const picked = Object.keys(r.fields).filter(k => k.indexOf('col_') === 0 && r.fields[k]).map(k => k.slice(4));
      const nm = String(r.fields.newcol || '').trim();
      if (nm) {
        let c = store.live('collections').find(x => x.name.toLowerCase() === nm.toLowerCase());
        if (!c) c = await store.upsert('collections', createCollection({ name: nm }));
        picked.push(c.id);
      }
      i.collectionIds = [...new Set(picked)];
      i.updatedAt = new Date().toISOString();
      await store.upsert('items', i);
      b.classList.toggle('on', i.collectionIds.length > 0);
      if (colId && !inCol(i, colId)) { const sl = b.closest('.gcell'); if (sl) sl.remove(); }
    };
  });
  document.querySelectorAll('[data-later]:not([data-bound])').forEach(b => {
    b.dataset.bound = '1';
    b.onclick = async e => {
      e.stopPropagation();
      const i = store.data.items.find(x => x.id === b.dataset.later);
      if (!i) return;
      i.watchLater = !i.watchLater;
      i.updatedAt = new Date().toISOString();
      await store.upsert('items', i);
      b.classList.toggle('on', i.watchLater);
      if (feedKind === 'later' && !i.watchLater) { const sl = b.closest('.slot, .hslot'); if (sl) sl.remove(); }
    };
  });
  document.querySelectorAll('[data-editmeta]:not([data-bound])').forEach(b => {
    b.dataset.bound = '1';
    b.onclick = e => { e.stopPropagation(); const i = store.data.items.find(x => x.id === b.dataset.editmeta); if (i) openEditMeta(i); };
  });
  document.querySelectorAll('[data-fs]:not([data-bound])').forEach(b => {
    b.dataset.bound = '1';
    b.onclick = e => {
      e.stopPropagation();
      const v = b.closest('.frame').querySelector('video');
      if (v && v.requestFullscreen) v.requestFullscreen().catch(() => { viewer = b.dataset.fs; render(); });
      else { viewer = b.dataset.fs; render(); }
    };
  });
  document.querySelectorAll('[data-share]:not([data-bound])').forEach(b => {
    b.dataset.bound = '1';
    b.onclick = async e => {
      e.stopPropagation();
      const i = store.data.items.find(x => x.id === b.dataset.share);
      if (!i || !i.url) return;
      const pl = P();
      try {
        if (pl?.Share) await pl.Share.share({ title: cleanTitle(i), url: i.url, dialogTitle: 'Share συνδέσμου' });
        else if (navigator.share) await navigator.share({ title: cleanTitle(i), url: i.url });
        else { await navigator.clipboard.writeText(i.url); alert('Ο σύνδεσμος αντιγράφηκε.'); }
      } catch {}
    };
  });
  document.querySelectorAll('[data-addlink]:not([data-bound])').forEach(b => {
    b.dataset.bound = '1';
    b.onclick = async e => {
      e.stopPropagation();
      const i = store.data.items.find(x => x.id === b.dataset.addlink);
      if (!i) return;
      const r0 = await ask('<h2>Σύνδεσμος για «' + esc(cleanTitle(i)) + '»</h2>' +
        '<input type="text" id="lu" placeholder="https://…">' +
        '<div class="row"><button class="btn" data-v="ok">Αποθήκευση</button><button class="btn" data-v="">Άκυρο</button></div>');
      if (r0.v !== 'ok') return;
      const raw = String(r0.fields.lu || '').trim();
      if (!raw) return;
      try {
        const r = canonicalize(raw);
        await store.setLink(i.sha256, r.url, r.raw);
        i.url = r.url; i.rawUrl = r.raw; i.updatedAt = new Date().toISOString();
        await store.upsert('items', i);
        render();
      } catch (err) { alert(err.message); }
    };
  });
}

function tileHTML(i) {
  const media = i.kind === 'audio'
    ? (i.coverPath ? '<img class="th" data-src="' + esc(conv(i.coverPath)) + '" alt="">' : '<div class="th nonote">' + NOTE_SVG + '</div>') + '<span class="dur">' + fmtDur(i.durationMs) + '</span>'
    : i.kind === 'image'
    ? '<img class="th" data-src="' + esc(conv(i.filePath)) + '" alt="">'
    : (i.thumbPath
      ? '<img class="th" data-src="' + esc(conv(i.thumbPath)) + '" alt="">'
      : '<div class="th nothumb">▶</div>') +
      '<span class="dur">' + fmtDur(i.durationMs) + '</span>' +
      (i.positionMs > 1000 ? '<span class="resbadge">συνέχεια ' + fmtDur(i.positionMs) + '</span>' : '') +
      (i.seenAt ? '<span class="seenbadge">✓</span>' : '');
  return '<figure class="gcell">' +
    '<div class="gmedia" data-view="' + esc(i.id) + '" role="button" tabindex="0">' + media +
    '<button class="tstar' + (i.starred ? ' on' : '') + '" data-star="' + esc(i.id) + '" aria-label="Αγαπημένο">' + ICON_STAR + '</button>' +
    '<button class="tlater' + ((i.collectionIds || []).length ? ' on' : '') + '" data-save="' + esc(i.id) + '" aria-label="Αποθήκευση σε συλλογή">' + ICON_BOOKMARK + '</button>' +
    '<button class="tcol' + (i.watchLater ? ' on' : '') + '" data-later="' + esc(i.id) + '" aria-label="Θα το δω">' + ICON_CLOCK + '</button>' +
    '</div>' +
    '<figcaption class="gname">' + esc(cleanTitle(i)) + '</figcaption></figure>';
}

function creatorSpace(c) {
  const vids = store.live('items').filter(i => i.creatorId === c.id && i.kind === 'video');
  const imgs = store.live('items').filter(i => i.creatorId === c.id && i.kind === 'image');
  const auds = store.live('items').filter(i => i.creatorId === c.id && i.kind === 'audio');
  const list = creatorTab === 'video' ? vids : imgs;
  return '<main><div class="space" id="space">' +
    '<div class="spacetabs">' +
    '<button class="stab' + (creatorTab === 'video' ? ' on' : '') + '" data-ctab="video">Βίντεο <span>' + vids.length + '</span></button>' +
    '<button class="stab' + (creatorTab === 'image' ? ' on' : '') + '" data-ctab="image">Εικόνες <span>' + imgs.length + '</span></button>' +
    '</div>' +
    '<div class="row exporter"><button class="btn small" id="copyout">Αντιγραφή πίσω</button><button class="btn warn small" id="moveout">Μεταφορά πίσω</button></div>' +
    '<div class="bar out" id="bar2" hidden><span id="fill2"></span></div><p class="muted" id="prog2"></p>' +
    (list.length ? '<div class="grid2">' + list.map(tileHTML).join('') + '</div>'
                 : '<p class="muted empty2">Κενό εδώ.</p>') +
    '</div></main>';
}

function mountSpace() {
  const space = document.getElementById('space');
  if (!space) return;
  spaceIO = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const el = e.target;
    const src = el.dataset.src;
    if (src) { el.src = src; delete el.dataset.src; if (el.tagName === 'VIDEO') el.load(); }
    spaceIO.unobserve(el);
  }), { root: space, rootMargin: '300px' });
  space.querySelectorAll('[data-src]').forEach(el => {
    el.addEventListener('error', () => {
      el.classList.add('broken');
      const box = el.closest('.gmedia');
      if (box) box.classList.add('noimg');
    }, { once: true });
    spaceIO.observe(el);
  });
}

function collectionView() {
  const all = store.live('items').filter(i => inCol(i, colId) && i.filePath);
  const vids = all.filter(i => i.kind === 'video');
  const imgs = all.filter(i => i.kind === 'image');
  const auds = all.filter(i => i.kind === 'audio');
  const list = creatorTab === 'video' ? vids : imgs;
  return '<main><div class="space" id="space">' +
    '<div class="spacetabs">' +
    '<button class="stab' + (creatorTab === 'video' ? ' on' : '') + '" data-ctab="video">Βίντεο <span>' + vids.length + '</span></button>' +
    '<button class="stab' + (creatorTab === 'image' ? ' on' : '') + '" data-ctab="image">Εικόνες <span>' + imgs.length + '</span></button>' +
    '</div>' +
    (list.length ? '<div class="grid2">' + list.map(tileHTML).join('') + '</div>'
                 : '<p class="muted empty2">' + (colId === '__later' ? 'Κενή λίστα «θα το δω». Σημείωσε υλικό με το ρολόι πάνω στο πλαίσιο.' : 'Κενή συλλογή. Πάτα save σε υλικό και διάλεξέ την.') + '</p>') +
    '</div></main>';
}

function saveSheetHTML(i) {
  const cols = store.live('collections');
  return '<h2>Αποθήκευση σε συλλογή</h2>' +
    '<p class="muted">' + esc(cleanTitle(i)) + '</p>' +
    (cols.length ? '<div class="catlist">' + cols.map(c =>
      '<label class="check"><input type="checkbox" id="col_' + c.id + '"' + (inCol(i, c.id) ? ' checked' : '') + '> ' + esc(c.name) + '</label>').join('') + '</div>' : '') +
    '<input type="text" id="newcol" placeholder="νέα συλλογή με όνομα…">' +
    '<div class="row"><button class="btn" data-v="ok">Αποθήκευση</button><button class="btn" data-v="">Άκυρο</button></div>';
}

function catPanelView() {
  const cur = creator(currentId);
  const cats = store.live('categories');
  return '<div class="modal" id="catmodal"><div class="card"><h2>Κατηγορία</h2>' +
    '<p class="muted">Φίλτρο προβολής' + (cur ? ' · σύνδεση με «' + esc(cur.username) + '»' : '') + '</p>' +
    '<div class="catlist">' +
    '<button data-filter="" class="' + (!catFilter ? 'on' : '') + '">Όλες</button>' +
    cats.map(c => '<button data-filter="' + esc(c.id) + '" class="' + (catFilter === c.id ? 'on' : '') + '">' + esc(c.name) +
      (cur ? '<span class="btn small" data-assign="' + esc(c.id) + '">' + (cur.categoryId === c.id ? 'συνδεδεμένη' : 'σύνδεση') + '</span>' : '') +
      '</button>').join('') +
    (cur && cur.categoryId ? '<button data-assign="">Καμία σύνδεση</button>' : '') +
    '</div><div class="row"><button class="btn" id="catclose">Κλείσιμο</button></div></div></div>';
}

function viewerView() {
  const i = store.data.items.find(x => x.id === viewer);
  if (!i) return '';
  const c = creator(i.creatorId);
  return '<div class="viewer" id="viewer"><button class="icon-btn x" id="vclose">✕</button>' +
    (i.kind === 'image'
      ? '<img src="' + esc(conv(i.filePath)) + '" alt="">'
      : '<div class="vwrap"><video controls autoplay playsinline' + (i.thumbPath ? ' poster="' + esc(conv(i.thumbPath)) + '"' : '') + ' data-resume="' + esc(i.id) + '" src="' + esc(conv(i.filePath)) + '"></video>' +
        '<div class="gest" id="gest"></div><div class="gtoast" id="gtoast"></div></div>') +
    '<div class="vbar"><span class="t"><strong>' + esc(c ? c.username : '—') + '</strong> · ' + esc(cleanTitle(i)) +
    ((i.tags || []).length ? '<span class="tagrow">' + i.tags.map(t => '<span class="tag">' + esc(t) + '</span>').join('') + '</span>' : '') + '</span>' +
    '<button class="icon-btn' + (i.watchLater ? ' on' : '') + '" data-later="' + esc(i.id) + '" aria-label="Θα το δω">' + ICON_CLOCK + '</button>' +
    '<button class="icon-btn" data-editmeta="' + esc(i.id) + '" aria-label="Σημείωση και tags">' + ICON_NOTE + '</button>' +
    '<button class="star vstar' + (i.starred ? ' on' : '') + '" data-star="' + esc(i.id) + '" aria-label="Αγαπημένο">' + ICON_STAR + '</button>' +
    '<button class="icon-btn' + ((i.collectionIds || []).length ? ' on' : '') + '" data-save="' + esc(i.id) + '" aria-label="Αποθήκευση σε συλλογή">' + ICON_BOOKMARK + '</button>' +
    linkBar(i) + '</div></div>';
}

function bindHoldSpeed() {
  document.querySelectorAll('.slot video:not([data-hold])').forEach(v => {
    v.dataset.hold = '1';
    let t = null, held = false, prev = 1, sx = 0, sy = 0;
    const toast = document.getElementById('feedtoast');
    const show = m => { if (!toast) return; toast.textContent = m; toast.classList.add('on'); clearTimeout(show._t); show._t = setTimeout(() => toast.classList.remove('on'), 600); };
    v.addEventListener('pointerdown', e => {
      sx = e.clientX; sy = e.clientY; held = false;
      t = setTimeout(() => { held = true; prev = v.playbackRate; v.playbackRate = 2; show('2×'); }, 350);
    });
    const move = e => { if (Math.hypot(e.clientX - sx, e.clientY - sy) > 12) { clearTimeout(t); if (held) { v.playbackRate = prev; held = false; } } };
    const up = () => { clearTimeout(t); if (held) { v.playbackRate = prev; held = false; } };
    v.addEventListener('pointermove', move);
    v.addEventListener('pointerup', up);
    v.addEventListener('pointercancel', up);
  });
}

function bindGestures() {
  const g = document.getElementById('gest');
  const v = document.querySelector('#viewer video');
  const t = document.getElementById('gtoast');
  if (!g || !v) return;
  let last = 0, lpTimer = null, lp = false, prevRate = 1;
  const show = m => { if (!t) return; t.textContent = m; t.classList.add('on'); clearTimeout(show._t); show._t = setTimeout(() => t.classList.remove('on'), 700); };
  g.addEventListener('pointerdown', () => {
    lp = false;
    lpTimer = setTimeout(() => { lp = true; prevRate = v.playbackRate; v.playbackRate = 2; show('2×'); }, 450);
  });
  const up = () => { clearTimeout(lpTimer); if (lp) { v.playbackRate = prevRate; lp = false; } };
  g.addEventListener('pointerup', up);
  g.addEventListener('pointercancel', up);
  g.addEventListener('pointerleave', up);
  g.addEventListener('click', e => {
    if (lp) { lp = false; return; }
    const now = Date.now();
    const r = g.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    if (now - last < 300) {
      last = 0;
      if (x < 0.33) { v.currentTime = Math.max(0, v.currentTime - 10); show('−10″'); }
      else if (x > 0.67) { v.currentTime = Math.min(v.duration || 1e9, v.currentTime + 10); show('+10″'); }
      else { if (v.paused) v.play().catch(() => {}); else v.pause(); show(v.paused ? '❚❚' : '▶'); }
    } else {
      last = now;
      setTimeout(() => { if (last === now) { if (v.paused) v.play().catch(() => {}); else v.pause(); } }, 300);
    }
  });
}

function bindResume() {
  document.querySelectorAll('video[data-resume]:not([data-rb])').forEach(v => {
    v.dataset.rb = '1';
    const id = v.dataset.resume;
    v.addEventListener('loadedmetadata', () => {
      const i = store.data.items.find(x => x.id === id);
      if (i && i.positionMs > 1000 && i.positionMs < v.duration * 1000 - 2000) v.currentTime = i.positionMs / 1000;
    });
    const save = () => {
      const i = store.data.items.find(x => x.id === id);
      if (!i) return;
      const ms = v.ended ? 0 : Math.round(v.currentTime * 1000);
      if ((v.ended || (v.duration && v.currentTime / v.duration >= 0.9)) && !i.seenAt) {
        i.seenAt = new Date().toISOString();
        store.upsert('items', i);
      }
      if (Math.abs(ms - (i.positionMs || 0)) > 800) {
        i.positionMs = ms; i.updatedAt = new Date().toISOString();
        store.upsert('items', i);
      }
    };
    v.addEventListener('pause', save);
    v.addEventListener('ended', save);
  });
}

function wire() {
  wirePlayer();
  bindMusic();
  const on = (id, ev, fn) => { const el = document.getElementById(id); if (el) el[ev] = fn; };
  on('menu', 'onclick', () => { drawerOpen = !drawerOpen; render(); });
  on('scrim', 'onclick', () => { drawerOpen = false; render(); });
  on('searchbtn', 'onclick', () => { searchOpen = !searchOpen; render(); const q = document.getElementById('q'); if (q) q.focus(); });
  on('q', 'oninput', e => { query = e.target.value; render(); const q = document.getElementById('q'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } });
  on('modevideo', 'onclick', () => { feedKind = 'video'; resetFeed(); render(); });
  on('modeimage', 'onclick', () => { feedKind = 'image'; resetFeed(); render(); });
  on('modefav', 'onclick', () => { feedKind = 'fav'; resetFeed(); render(); });
  on('seentgl', 'onclick', () => { hubOnlyUnseen = !hubOnlyUnseen; resetFeed(); render(); });
  on('dlim', 'onchange', e => { prefs = savePrefs({ dailyLimit: Math.max(0, parseInt(e.target.value, 10) || 0) }); resetFeed(); render(); });
  const bs = document.getElementById('br_src');
  if (bs) bs.value = (prefs.bridge || {}).sourceVal || 'favorites';
  on('br_en', 'onchange', e => { prefs = savePrefs({ bridge: { ...(prefs.bridge || {}), enabled: e.target.checked } }); runShareExport(); });
  on('br_provider', 'onchange', e => { prefs = savePrefs({ bridgeProvider: e.target.checked }); syncBridgeSnapshot(); if (e.target.checked) ingestBridgeReports(); });
  on('br_src', 'onchange', e => { prefs = savePrefs({ bridge: { ...(prefs.bridge || {}), sourceVal: e.target.value } }); runShareExport(); });
  on('br_pick', 'onclick', async () => {
    const E = P()?.Exporter;
    if (!E) { alert('Απαιτείται native build.'); return; }
    const t = await E.pickDest();
    prefs = savePrefs({ bridge: { ...(prefs.bridge || {}), treeUri: t.treeUri } });
    runShareExport(); render();
  });
  on('br_now', 'onclick', runShareExport);
  on('autopick', 'onclick', async () => {
    const E = P()?.Exporter;
    if (!E) { alert('Απαιτείται native build.'); return; }
    const t = await E.pickDest();
    prefs = savePrefs({ autoBackup: { ...(prefs.autoBackup || {}), treeUri: t.treeUri } });
    render();
  });
  on('autoen', 'onchange', e => { prefs = savePrefs({ autoBackup: { ...(prefs.autoBackup || {}), enabled: e.target.checked } }); });
  on('autopass', 'onchange', e => { prefs = savePrefs({ autoBackup: { ...(prefs.autoBackup || {}), pass: e.target.value } }); });
  on('autoevery', 'onchange', e => { prefs = savePrefs({ autoBackup: { ...(prefs.autoBackup || {}), every: Math.max(1, parseInt(e.target.value, 10) || 10) } }); });
  on('intgo', 'onclick', runIntegrity);
  document.querySelectorAll('[data-snaprestore]').forEach(b => b.onclick = async () => {
    const sn = store.snapshots.find(x => x.id === b.dataset.snaprestore);
    if (!sn) return;
    const r = await ask('<h2>Επαναφορά snapshot</h2><p class="muted">' + esc(sn.reason) + ' · ' + esc(sn.at.slice(0, 16).replace('T', ' ')) + '. Η τρέχουσα κατάσταση αντικαθίσταται.</p><div class="row"><button class="btn warn" data-v="yes">Επαναφορά</button><button class="btn" data-v="">Άκυρο</button></div>');
    if (r.v !== 'yes') return;
    await store.restoreSnapshot(sn.id);
    resetFeed(); render();
  });
  on('catbtn', 'onclick', () => { catPanel = true; render(); });
  on('catclose', 'onclick', () => { catPanel = false; render(); });
  on('catmodal', 'onclick', e => { if (e.target.id === 'catmodal') { catPanel = false; render(); } });
  on('assigncat', 'onclick', () => { catPanel = true; render(); });
  on('uncat', 'onclick', async () => {
    const cur = creator(currentId);
    if (!cur) return;
    cur.categoryId = null; cur.updatedAt = new Date().toISOString();
    await store.upsert('creators', cur);
    resetFeed(); render();
  });
  on('allbtn', 'onclick', () => { currentId = null; searchOpen = false; query = ''; resetFeed(); render(); });
  const closeViewer = () => { const vv = document.querySelector('#viewer video'); if (vv) vv.pause(); viewer = null; render(); };
  on('vclose', 'onclick', closeViewer);
  on('viewer', 'onclick', e => { if (e.target.id === 'viewer') closeViewer(); });
  on('undo', 'onclick', async () => { clearTimeout(undoTimer); const id = undoSnap; undoSnap = null; await store.restoreSnapshot(id); resetFeed(); render(); });
  on('delcreator', 'onclick', deleteCreator);
  on('movecreator', 'onclick', moveCreator);
  on('autoplay', 'onchange', e => { prefs = savePrefs({ autoplay: e.target.checked }); });
  const setChannel = (k, val) => {
    if (!hexRgb(val)) return;
    const mode = themeMode();
    const ch = channelsFor(mode);
    ch[k] = val.toLowerCase();
    const key = world === 'music' ? 'musicChannels' : 'channels';
    prefs = savePrefs({ [key]: { ...(prefs[key] || {}), [mode]: ch } });
    applyTheme();
    rethemeSurfaces();
    const c = document.getElementById('ch_' + k), hx = document.getElementById('hx_' + k);
    if (c) c.value = ch[k];
    if (hx) hx.value = ch[k];
  };
  CHANNELS.forEach(k => {
    on('ch_' + k, 'oninput', e => setChannel(k, e.target.value));
    on('hx_' + k, 'onchange', e => setChannel(k, e.target.value.trim()));
  });
  on('chreset', 'onclick', () => {
    const mode = themeMode();
    const key = world === 'music' ? 'musicChannels' : 'channels';
    const defs = world === 'music' ? MUSIC_CHANNELS[mode] : DEFAULT_CHANNELS[mode];
    prefs = savePrefs({ [key]: { ...(prefs[key] || {}), [mode]: { ...defs } } });
    applyTheme(); render();
  });
  on('chrand', 'onclick', () => {
    const mode = themeMode();
    const key = world === 'music' ? 'musicChannels' : 'channels';
    prefs = savePrefs({ [key]: { ...(prefs[key] || {}), [mode]: randomChannels(mode) } });
    applyTheme(); render();
  });
  on('chcopy', 'onclick', async () => {
    const json = JSON.stringify(channelsFor(themeMode()), null, 2);
    try { await navigator.clipboard.writeText(json); alert('Η παλέτα αντιγράφηκε.'); }
    catch { alert(json); }
  });
  on('homebtn', 'onclick', goHub);
  on('brand', 'onclick', goHub);
  document.querySelectorAll('[data-cab]').forEach(b => b.onclick = () => {
const k = b.dataset.cab;
const cab = b.closest('.cabinet');
const body = cab === null ? null : cab.querySelector('.body');
const willOpen = body === null ? false : body.hidden;
document.querySelectorAll('#drawer .cabinet').forEach(c => {
const bb = c.querySelector('.body');
if (bb !== null) bb.hidden = true;
const btn = c.querySelector('[data-cab]');
const sign = btn === null ? null : btn.querySelector('span');
if (sign !== null) sign.textContent = '+';
});
if (willOpen && body !== null) {
body.hidden = false;
const sign = b.querySelector('span');
if (sign !== null) sign.textContent = '−';
}
for (const key of Object.keys(openCab)) openCab[key] = false;
openCab[k] = willOpen;
});
  document.querySelectorAll('[data-ctab]').forEach(b => b.onclick = () => { creatorTab = b.dataset.ctab; render(); });
  document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { currentId = b.dataset.open; colId = null; creatorTab = 'video'; searchOpen = false; query = ''; drawerOpen = false; resetFeed(); render(); });
  document.querySelectorAll('[data-openitem]').forEach(b => b.onclick = () => { const it = store.data.items.find(x => x.id === b.dataset.openitem); if (it && it.kind === 'image' && !it.seenAt) { it.seenAt = new Date().toISOString(); store.upsert('items', it); } viewer = b.dataset.openitem; searchOpen = false; query = ''; render(); });
  document.querySelectorAll('[data-filter]').forEach(b => b.onclick = e => {
    if (e.target.dataset.assign !== undefined) return;
    catFilter = b.dataset.filter || null; resetFeed(); render();
  });
  document.querySelectorAll('[data-assign]').forEach(b => b.onclick = e => {
    e.stopPropagation();
    const cur = creator(currentId);
    if (cur) { cur.categoryId = b.dataset.assign || null; cur.updatedAt = new Date().toISOString(); store.upsert('creators', cur).then(() => { resetFeed(); render(); }); }
  });
  on('addc', 'onclick', async () => {
    const v = document.getElementById('newc').value.trim();
    if (!v) return;
    try {
      const c = await store.upsert('creators', createCreator({ username: v }));
      const Imp = P()?.Importer;
      if (Imp) await Imp.ensureCreatorDir({ username: v }).catch(() => {});
      drawerOpen = false; searchOpen = false; query = ''; resetFeed(); render();
    } catch (e) { alert(e.message); }
  });
  on('addcol', 'onclick', async () => {
    const v = document.getElementById('newcolname').value.trim();
    if (!v) return;
    try { await store.upsert('collections', createCollection({ name: v })); render(); }
    catch (e) { alert(e.message); }
  });
  on('colrename', 'onclick', async () => {
    const c = store.live('collections').find(x => x.id === colId);
    if (!c) return;
    const r = await ask('<h2>Μετονομασία συλλογής</h2><input type="text" id="cn" value="' + esc(c.name) + '"><div class="row"><button class="btn" data-v="ok">Αποθήκευση</button><button class="btn" data-v="">Άκυρο</button></div>');
    if (r.v !== 'ok') return;
    const nm = String(r.fields.cn || '').trim();
    if (!nm) return;
    c.name = nm; c.updatedAt = new Date().toISOString();
    await store.upsert('collections', c);
    render();
  });
  on('coldel', 'onclick', async () => {
    const c = store.live('collections').find(x => x.id === colId);
    if (!c) return;
    const n = store.live('items').filter(i => inCol(i, c.id)).length;
    const r = await ask('<h2>Διαγραφή «' + esc(c.name) + '»</h2><p class="muted">' + esc(n) + ' αντικείμενα χάνουν την ένταξή τους· τα αρχεία και τα αγαπημένα μένουν.</p><div class="row"><button class="btn danger" data-v="yes">Διαγραφή</button><button class="btn" data-v="">Άκυρο</button></div>');
    if (r.v !== 'yes') return;
    const snap = await store.snapshot('delete-collection');
    for (const i of store.live('items').filter(x => inCol(x, c.id))) {
      i.collectionIds = (i.collectionIds || []).filter(x => x !== c.id);
      i.updatedAt = new Date().toISOString();
      await store.upsert('items', i);
    }
    await store.delete('collections', c.id);
    undoSnap = snap.id; colId = null; resetFeed(); render();
  });
  on('addcat', 'onclick', async () => {
    const v = document.getElementById('newcat').value.trim();
    if (!v) return;
    try { await store.upsert('categories', createCategory({ name: v })); render(); }
    catch (e) { alert(e.message); }
  });
  on('linkgo', 'onclick', runLinkTool);
  on('linkin', 'onkeydown', e => { if (e.key === 'Enter') runLinkTool(); });
  on('pickv', 'onclick', () => startImport(false));
  on('pickf', 'onclick', () => startImport(true));
  on('move', 'onchange', e => { moveEnabled = e.target.checked; });
  on('copyout', 'onclick', () => exportMedia(false, currentId));
  on('moveout', 'onclick', () => exportMedia(true, currentId));
  on('exp', 'onclick', exportBackup);
  on('imp', 'onclick', importBackup);
}

document.addEventListener('click', e => {
  if (e.target.closest('button')) return;
  const t = e.target.closest('[data-view]');
  if (!t) return;
  const it = store.data.items.find(x => x.id === t.dataset.view);
  if (world === 'music' && it && it.kind !== 'audio') return;
  if (it && it.kind === 'audio') {
    const list = audioContext();
    const idx = list.findIndex(x => x.id === it.id);
    playContext(idx >= 0 ? list : allAudio(), idx >= 0 ? idx : 0, !(currentId || colId));
    return;
  }
  if (it && it.kind === 'image' && !it.seenAt) { it.seenAt = new Date().toISOString(); store.upsert('items', it); }
  viewer = t.dataset.view; render();
});
document.addEventListener('keydown', e => {
  const t = e.target.closest ? e.target.closest('[data-view]') : null;
  if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); viewer = t.dataset.view; render(); }
});
document.addEventListener('pointerdown', e => {
  if (searchOpen && !e.target.closest('.searchwrap') && !e.target.closest('#searchbtn')) closeSearch();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSearch(); });

async function ocrItem(i) {
  const O = P()?.Ocr;
  if (!O || !i.filePath) return null;
  try { const r = await O.ocrFile({ path: i.filePath }); return String(r.text || ''); } catch { return null; }
}
async function attachOcrLink(i) {
  if (i.url || !i.sha256) return false;
  const u = extractUrl(i.ocrText || '');
  if (!u) return false;
  try {
    const c = canonicalize(u);
    await store.setLink(i.sha256, c.url, c.raw);
    i.url = c.url; i.rawUrl = c.raw;
    return true;
  } catch { return false; }
}
async function openEditMeta(i) {
  const r = await ask('<h2>Σημείωση & tags</h2>' +
    '<textarea id="nt" rows="4" placeholder="Τι κρατάς από αυτό…">' + esc(i.notes || '') + '</textarea>' +
    '<input type="text" id="tg" placeholder="tags, χωρισμένα με κόμμα" value="' + esc((i.tags || []).join(', ')) + '">' +
    '<label class="check"><input type="checkbox" id="unseen"' + (i.seenAt ? '' : ' checked') + '> Σημείωση ως αθέατο</label>' +
    (i.kind === 'audio' ? '<div class="row"><button class="btn small" data-v="cover">Εξώφυλλο από εικόνα</button></div>' : '') +
    (i.kind === 'image'
      ? (i.ocrText ? '<div class="linkres"><code style="white-space:pre-wrap">' + esc(i.ocrText.slice(0, 600)) + '</code></div>'
                   : '<p class="muted">Δεν έχει σαρωθεί κείμενο ακόμα.</p>') +
        '<div class="row"><button class="btn small" data-v="rescan">Επανασάρωση OCR</button></div>'
      : '') +
    '<div class="row"><button class="btn" data-v="ok">Αποθήκευση</button><button class="btn" data-v="">Άκυρο</button></div>');
  if (r.v === 'cover') {
    const Imp = P()?.Importer;
    if (Imp) {
      try {
        const pk = await Imp.pickCover();
        const cp = await Imp.copyCover({ dest: i.filePath + '.cover.jpg', uri: pk.uri });
        i.coverPath = cp.path; i.updatedAt = new Date().toISOString();
        await store.upsert('items', i);
      } catch (e) { alert(e.message || e); }
    }
    render(); openEditMeta(i); return;
  }
  if (r.v === 'rescan') {
    const txt = await ocrItem(i);
    if (txt !== null) { i.ocrText = txt; await attachOcrLink(i); await store.upsert('items', i); }
    render();
    openEditMeta(i);
    return;
  }
  if (r.v !== 'ok') return;
  i.notes = String(r.fields.nt || '').slice(0, 2000);
  i.tags = parseTags(r.fields.tg);
  i.seenAt = r.fields.unseen ? '' : (i.seenAt || new Date().toISOString());
  i.updatedAt = new Date().toISOString();
  await store.upsert('items', i);
  render();
}

async function runIntegrity() {
  const Imp = P()?.Importer;
  const box = document.getElementById('intout');
  if (!Imp || !box) return;
  box.innerHTML = '<p class="muted">Ελέγχω…</p>';
  const disk = (await Imp.listFiles()).files || [];
  const refs = new Set();
  const problems = [];
  for (const i of store.live('items').filter(x => x.filePath)) {
    refs.add(i.filePath);
    if (i.thumbPath) refs.add(i.thumbPath);
    if (!i.sha256) continue;
    try {
      const r = await Imp.hashFile({ path: i.filePath });
      if (r.sha !== i.sha256) problems.push('ΑΛΛΟΙΩΜΕΝΟ: ' + cleanTitle(i));
    } catch { problems.push('ΛΕΙΠΕΙ: ' + cleanTitle(i)); }
  }
  const orphans = disk.filter(p => !refs.has(p) && !p.endsWith('.jpg') && p.indexOf('.part-') < 0);
  box.innerHTML = '<div class="linkres"><code>' +
    (problems.length ? problems.map(esc).join('<br>') : 'Όλα τα αρχεία ταιριάζουν με τα SHA-256 τους.') + '</code>' +
    '<p class="muted">Ορφανά στον δίσκο: ' + orphans.length + '</p>' +
    (orphans.length ? '<code>' + orphans.map(p => esc(p.split('/').pop())).join('<br>') + '</code>' : '') + '</div>';
}

function runLinkTool() {
  const inp = document.getElementById('linkin');
  const box = document.getElementById('linkout');
  if (!inp || !box) return;
  const raw = inp.value.trim();
  if (!raw) { box.innerHTML = '<p class="muted">Βάλε έναν σύνδεσμο.</p>'; return; }
  try {
    const r = canonicalize(raw);
    box.innerHTML = '<div class="linkres"><code>' + esc(r.url) + '</code>' +
      '<p class="muted">' + (r.shortener ? 'Shortener: κρατήθηκε ως έχει· η επίλυση θέλει δίκτυο.' : (r.changed ? 'Αφαιρέθηκαν tracking και περιττές παράμετροι.' : 'Ήδη καθαρός.')) + '</p>' +
      '<div class="row"><button class="btn small" data-copylink="' + esc(r.url) + '">Αντιγραφή</button>' +
      '<button class="btn small warn" data-sharelink="' + esc(r.url) + '">Share</button></div></div>';
  } catch (e) {
    box.innerHTML = '<p class="muted">' + esc(e.message) + '</p>';
  }
}

document.addEventListener('click', async e => {
  const c = e.target.closest('[data-copylink]');
  const sh = e.target.closest('[data-sharelink]');
  if (c) {
    try {
      await navigator.clipboard.writeText(c.dataset.copylink);
      c.textContent = 'Αντιγράφηκε';
      setTimeout(() => { c.textContent = 'Αντιγραφή'; }, 1500);
    } catch { alert(c.dataset.copylink); }
  } else if (sh) {
    const url = sh.dataset.sharelink;
    const pl = P();
    try {
      if (pl?.Share) await pl.Share.share({ url, dialogTitle: 'Share συνδέσμου' });
      else if (navigator.share) await navigator.share({ url });
      else { await navigator.clipboard.writeText(url); alert('Αντιγράφηκε.'); }
    } catch {}
  }
});

document.addEventListener('click', e => {
if (e.target.closest('#qrestart') !== null) { hubOnlyUnseen = true; resetFeed(); render(); return; }
if (e.target.closest('#qall') !== null) { hubOnlyUnseen = false; resetFeed(); render(); }
});
window.addEventListener('resize', positionSeekButtons);
document.addEventListener('keydown', e => {
  const bar = e.target && e.target.closest ? e.target.closest('#pp_seek') : null;
  if (bar === null) return;
  const dur = musDur();
  if (dur <= 0) return;
  const cur = PS.positionMs / 1000;
  let to = null;
  if (e.key === 'ArrowRight' || e.key === 'ArrowUp') to = cur + 5;
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') to = cur - 5;
  else if (e.key === 'PageUp') to = cur + 30;
  else if (e.key === 'PageDown') to = cur - 30;
  else if (e.key === 'Home') to = 0;
  else if (e.key === 'End') to = dur / 1000 - 1;
  if (to === null) return;
  e.preventDefault();
  musSeek(to);
});
function ensureLyricsRemove() {
  const box = document.getElementById('lyredit');
  if (box === null || document.getElementById('lyr_remove') !== null) return;
  const foot = box.querySelector('.upfoot') || box;
  const b = document.createElement('button');
  b.id = 'lyr_remove';
  b.className = 'btn warn';
  b.type = 'button';
  b.textContent = 'Αφαίρεση στίχων';
  b.className = 'btn small warn';
  b.onclick = async () => {
    const it = musItem();
    if (!it) return;
    const ta = document.getElementById('lyr_text');
    if (ta !== null) {
      ta.value = '';
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      ta.focus();
    }
    await store.upsert('items', { ...it, lyrics: '', lyricsRemoved: true, updatedAt: new Date().toISOString() });
    lyrCache.delete(it.id);
    lyricsOn = false;
    lyrPanelKey = '';
    mountLyricsAffordance();
    mountLyricsPanel();
    say('Οι στίχοι αφαιρέθηκαν.');
  };
  foot.appendChild(b);
}
document.addEventListener('click', () => { setTimeout(ensureLyricsRemove, 0); }, true);
function say(m) { const el = document.getElementById('prog'); if (el) el.textContent = m; }
function progress(percent, label) {
  const bar = document.getElementById('bar'), fill = document.getElementById('fill');
  if (bar) bar.hidden = false;
  if (fill) fill.style.width = Math.max(0, Math.min(100, percent)) + '%';
  say(label);
}
function progress2(percent, label) {
  const bar = document.getElementById('bar2'), fill = document.getElementById('fill2'), pr = document.getElementById('prog2');
  if (bar) bar.hidden = false;
  if (fill) fill.style.width = Math.max(0, Math.min(100, percent)) + '%';
  if (pr) pr.textContent = label;
}
/* Διαβάζει τις τιμές των input ΠΡΙΝ κλείσει το modal — αλλιώς χάνονται. */
function ask(html) {
  return new Promise(resolve => {
    const d = document.createElement('div');
    d.className = 'modal';
    d.innerHTML = '<div class="card">' + html + '</div>';
    document.body.appendChild(d);
    d.querySelectorAll('button[data-v]').forEach(b => b.onclick = () => {
      const fields = {};
      d.querySelectorAll('input[id],textarea[id]').forEach(inp => { fields[inp.id] = inp.type === 'checkbox' ? inp.checked : inp.value; });
      const v = b.dataset.v;
      d.remove();
      resolve({ v, fields });
    });
  });
}

async function deleteCreator() {
  const c = creator(currentId);
  if (!c) return;
  const items = store.live('items').filter(i => i.creatorId === c.id);
  const r = await ask('<h2>Διαγραφή «' + esc(c.username) + '»</h2>' +
    '<p class="muted">Ο δημιουργός και τα ' + items.length + ' αρχεία του διαγράφονται. Οι σύνδεσμοι μένουν στο μητρώο ανά SHA-256. Αναίρεση εντός 5″.</p>' +
    '<div class="row"><button class="btn danger" data-v="yes">Διαγραφή</button><button class="btn" data-v="">Άκυρο</button></div>');
  if (r.v !== 'yes') return;
  const snap = await store.snapshot('delete-creator');
  const Imp = P()?.Importer;
  for (const i of items) {
    if (Imp && i.filePath) await Imp.deleteLibraryFile({ path: i.filePath }).catch(() => {});
    await store.delete('items', i.id);
  }
  await store.delete('creators', c.id);
  undoSnap = snap.id; currentId = null; searchOpen = false; query = ''; resetFeed(); render();
}

async function moveCreator() {
  const c = creator(currentId);
  if (!c) return;
  const others = store.live('creators').filter(x => x.id !== c.id);
  if (!others.length) { alert('Δεν υπάρχει άλλος δημιουργός.'); return; }
  const r = await ask('<h2>Μεταφορά περιεχομένου «' + esc(c.username) + '»</h2>' +
    '<p class="muted">Όλα τα αρχεία του πάνε στον φάκελο άλλου δημιουργού.</p>' +
    '<div class="catlist">' + others.map(o => '<button data-v="' + esc(o.id) + '">' + esc(o.username) + '</button>').join('') + '</div>' +
    '<div class="row"><button class="btn" data-v="">Άκυρο</button></div>');
  if (!r.v) return;
  const target = creator(r.v);
  const Imp = P()?.Importer;
  if (!Imp) { alert('Απαιτείται native build.'); return; }
  const snap = await store.snapshot('move-creator');
  await Imp.ensureCreatorDir({ username: target.username }).catch(() => {});
  for (const i of store.live('items').filter(x => x.creatorId === c.id)) {
    const placed = await Imp.placeForCreator({ path: i.filePath, username: target.username });
    i.creatorId = target.id; i.filePath = placed.path; i.updatedAt = new Date().toISOString();
    await store.upsert('items', i);
  }
  undoSnap = snap.id; currentId = null; resetFeed(); render();
}

async function startImport(folder, prefiles) {
  if (busy) return;
  const Imp = P()?.Importer;
  if (!Imp) { alert('Η εισαγωγή απαιτεί το native build στο κινητό.'); return; }
  busy = true;
  try {
    let files, folderName = '';
    if (prefiles && prefiles.length) {
      files = prefiles;
    } else if (folder) {
      const t = await Imp.pickFolder();
      folderName = (t.name || '').split(':').pop().split('/').filter(Boolean).pop() || '';
      files = (await Imp.listFolder({ treeUri: t.treeUri })).files;
    } else files = (await Imp.pickVideos()).files;
    if (!files.length) { say('Κενή επιλογή.'); return; }
    const existing = store.live('creators').map(c => c.username);
    const a0 = await ask('<h2>Δημιουργός για ' + files.length + ' αρχεία</h2>' +
      '<input type="text" id="cu" value="' + esc(folderName) + '" placeholder="username" list="cl">' +
      '<datalist id="cl">' + existing.map(u => '<option value="' + esc(u) + '">').join('') + '</datalist>' +
      '<div class="row"><button class="btn" data-v="ok">Συνέχεια</button><button class="btn" data-v="">Άκυρο</button></div>');
    if (a0.v === '') return;
    const name = String(a0.fields.cu || '').trim() || folderName || 'unknown';
    let c = store.live('creators').find(x => x.username === name);
    if (!c) c = await store.upsert('creators', createCreator({ username: name }));
    await Imp.ensureCreatorDir({ username: name }).catch(() => {});
    progress(0, 'Μεταφορά 0/' + files.length);
    const listen = await Imp.addListener('progress', ev => progress(ev.percent, ev.name + ' (' + (ev.index + 1) + '/' + ev.total + ') ' + ev.percent + '%'));
    let res;
    try { res = await Imp.importFiles({ files }); } finally { await listen.remove(); }
    let committed = 0, skipped = 0, replaced = 0;
    for (const s of res.files) {
      const dup = findDuplicate(store.data.items, s);
      let action = 'commit';
      if (dup.type === 'exact') {
        const dr = await ask('<h2>Διπλότυπο: ' + esc(s.name) + '</h2><p class="muted">Ίδιο SHA-256 με «' + esc(cleanTitle(dup.match)) + '».</p>' +
          '<div class="row"><button class="btn warn" data-v="replace">Αντικατάσταση</button><button class="btn" data-v="keep">Διατήρηση παλιού</button></div>');
        action = dr.v;
      }
      if (action === 'replace') { await Imp.deleteLibraryFile({ path: dup.match.filePath }); await store.delete('items', dup.match.id); replaced++; }
      if (action === 'keep') { await Imp.deleteLibraryFile({ path: s.path }); skipped++; }
      else {
        const placed = await Imp.placeForCreator({ path: s.path, username: name });
        const thumb = placed.poster || s.poster || '';
        const reg = store.getLink(s.sha256) || store.data.items.find(x => x.sha256 === s.sha256 && x.url) || null;
        const rec = createItem({
          kind: classify(s.mime, s.name),
          title: s.name, filePath: placed.path, mime: s.mime, sizeBytes: s.size,
          durationMs: s.duration, sha256: s.sha256, creatorId: c.id, status: 'imported', thumbPath: thumb,
          url: reg ? reg.url : '', rawUrl: reg ? reg.rawUrl : ''
        });
        if (rec.kind === 'audio' && s.meta) {
          if (s.meta.title) rec.title = s.meta.title;
          rec.album = s.meta.album || '';
          rec.coverPath = placed.cover || '';
          rec.artistTag = s.meta.artist || '';
          rec.durationMs = s.meta.duration || s.duration || 0;
        }
        if (rec.kind === 'image') {
          const txt = await ocrItem(rec);
          if (txt !== null) { rec.ocrText = txt; await attachOcrLink(rec); }
        }
        await store.upsert('items', rec);
        committed++;
      }
      if (moveEnabled) await Imp.deleteSource({ uri: s.uri }).catch(() => {});
    }
    drawerOpen = false; searchOpen = false; query = ''; resetFeed();
    progress(100, 'Τέλος: ' + committed + ' νέα, ' + replaced + ' αντικαταστάσεις, ' + skipped + ' διατηρήθηκαν.');
    render();
  } catch (e) { alert('Σφάλμα εισαγωγής: ' + (e.message || e)); }
  finally { busy = false; }
}

async function exportMedia(move, cid, kind, sel) {
  if (busy) return;
  const E = P()?.Exporter, Imp = P()?.Importer;
  if (!E || !Imp) { alert('Η εξαγωγή απαιτεί το native build.'); return; }
  const media = store.live('items').filter(i => (kind ? i.kind === kind : isMedia(i)) && i.filePath && (!cid || i.creatorId === cid) && (!sel || musicList(store.data, sel).some(x => x.id === i.id)));
  if (!media.length) { say('Δεν υπάρχουν media εδώ.'); return; }
  busy = true;
  try {
    const t = await E.pickDest();
    progress2(0, 'Εξαγωγή 0/' + media.length);
    const listen = await E.addListener('progress', ev => progress2(ev.percent, ev.name + ' (' + (ev.index + 1) + '/' + ev.total + ') ' + ev.percent + '%'));
    let res;
    try { res = await E.exportFiles({ treeUri: t.treeUri, files: media.map(v => ({ path: v.filePath, name: v.title, sha256: v.sha256, mime: v.mime })) }); }
    finally { await listen.remove(); }
    if (move) for (const v of media) { await Imp.deleteLibraryFile({ path: v.filePath }); await store.delete('items', v.id); }
    progress2(100, 'Τέλος: ' + res.files.length + ' αρχεία ' + (move ? 'μεταφέρθηκαν.' : 'αντιγράφηκαν.'));
    if (move && kind !== 'audio') {
      catFilter = null;
      const left = store.live('items').filter(i => isMedia(i) && i.filePath);
      if (!left.some(i => i.kind === feedKind) && left.length) feedKind = left[0].kind;
      goHub();
    } else render();
  } catch (e) { alert('Σφάλμα εξαγωγής: ' + (e.message || e)); }
  finally { busy = false; }
}

async function exportBackup() {
  try {
    let json = await sealBackup(store.exportData());
    const encOn = document.getElementById('encchk');
    if (encOn && encOn.checked) {
      const pass = (document.getElementById('encpass') || {}).value || '';
      if (!pass) { alert('Βάλε κωδικό για την κρυπτογράφηση.'); return; }
      json = await encryptBackup(json, pass);
    }
    const name = 'intranet-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    const pl = P();
    if (window.Capacitor?.isNativePlatform?.() && pl?.Filesystem && pl?.Share) {
      const w = await pl.Filesystem.writeFile({ path: name, data: json, directory: 'CACHE', encoding: 'utf8' });
      await pl.Share.share({ title: 'Αντίγραφο Intranet', url: w.uri, dialogTitle: 'Αποθήκευση αντιγράφου' });
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    }
  } catch (e) { alert('Αποτυχία εξαγωγής: ' + e.message); }
}

function importBackup() {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = async () => {
    const f = inp.files && inp.files[0];
    if (!f) return;
    try {
      let text = await f.text();
      let probe = null; try { probe = JSON.parse(text); } catch {}
      if (probe && probe.enc) {
        const r = await ask('<h2>Κρυπτογραφημένο αντίγραφο</h2><input type="text" id="bp" placeholder="κωδικός"><div class="row"><button class="btn" data-v="ok">Άνοιγμα</button><button class="btn" data-v="">Άκυρο</button></div>');
        if (r.v !== 'ok') return;
        text = await decryptBackup(text, String(r.fields.bp || ''));
      }
      const data = await openBackup(text);
      if (!Array.isArray(data.links) || !data.links.length) data.links = store.data.links;
      if (!Array.isArray(data.collections) || !data.collections.length) data.collections = store.data.collections;
      await store.replaceAll(data, 'import');
      resetFeed(); render();
    } catch (e) { alert('Απορρίφθηκε: ' + e.message); }
  };
  inp.click();
}

async function migratePosters() {
  const Imp = P()?.Importer;
  if (!Imp) return;
  const todo = store.live('items').filter(x => x.kind === 'video' && x.filePath && !x.thumbPath);
  for (let i = 0; i < todo.length; i += 4) {
    if (document.hidden) return;
    for (const it of todo.slice(i, i + 4)) {
      try {
        const r = await Imp.makePoster({ path: it.filePath });
        it.thumbPath = r.poster || '';
        it.updatedAt = new Date().toISOString();
        await store.upsert('items', it);
      } catch {}
    }
    if (currentId || colId) render();
    await new Promise(r => setTimeout(r, 250));
  }
}
setTimeout(migratePosters, 400);
async function migrateOcr() {
  const O = P()?.Ocr;
  if (!O) return;
  const todo = store.live('items').filter(x => x.kind === 'image' && x.filePath && !x.ocrText);
  for (let i = 0; i < todo.length; i += 3) {
    if (document.hidden) return;
    for (const it of todo.slice(i, i + 3)) {
      const txt = await ocrItem(it);
      if (txt === null) continue;
      it.ocrText = txt;
      await attachOcrLink(it);
      it.updatedAt = new Date().toISOString();
      await store.upsert('items', it);
    }
    await new Promise(r => setTimeout(r, 250));
  }
  render();
}
setTimeout(migrateOcr, 900);
async function migrateDurations() {
  const Imp = P()?.Importer;
  if (!Imp) return;
  const todo = store.live('items').filter(x => x.kind === 'audio' && x.filePath && !x.durationMs);
  for (let i = 0; i < todo.length; i += 6) {
    if (document.hidden) return;
    for (const it of todo.slice(i, i + 6)) {
      try {
        const r = await Imp.mediaDuration({ path: it.filePath });
        it.durationMs = r.durationMs || 0;
        it.updatedAt = new Date().toISOString();
        await store.upsert('items', it);
      } catch {}
    }
    await new Promise(r => setTimeout(r, 200));
  }
  render();
}
setTimeout(migrateDurations, 1300);

async function consumeShare() {
  const S = P()?.ShareIn;
  if (!S) return;
  let r;
  try { r = await S.getShare(); } catch { return; }
  if (r.files && r.files.length) { startImport(false, r.files); return; }
  if (r.texts && r.texts.length) {
    const url = extractUrl(r.texts.join('\n'));
    if (!url) { alert('Το κοινόχρηστο κείμενο δεν περιέχει σύνδεσμο.'); return; }
    let clean;
    try { clean = canonicalize(url); } catch (e) { alert(e.message); return; }
    const existing = store.live('creators').map(c => c.username);
    const a = await ask('<h2>Κοινόχρηστος σύνδεσμος</h2>' +
      '<div class="linkres"><code>' + esc(clean.url) + '</code></div>' +
      '<input type="text" id="sc" placeholder="δημιουργός (προαιρετικά)" list="scl">' +
      '<datalist id="scl">' + existing.map(u => '<option value="' + esc(u) + '">').join('') + '</datalist>' +
      '<div class="row"><button class="btn" data-v="ok">Αποθήκευση</button><button class="btn" data-v="">Άκυρο</button></div>');
    if (a.v !== 'ok') return;
    const nm = String(a.fields.sc || '').trim();
    let c = nm ? store.live('creators').find(x => x.username === nm) : null;
    if (nm && !c) c = await store.upsert('creators', createCreator({ username: nm }));
    await store.upsert('items', createItem({
      kind: 'link', url: clean.url, rawUrl: clean.raw,
      title: clean.url.replace(/^https?:\/\//, '').slice(0, 120),
      creatorId: c ? c.id : null, status: 'linked'
    }));
    render();
  }
}
setTimeout(consumeShare, 600);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { consumeShare(); consumeDeepLink(); } });



const ICON_PLAY = '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
const ICON_PAUSE = '<svg viewBox="0 0 24 24"><path d="M8.5 5.5v13M15.5 5.5v13" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/></svg>';
const ICON_PREV = '<svg viewBox="0 0 24 24"><path d="M18 6v12L9.5 12z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M6.5 6v12" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
const ICON_NEXT = '<svg viewBox="0 0 24 24"><path d="M6 6v12l8.5-6z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M17.5 6v12" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
const ICON_BACK10 = '<svg viewBox="0 0 24 24"><path d="M5 9a8 8 0 1 1-1.2 6.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M5 4v5h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><text x="12.5" y="15.5" font-size="7.5" text-anchor="middle" fill="currentColor" stroke="none" font-family="inherit">10</text></svg>';
const ICON_FWD10 = '<svg viewBox="0 0 24 24"><path d="M19 9a8 8 0 1 0 1.2 6.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M19 4v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><text x="11.5" y="15.5" font-size="7.5" text-anchor="middle" fill="currentColor" stroke="none" font-family="inherit">10</text></svg>';
const ICON_SHUF = '<svg viewBox="0 0 24 24"><path d="M3 7h4.5L17 17h4M3 17h4.5l2.6-2.6M14.4 9.6L17 7h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M18 4l3 3-3 3M18 14l3 3-3 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ICON_REP = '<svg viewBox="0 0 24 24"><path d="M17 3l3 3-3 3M20 6H8a4 4 0 0 0-4 4v1M7 21l-3-3 3-3M4 18h12a4 4 0 0 0 4-4v-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ICON_HEART = '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.6-9-9c-1.2-2.7.6-6 3.8-6 2 0 3.4 1.1 5.2 3.9C13.8 6.1 15.2 5 17.2 5c3.2 0 5 3.3 3.8 6-2 4.4-9 9-9 9z"/></svg>';
const NOTE_SVG = '<svg viewBox="0 0 24 24" class="note"><path fill="currentColor" d="M12 3c.55 0 1 .45 1 1 0 1.9 1.06 3.02 2.4 4.1 1.5 1.2 2.6 2.7 2.6 4.6 0 1.3-.55 2.5-1.45 3.35-.3.28-.8.06-.75-.36.06-.5.08-1 .02-1.5-.13-1.1-.72-2-1.62-2.72-.4-.32-.82-.62-1.2-.95V17a4 4 0 1 1-2-3.46V4c0-.55.45-1 1-1z"/></svg>';
const ICON_MUSIC = '<svg viewBox="0 0 24 24"><path d="M9 18V6l10-2v11"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="15" r="2.5"/></svg>';
let Q = [], PS = { playing: false, positionMs: 0, durationMs: 0, index: 0, shuffle: true, repeat: 0, loaded: false };
let seekDrag = false, seekHoldUntil = 0, mbDragMoved = false, sleepMin = 0;
let qSig = '', coverSig = '';
const durCache = {};
let sleepTimer = null, lastMarked = null;
const Pl = () => P()?.Player;
const ICON_DIAL = '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v4h-4"/></svg>';
let switching = false;
const WORLDS = [{ id: 'visual', label: 'Βίντεο/Εικόνες' }, { id: 'music', label: 'Μουσική' }];
function renderWorldHTML(w) {
  const savedWorld = world, savedApp = app, savedOverlay = overlayRoot.innerHTML;
  const tmp = document.createElement('div');
  world = w; app = tmp;
  render();
  const html = tmp.innerHTML;
  world = savedWorld; app = savedApp;
  overlayRoot.innerHTML = savedOverlay;
  return html;
}
function switchWorld(w) {
  if (world === w || switching) return;
  const finish = () => { world = w; applyTheme(); render(); renderQueue(); renderRecent(); updatePlayerDOM(); };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { finish(); return; }
  switching = true;
  const frontHTML = app.innerHTML;
  const backHTML = renderWorldHTML(w);
  const scene = document.createElement('div');
  scene.className = 'orbit';
  scene.innerHTML = '<div class="oface fa">' + frontHTML + '</div><div class="oface fb">' + backHTML + '</div>';
  document.body.appendChild(scene);
  app.style.visibility = 'hidden';
  const fa = scene.querySelector('.fa'), fb = scene.querySelector('.fb');
  const R = Math.round(window.innerWidth * 0.52);
  const D = 720;
  const t0 = performance.now();
  const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const place = (el, th) => {
    const x = R * Math.sin(th);
    const z = R * Math.cos(th);
    const depth = (z / R + 1) / 2;
    const k = 0.82 + 0.18 * depth;
    el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,0,0) scale(' + k.toFixed(3) + ')';
    el.style.zIndex = String(Math.round(z) + 1000);
    el.style.opacity = (0.45 + 0.55 * depth).toFixed(3);
    el.style.filter = 'blur(' + ((1 - depth) * 2.6).toFixed(2) + 'px)';
  };
  const step = now => {
    const t = Math.min(1, (now - t0) / D);
    const th = -Math.PI * ease(t);
    place(fa, th);
    place(fb, th + Math.PI);
    if (t < 1) requestAnimationFrame(step);
    else { scene.remove(); app.style.visibility = ''; switching = false; finish(); }
  };
  requestAnimationFrame(step);
}
function exportAudioHTML() {
  const artists = buildMusicRepo(store.data).artists;
  return '<p class="muted">Αντίγραφο ή μεταφορά των ήχων πίσω σε φάκελο της επιλογής σου, με επαλήθευση SHA-256. Η μεταφορά σβήνει από τη βιβλιοθήκη μόνο αφού γραφτεί και ελεγχθεί το αρχείο.</p>' +
    '<div class="row"><span class="muted">Καλλιτέχνης</span><select id="mx_art"><option value="all">Όλοι</option>' +
    artists.map(a => '<option value="' + esc(a.id) + '">' + esc(a.name) + ' (' + a.count + ')</option>').join('') + '</select></div>' +
    '<div class="row"><button class="btn small" id="mx_copy">Αντιγραφή πίσω</button><button class="btn small warn" id="mx_move">Μεταφορά πίσω</button></div>';
}
function mergeHTML() {
  const artists = buildMusicRepo(store.data).artists;
  const opts = artists.map(a => '<option value="' + esc(a.id) + '">' + esc(a.name) + ' (' + a.count + ')</option>').join('');
  return '<p class="muted">Αν ένας φάκελος σπάσε σε πολλούς καλλιτέχνες, ένωσέ τους εδώ. Τα αρχεία μένουν στη θέση τους· αλλάζει μόνο η ένταξη.</p>' +
    '<div class="row"><span class="muted">Από</span><select id="mg_src">' + opts + '</select></div>' +
    '<div class="row"><span class="muted">Προς</span><select id="mg_dst">' + opts + '</select></div>' +
    '<div class="row"><button class="btn warn" id="mg_go">Συγχώνευση</button></div>';
}
async function mergeArtists(src, dst) {
  if (!src || !dst || src === dst) return;
  const snap = await store.snapshot('merge-artists');
  for (const i of store.live('items').filter(x => x.creatorId === src)) {
    i.creatorId = dst;
    i.updatedAt = new Date().toISOString();
    await store.upsert('items', i);
  }
  await store.delete('creators', src);
  undoSnap = snap.id;
  render();
}
function toggleStar(id) {
  const it = store.data.items.find(x => x.id === id);
  if (!it) return;
  it.starred = !it.starred;
  it.updatedAt = new Date().toISOString();
  store.upsert('items', it);
  updatePlayerDOM();
  renderQueue();
}
function bindMusic() {
  document.querySelectorAll('[data-mtab]').forEach(b => b.onclick = () => { mTab = b.dataset.mtab; render(); });
  document.querySelectorAll('[data-mopen]').forEach(b => b.onclick = () => { mSel = b.dataset.mopen; drawerOpen = false; render(); });
  document.querySelectorAll('[data-mplay]').forEach(b => b.onclick = () => { mReturn = mSel === 'now' ? mReturn : mSel; playContext(musicList(store.data, mSel), +b.dataset.mplay, (prefs.music || {}).shuffleDefault !== false); mSel = 'now'; render(); renderQueue(); renderRecent(); updatePlayerDOM(); });
  document.querySelectorAll('[data-qidx]').forEach(b => b.onclick = () => { mReturn = mSel === 'now' ? mReturn : mSel; playContext(Q, +b.dataset.qidx, PS.shuffle); mSel = 'now'; render(); renderQueue(); renderRecent(); updatePlayerDOM(); });
  document.querySelectorAll('[data-mheart]').forEach(b => b.onclick = e => { e.stopPropagation(); toggleStar(b.dataset.mheart); const it = store.data.items.find(x => x.id === b.dataset.mheart); b.classList.toggle('on', !!(it && it.starred)); });
}
function selLabel() {
  if (!mSel) return 'Μουσική';
  if (mSel === 'now') return 'Τώρα παίζει';
  if (mSel === 'favorites') return 'Αγαπημένα';
  if (mSel === 'all') return 'Όλα';
  if (mSel.indexOf('artist:') === 0) return colName(null) || (store.live('creators').find(c => c.id === mSel.slice(7)) || {}).username || 'Καλλιτέχνης';
  if (mSel.indexOf('playlist:') === 0) return colName(mSel.slice(9)) || 'Playlist';
  return 'Μουσική';
}
const EQ_FREQS = [60, 230, 910, 3600, 14000];
function hearPanel() {
  const L = prefs.listen || {};
  return '<section class="hear">' +
    '<div class="hearhead"><span>Ακοή · ISO 226 / WHO</span><span class="muted" id="ld_db">— dBA</span></div>' +
    '<div class="dosewrap"><div class="dosebar"><div class="dosefill" id="ld_dose"></div></div><span class="muted" id="ld_dosetxt">δόση 0%</span></div>' +
    '<div class="safewarn" id="ld_warn" hidden></div>' +
    '<p class="muted hearhint">Η κάθετη μπάρα δίπλα στο εξώφυλλο ρυθμίζει αντιληπτή ένταση (sones → phon → dB). Αντιστάθμιση ISO 226, όριο WHO, βαθμονόμηση και ειδοποίηση: Ρυθμίσεις μουσικής.</p>' +
    '</section>';
}
function applyHear() {
  const L = prefs.listen || {};
  const phon = sonesToPhon(L.sones || 4);
  const gains = compGains(EQ_FREQS, phon, 80);
  try {
    if (!musCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      musCtx = new AC();
      const src = musCtx.createMediaElementSource(MUS_EL);
      musNodes = { filters: EQ_FREQS.map(f => { const b = musCtx.createBiquadFilter(); b.type = 'peaking'; b.frequency.value = f; b.Q.value = 1.0; return b; }), gain: musCtx.createGain() };
      let node = src;
      musNodes.filters.forEach(f => { node.connect(f); node = f; });
      node.connect(musNodes.gain);
      musNodes.gain.connect(musCtx.destination);
    }
    if (musCtx.state === 'suspended') musCtx.resume().catch(() => {});
    musNodes.filters.forEach((f, i) => { f.gain.value = L.eqOn !== false ? gains[i] : 0; });
    musNodes.gain.gain.value = Math.pow(10, (phon - 60) / 20);
  } catch {}
}
let lastNotify = 0;
async function listenTick() {
  const SL = P()?.SafeListen;
  if (!SL || !PS.playing) return;
  const L = prefs.listen || {};
  let st;
  try { st = await SL.getListenState(); } catch { return; }
  const phon = sonesToPhon(L.sones || 4);
  const est = (L.calib || 100) + (st.volumeDb || 0) + (phon - 60);
  const wk = weekKey();
  let dose = L.week === wk ? (L.dose || 0) : 0;
  if (st.headphones) dose += 5 / allowedSeconds(est, L.limit || 80, 40);
  if (L.week !== wk || Math.abs((L.dose||0)-dose) > 1e-6) prefs = savePrefs({ listen: { ...L, dose, week: wk } });
  const set = (id, fn) => { const el = document.getElementById(id); if (el) fn(el); };
  set('ld_db', el => { el.textContent = (st.headphones ? Math.round(est) + ' dBA (εκτίμηση)' : 'χωρίς ακουστικά'); });
  set('ld_dose', el => { el.style.width = Math.min(100, dose * 100).toFixed(1) + '%'; el.className = 'dosefill' + (dose >= 1 ? ' danger' : dose >= 0.75 ? ' warn' : ''); });
  set('ld_dosetxt', el => { el.textContent = 'δόση ' + Math.round(dose * 100) + '% · απομένουν ' + fmtDur(Math.max(0, (1 - dose) * allowedSeconds(L.limit || 80, 80, 40)) * 1000 / 3600 * 3600); });
  const over = st.headphones && (est > (L.limit || 80) || dose >= 1);
  set('ld_warn', el => {
    el.hidden = !over;
    el.textContent = est > (L.limit || 80)
      ? 'Υπέρβαση ορίου: ~' + Math.round(est) + ' dBA > ' + (L.limit || 80) + ' dBA. Χαμήλωσε την ένταση.'
      : 'Η εβδομαδιαία δόση ακρόασης έφτασε το 100%. Κάνε διάλειμμα.';
  });
  if (over && L.notifyOn !== false && Date.now() - lastNotify > 60000) {
    lastNotify = Date.now();
    SL.notifyUnsafe({ title: 'Ασφαλής ακρόαση', text: est > (L.limit || 80) ? 'Εκτίμηση ~' + Math.round(est) + ' dBA — πάνω από το όριο των ' + (L.limit || 80) + ' dBA.' : 'Εβδομαδιαία δόση 100% — διάλειμμα.' }).catch(() => {});
  }
}
const listenTimer = setInterval(listenTick, 5000);
if (listenTimer && typeof listenTimer.unref === 'function') listenTimer.unref();
function musicSettingsHTML() {
  const m = prefs.music || {};
  return '<label class="check"><input type="checkbox" id="ms_mini"' + (!miniHidden ? ' checked' : '') + '> Πλαίσιο αναπαραγωγής (minibar)</label>' +
    '<label class="check"><input type="checkbox" id="ms_shuf"' + (m.shuffleDefault !== false ? ' checked' : '') + '> Τυχαία σειρά από προεπιλογή</label>' +
    '<div class="row"><span class="muted">Επανάληψη</span><select id="ms_rep"><option value="0">off</option><option value="1">όλα</option><option value="2">ένα</option></select></div>' +
    '<div class="row"><span class="muted">Ύπνος</span><select id="ms_sleep"><option value="0">off</option><option value="15">15′</option><option value="30">30′</option><option value="45">45′</option></select></div>' +
    '<label class="check"><input type="checkbox" id="ms_focus"' + (m.focusPause !== false ? ' checked' : '') + '> Παύση όταν άλλη εφαρμογή πάρει τον ήχο</label>' +
    '<p class="muted">Gapless: ναι (Media3). Crossfade: όχι υποστηριζόμενο.</p>' +
    '<label class="check"><input type="checkbox" id="hr_eq"' + ((prefs.listen || {}).eqOn !== false ? ' checked' : '') + '> Αντιστάθμιση καμπύλης ISO 226</label>' +
    '<div class="hearrow"><span class="muted">Όριο στάθμης</span><input type="range" id="hr_limit" min="70" max="90" step="1" value="' + ((prefs.listen || {}).limit || 80) + '"><span class="hearval" id="hr_limitval">' + ((prefs.listen || {}).limit || 80) + ' dBA</span></div>' +
    '<div class="hearrow"><span class="muted">Μέγιστη στάθμη ακουστικών</span><input type="range" id="hr_calib" min="85" max="115" step="1" value="' + ((prefs.listen || {}).calib || 100) + '"><span class="hearval" id="hr_calibval">' + ((prefs.listen || {}).calib || 100) + ' dBA @ full</span></div>' +
    '<label class="check"><input type="checkbox" id="hr_notify"' + ((prefs.listen || {}).notifyOn !== false ? ' checked' : '') + '> Ειδοποίηση υπέρβασης ορίου</label>' +
    '<div class="row"><button class="btn small" id="hr_reset">Επαναφορά ακοής</button><button class="btn small" id="hr_dose0">Μηδενισμός δόσης</button></div>' +
    '<div class="hearhead" style="margin-top:10px"><span>Έκθεση</span><span class="muted" id="ld_db">— dBA</span></div>' +
    '<div class="dosewrap"><div class="dosebar"><div class="dosefill" id="ld_dose"></div></div><span class="muted" id="ld_dosetxt">δόση 0%</span></div>' +
    '<div class="safewarn" id="ld_warn" hidden></div>' +
    '<div class="recentrow" id="pp_recent"></div>' +
    '<div class="hearrow"><span class="muted">Αντιληπτή ένταση</span><input type="range" id="hr_sones" min="0.5" max="16" step="0.5" value="' + ((prefs.listen || {}).sones || 4) + '"><span class="hearval" id="hr_sonesval">' + ((prefs.listen || {}).sones || 4) + ' sones</span></div>';
}
function musicWorld() {
  if (mSel === 'now') return musicScreen();
  const repo = buildMusicRepo(store.data);
  if (mSel) {
    const list = musicList(store.data, mSel);
    return '<main><div class="music">' +
      '<div class="row listback"><button class="btn icononly" id="m_back" aria-label="Πίσω">‹</button><span class="muted">' + list.length + ' κομμάτια</span></div>' +
      '<div class="row"><button class="btn small" id="mx_copy2">Αντιγραφή πίσω</button><button class="btn small warn" id="mx_move2">Μεταφορά πίσω</button></div>' +
      selBannerHTML() + selBarHTML() + '<div class="queue mlist">' + list.map((i, k) => '<div class="qrow' + (sel.mode === 'tracks' && sel.ids.has(i.id) ? ' selon' : '') + '" data-mid="' + i.id + '"><button class="qmain" data-mplay="' + k + '"><span class="qn">' + (k + 1) + '</span><span class="qt">' + esc(i.title) + '</span><span class="muted">' + fmtDur(i.durationMs) + '</span></button>' + (mSel && mSel.startsWith('artist:') ? '<button class="qedit" data-lyr-edit="' + esc(i.id) + '" aria-label="Χειροκίνητοι στίχοι">' + ICON_PENCIL + '</button>' : '') + '<button class="mheart' + (i.starred ? ' on' : '') + '" data-mheart="' + esc(i.id) + '" aria-label="Αγαπημένο">' + ICON_HEART + '</button>' + (sel.mode === 'tracks' ? '<input type="checkbox" class="selcheck"' + (sel.ids.has(i.id) ? ' checked' : '') + ' tabindex="-1">' : '') + '</div>').join('') + '</div></div></main>';
  }
  const rows = mTab === 'artists'
    ? repo.artists.map(a => '<button class="qrow' + (sel.mode === 'artists' && sel.ids.has(a.id) ? ' selon' : '') + '" data-mopen="artist:' + a.id + '"><span class="qt">' + esc(a.name) + '</span><span class="muted">' + a.count + '</span>' + (sel.mode === 'artists' ? '<input type="checkbox" class="selcheck"' + (sel.ids.has(a.id) ? ' checked' : '') + ' tabindex="-1">' : '') + '</button>')
    : [{ fav: true }].concat(repo.playlists).map(p => p.fav
        ? '<button class="qrow favrow" data-mopen="favorites"><span class="qt">' + ICON_HEART + ' Αγαπημένα</span><span class="muted">' + store.live('items').filter(i => i.kind === 'audio' && i.starred).length + '</span></button>'
        : '<button class="qrow" data-mopen="playlist:' + p.id + '"><span class="qt">' + esc(p.name) + '</span><span class="muted">' + p.count + '</span></button>');
  return '<main><div class="music">' +
    '<div class="mrepohead">Αποθετήριο</div>' +
    '<div class="spacetabs">' +
    '<button class="stab' + (mTab === 'artists' ? ' on' : '') + '" data-mtab="artists">Καλλιτέχνες</button>' +
    '<button class="stab' + (mTab === 'playlists' ? ' on' : '') + '" data-mtab="playlists">Playlists</button>' +
    '</div>' +
    '<div class="row"><button class="btn small" data-mopen="all">Όλα (' + repo.all + ')</button></div>' +
    selBannerHTML() + selBarHTML() + '<div class="queue mlist">' + (rows.join('') || '<p class="muted empty2">Κενό μουσικό αποθετήριο. Εισαγωγή ήχων από το συρτάρι.</p>') + '</div></div></main>';
}
document.addEventListener('click', e => {
  const w = e.target.closest('[data-world]');
  if (w) switchWorld(w.dataset.world);
});
document.addEventListener('change', e => {
  const k = e.target && e.target.closest ? e.target.closest('#sel_kind') : null;
  if (k === null) return;
  sel.kind = k.value === 'lang' ? 'lang' : 'genre';
  const t = document.getElementById('sel_taxon');
  if (t !== null) t.innerHTML = taxonomies(store.data, sel.kind).map(x => '<option value="' + x.id + '">' + esc(x.name) + '</option>').join('');
});
function shuffleArr(a) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }
function allAudio() { return store.live('items').filter(i => i.kind === 'audio' && i.filePath); }
function audioContext() {
  if (currentId) return allAudio().filter(i => i.creatorId === currentId);
  if (colId) return allAudio().filter(i => inCol(i, colId));
  return allAudio();
}
function markPlayed(i) { if (!i) return; i.lastPlayedAt = new Date().toISOString(); store.upsert('items', i); }
const MUS_EL = new Audio();
MUS_EL.preload = 'auto';
let musSeeking = false, musPending = null, musCtx = null, musNodes = null, musMetaAt = 0, remoteAt = 0;
function remoteUpdate(playing) {
  const it = musItem();
  const dur = Math.round(musDur());
  const pos = Math.max(0, Math.min(Math.round(PS.positionMs), dur > 0 ? dur : Math.round(PS.positionMs)));
  if (navigator.mediaSession && navigator.mediaSession.setPositionState && dur > 0) {
    try { navigator.mediaSession.setPositionState({ duration: dur / 1000, position: pos / 1000, playbackRate: MUS_EL.playbackRate || 1 }); } catch {}
  }
  const KA = P()?.KeepAlive;
  if (!KA) return;
  KA.update({
    playing, positionMs: pos, durationMs: dur, seekable: dur > 0,
    title: it ? it.title : '',
    artist: it ? ((creator(it.creatorId) || {}).username || '') : '',
    cover: it && it.coverPath ? it.coverPath : ''
  }).catch(() => {});
}
function musItem() { return Q[PS.index] || null; }
function musDur() { const d = MUS_EL.duration; return (d && isFinite(d) && d > 0) ? d * 1000 : (curDur() || 0); }
function musLoad(index, startMs, autoplay) {
  const it = Q[index];
  if (!it) return;
  PS.index = index;
  const lyrWasOn = lyricsOn;
  lyricsOn = false;
  lyrPanelKey = '';
  miniHidden = false;
  musSeeking = false; musPending = null;
  PS.durationMs = it.durationMs || 0;
  PS.positionMs = startMs || 0;
  if (it.durationMs) durCache[it.id] = it.durationMs;
  MUS_EL.src = mediaSrc(it);
  MUS_EL.load();
  const start = () => {
    if (startMs > 0) { try { MUS_EL.currentTime = startMs / 1000; } catch {} }
    if (autoplay) musPlay();
  };
  if (MUS_EL.readyState >= 3) start();
  else MUS_EL.addEventListener('canplay', start, { once: true });
  musMeta();
  remoteUpdate(PS.playing);
  markPlayed(it);
  saveQueue();
  renderQueue(); renderRecent(); updatePlayerDOM();
  (async () => {
    const live = store.live('items').find(x => x.id === it.id) || it;
    let raw = String(live.lyrics || '').trim();
    if (raw === '') {
      const got = await readLyricsAuto(live);
      if (got && got.raw) raw = String(got.raw);
    }
    if (PS.index !== index) return;
    if (raw !== '') lyrCache.set(it.id, raw); else lyrCache.delete(it.id);
    lyricsOn = lyrWasOn && raw !== '';
    lyrPanelKey = '';
    mountLyricsAffordance();
    mountLyricsPanel();
    alignLyricsHead();
  })();
}
function musPlay() {
  const pr = MUS_EL.play();
  if (pr && pr.catch) pr.catch(e => { if (e && e.name === 'AbortError') setTimeout(() => { MUS_EL.play().catch(() => {}); }, 120); });
  const KA = P()?.KeepAlive; if (KA) KA.start().catch(() => {});
  setTimeout(() => remoteUpdate(true), 250);
  musMeta();
}
function musPause() {
  try { MUS_EL.pause(); } catch {}
  remoteUpdate(false);
}
function musToggle() {
  if (PS.playing) musPause();
  else if (MUS_EL.src && MUS_EL.readyState >= 2) musPlay();
  else playContext(Q.length ? Q : shuffleArr(audioContext()), PS.index, PS.shuffle);
}
function musSeek(sec) {
  const dur = musDur();
  if (dur <= 0) return;
  sec = Math.max(0, Math.min(dur, sec * 1000)) / 1000;
  if (musSeeking) { musPending = sec; return; }
  musSeeking = true;
  PS.positionMs = sec * 1000;
  paintSeek();
  const done = () => {
    musSeeking = false;
    if (musPending != null) { const q = musPending; musPending = null; musSeek(q); return; }
    if (PS.playing) musPlay();
    remoteUpdate(PS.playing);
  };
  try { MUS_EL.currentTime = sec; } catch { musSeeking = false; }
  if (MUS_EL.seeking) MUS_EL.addEventListener('seeked', done, { once: true });
  else setTimeout(done, 0);
}
function musStep(d, manual = true) {
  if (!Q.length) return;
  let i = PS.index + d;
  if (i < 0) i = Q.length - 1;
  if (i >= Q.length) {
    if (manual || PS.repeat === 1) i = 0;
    else { musPause(); return; }
  }
  musLoad(i, 0, true);
}
function musState() {
  PS.playing = !MUS_EL.paused && !MUS_EL.ended;
  PS.positionMs = (MUS_EL.currentTime || 0) * 1000;
  const d = MUS_EL.duration;
  if (d && isFinite(d) && d > 0) { PS.durationMs = d * 1000; const it = musItem(); if (it) durCache[it.id] = d * 1000; }
  updatePlayerDOM();
  if (Date.now() - remoteAt > 500) { remoteAt = Date.now(); remoteUpdate(PS.playing); }
  if (navigator.mediaSession && navigator.mediaSession.setPositionState && Date.now() - musMetaAt > 900) {
    musMetaAt = Date.now();
    try { navigator.mediaSession.setPositionState({ duration: (musDur() || 0) / 1000, position: Math.min(MUS_EL.currentTime || 0, (musDur() || 0) / 1000), playbackRate: MUS_EL.playbackRate || 1 }); } catch {}
  }
}
function musMeta() {
  const it = musItem();
  if (!it || !navigator.mediaSession) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title: it.title, artist: (creator(it.creatorId) || {}).username || '', album: it.album || '', artwork: it.coverPath ? [{ src: conv(it.coverPath) }] : [] });
    navigator.mediaSession.playbackState = PS.playing ? 'playing' : 'paused';
  } catch {}
}
function playContext(items, index, shuffle) {
  if (!items.length) { alert('Δεν υπάρχουν ήχοι εδώ.'); return; }
  qSig = ''; coverSig = '';
  miniHidden = false;
  Q = items.slice();
  PS.index = Math.max(0, Math.min(index, Q.length - 1));
  if (shuffle !== undefined) PS.shuffle = shuffle;
  PS.loaded = true;
  saveQueue();
  musLoad(PS.index, 0, true);
  applyHear();
}
MUS_EL.addEventListener('timeupdate', musState);
MUS_EL.addEventListener('durationchange', () => { musState(); remoteUpdate(PS.playing); });
MUS_EL.addEventListener('loadedmetadata', () => { const it = musItem(); const d = MUS_EL.duration; if (it && d && isFinite(d) && d > 0) { durCache[it.id] = Math.round(d * 1000); PS.durationMs = Math.round(d * 1000); if (!it.durationMs) { it.durationMs = Math.round(d * 1000); store.upsert('items', it); } } musState(); remoteUpdate(PS.playing); });
MUS_EL.addEventListener('play', () => { PS.playing = true; musMeta(); updatePlayerDOM(); remoteUpdate(true); });
MUS_EL.addEventListener('pause', () => { PS.playing = false; updatePlayerDOM(); if (!musSeeking) remoteUpdate(false); });
MUS_EL.addEventListener('ended', () => { if (PS.repeat === 2) { musSeek(0); musPlay(); } else musStep(1, false); });
MUS_EL.addEventListener('error', () => { const it = musItem(); if (it) alert('Αδυναμία φόρτωσης ήχου: ' + it.title); });
const KA0 = P()?.KeepAlive;
if (KA0 && KA0.addListener) KA0.addListener('remote', e => {
  const a = e && e.action;
  if (a === 'play') musPlay();
  else if (a === 'pause' || a === 'stop') musPause();
  else if (a === 'next') musStep(1);
  else if (a === 'prev') musStep(-1);
  else if (a === 'seek') musSeek((e.positionMs || 0) / 1000);
});
if (navigator.mediaSession) {
  try {
    navigator.mediaSession.setActionHandler('play', () => musPlay());
    navigator.mediaSession.setActionHandler('pause', () => musPause());
    navigator.mediaSession.setActionHandler('previoustrack', () => musStep(-1));
    navigator.mediaSession.setActionHandler('nexttrack', () => musStep(1));
    navigator.mediaSession.setActionHandler('seekto', d => { if (d && d.seekTime != null) musSeek(d.seekTime); });
    navigator.mediaSession.setActionHandler('seekbackward', d => musSeek((MUS_EL.currentTime || 0) - ((d && d.seekOffset) || 10)));
    navigator.mediaSession.setActionHandler('seekforward', d => musSeek((MUS_EL.currentTime || 0) + ((d && d.seekOffset) || 10)));
  } catch {}
}
function curDur() {
  const d = MUS_EL.duration;
  if (d && isFinite(d) && d > 0) return Math.round(d * 1000);
  if (PS.durationMs > 0) return PS.durationMs;
  const c = Q[PS.index];
  return (c && durCache[c.id]) || (c && c.durationMs) || 0;
}
function updatePlayerDOM() {
const curIt = Q[PS.index];
const hasLyr = curIt !== undefined && (String(curIt.lyrics || '').trim() !== '' || !!lyrCache.get(curIt.id));
if (lyricsOn && hasLyr === false) {
lyricsOn = false;
lyrPanelKey = '';
mountLyricsAffordance();
mountLyricsPanel();
}
ensurePlayerBindings();
positionSeekButtons();
  const set = (id, fn) => { const el = document.getElementById(id); if (el) fn(el); };
  set('pp_play', el => { el.innerHTML = PS.playing ? ICON_PAUSE : ICON_PLAY; });
  set('mb_play', el => { el.innerHTML = PS.playing ? ICON_PAUSE : ICON_PLAY; });
  set('pp_shuf', el => el.classList.toggle('on', PS.shuffle));
  set('pp_rep', el => el.classList.toggle('on', PS.repeat !== 0));
  set('pp_cur', el => { el.textContent = fmtDur(PS.positionMs); });
  set('pp_dur', el => { el.textContent = fmtDur(musDur()); });
  if (!seekDrag && Date.now() > seekHoldUntil) paintSeek();
  const cur = Q[PS.index];
  set('mb_title', el => { el.textContent = cur ? cur.title : ''; });
  set('np_title', el => { el.textContent = cur ? cur.title : 'Τίποτα σε αναπαραγωγή'; });
  set('np_artist', el => { el.textContent = cur ? ((creator(cur.creatorId) || {}).username || '') + (cur.album ? ' · ' + cur.album : '') : ''; });
  set('np_heart', el => { el.classList.toggle('on', !!(cur && cur.starred)); if (cur) el.dataset.mheart = cur.id; el.onclick = e => { e.stopPropagation(); toggleStar(el.dataset.mheart); }; });
  const csig = (cur ? cur.id : '') + '|' + (cur && cur.coverPath ? cur.coverPath : '');
  if (csig !== coverSig) {
    coverSig = csig;
    set('mb_cover', el => { el.innerHTML = cur && cur.coverPath ? '<img src="' + esc(conv(cur.coverPath)) + '" alt="">' : NOTE_SVG; });
    set('np_cover', el => { el.innerHTML = (cur && cur.coverPath ? '<img src="' + esc(conv(cur.coverPath)) + '" alt="">' : NOTE_SVG) + '<button class="mheart npheart" id="np_heart" aria-label="Αγαπημένο">' + ICON_HEART + '</button>'; bindMusic(); });
  }
  set('q_time', el => { el.textContent = fmtDur(PS.positionMs); });
  set('q_eq', el => el.classList.toggle('paused', !PS.playing));
  const mbEl = document.getElementById('minibar');
  if (mbEl) mbEl.hidden = !Q.length;
}
function renderQueue() {
  const box = document.getElementById('pp_queue');
  if (!box) return;
  if (!box.innerHTML.trim()) qSig = '';
  const sig = Q.map(i => i.id + (i.starred ? '*' : '')).join(',') + '|' + PS.index;
  if (sig === qSig) return;
  qSig = sig;
  box.innerHTML = Q.map((i, k) => '<div class="qrow' + (k === PS.index ? ' on' : '') + '" data-qrow="' + k + '"><button class="qmain" data-qidx="' + k + '"><span class="qn">' + (k + 1) + '</span><span class="qt">' + esc(i.title) + '</span>' + (k === PS.index ? '<span class="eq" id="q_eq"><i></i><i></i><i></i></span><span class="qtime" id="q_time">' + fmtDur(PS.positionMs) + '</span>' : '<span class="muted">' + fmtDur(i.durationMs) + '</span>') + '</button><button class="qtrash" data-qtrash="' + i.id + '" aria-label="Διαγραφή από τη συσκευή">' + ICON_TRASH + '</button><button class="mheart' + (i.starred ? ' on' : '') + '" data-mheart="' + i.id + '" aria-label="Αγαπημένο">' + ICON_HEART + '</button></div>').join('');
  bindMusic();
  bindQueueDrag();
}
function renderRecent() {
  const box = document.getElementById('pp_recent');
  if (!box) return;
  const rec = store.live('items').filter(i => i.kind === 'audio' && i.lastPlayedAt).sort((a, b) => b.lastPlayedAt.localeCompare(a.lastPlayedAt)).slice(0, 8);
  box.innerHTML = rec.length ? '<span class="muted">Πρόσφατα:</span>' + rec.map(i => '<button class="btn small" data-recent="' + esc(i.id) + '">' + esc(i.title) + '</button>').join('') : '';
}
function musicScreen() {
  return '<main><div class="music">' +
    '<div class="row npback"><button class="btn icononly" id="m_back" aria-label="Πίσω">‹</button><span class="muted">' + esc(selLabel()) + '</span></div>' +
    '<div class="coverwrap"><div class="npcover" id="np_cover">' + NOTE_SVG + '<button class="mheart npheart" id="np_heart" aria-label="Αγαπημένο">' + ICON_HEART + '</button></div></div>' +
    '<div class="nptitle" id="np_title">Τίποτα σε αναπαραγωγή</div>' +
    '<div class="muted npartist" id="np_artist"></div>' +
    '<div class="seek" id="pp_seek" role="slider" aria-label="Θέση αναπαραγωγής"><div class="seekfill" id="pp_seekfill"></div><div class="seekthumb" id="pp_seekthumb"></div></div>' +
    '<div class="row times"><span id="pp_cur">0:00</span><span id="pp_dur">0:00</span></div>' +
    '<div class="pcontrols">' +
'<div class="pcgroup left">' +
'<button class="icon-btn" id="pp_shuf" aria-label="Τυχαία">' + ICON_SHUF + '</button>' +
'<button class="icon-btn" id="pp_prev" aria-label="Προηγούμενο">' + ICON_PREV + '</button>' +
'<button class="icon-btn" id="pp_back" aria-label="10 πίσω">' + ICON_BACK10 + '</button>' +
'</div>' +
'<button class="icon-btn big" id="pp_play" aria-label="Play/Pause">' + ICON_PLAY + '</button>' +
'<div class="pcgroup right">' +
'<button class="icon-btn" id="pp_fwd" aria-label="10 μπρος">' + ICON_FWD10 + '</button>' +
'<button class="icon-btn" id="pp_next" aria-label="Επόμενο">' + ICON_NEXT + '</button>' +
'<button class="icon-btn" id="pp_rep" aria-label="Επανάληψη">' + ICON_REP + '</button>' +
'</div>' +
'</div>' +
    '<div class="row"><button class="btn small" id="pp_sleep">Ύπνος: off</button><button class="btn small" id="hr_open">Ακοή</button></div>' +
    '<div class="queue" id="pp_queue"></div>' +
    '</div></main>';
}
function miniBarHTML() {
  if (!Q.length || world !== 'music' || mSel === 'now' || miniHidden) return '';
  const cur = Q[PS.index];
  return '<div class="minibar" id="minibar"' + (Number.isFinite(+prefs.miniY) ? ' style="top:' + Math.max(56, Math.min(window.innerHeight - 64, Math.round(+prefs.miniY))) + 'px;bottom:auto"' : '') + '><button class="mbbody" id="mb_body">' +
    '<span class="mbart" id="mb_cover">' + (cur && cur.coverPath ? '<img src="' + esc(conv(cur.coverPath)) + '" alt="">' : NOTE_SVG) + '</span>' +
    '<span id="mb_title">' + esc(cur ? cur.title : '') + '</span></button>' +
    '<button class="icon-btn" id="mb_play" aria-label="Play/Pause">' + ICON_PLAY + '</button>' +
    '<button class="icon-btn" id="mb_next" aria-label="Επόμενο">' + ICON_NEXT + '</button></div>';
}
let miniUndoTimer = null;
let miniHidden = false;
function dismissMini() {
  miniHidden = true;
  render();
  showMiniUndo();
}
function showMiniUndo() {
  if (typeof document === 'undefined') return;
  showUndoPill('Το πλαίσιο αναπαραγωγής κρύφτηκε — η μουσική συνεχίζει.', undoMini, 5000);
}
function undoMini() {
  miniHidden = false;
  render();
}
let purgeTimer = null;
async function deleteTrack(id) {
  const it = store.live('items').find(x => x.id === id);
  if (!it) return;
  const qi = Q.findIndex(x => x.id === id);
  const wasPlaying = qi === PS.index;
  const pos = qi;
  if (qi >= 0) Q.splice(qi, 1);
  if (qi >= 0 && PS.index > qi) PS.index--;
  await store.delete('items', it.id);
  let trashed = false;
  const F = P()?.Importer;
  if (it.filePath && F && F.fileOp) {
    try { await F.fileOp({ op: 'trash', list: [{ from: it.filePath, to: it.filePath + '.trashed' }] }); trashed = true; } catch {}
  }
  saveQueue(); qSig = ''; renderQueue(); updatePlayerDOM();
  if (wasPlaying) {
    if (Q.length) { PS.index = Math.max(0, Math.min(PS.index, Q.length - 1)); musLoad(PS.index, 0, PS.playing); }
    else musPause();
  }
  showUndoPill('Διαγράφηκε από τη συσκευή: ' + (it.title || ''), async () => {
    clearTimeout(purgeTimer);
    await store.undoDelete('items', id);
    if (trashed && F) { try { await F.fileOp({ op: 'untrash', list: [{ from: it.filePath, to: it.filePath + '.trashed' }] }); } catch {} }
    if (pos >= 0) Q.splice(Math.min(pos, Q.length), 0, it);
    saveQueue(); qSig = ''; renderQueue(); updatePlayerDOM();
  }, 6000);
  purgeTimer = setTimeout(() => {
    if (trashed && F) F.fileOp({ op: 'purge', list: [{ from: it.filePath, to: it.filePath + '.trashed' }] }).catch(() => {});
  }, 6500);
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-qtrash]');
  if (t) { e.stopPropagation(); deleteTrack(t.dataset.qtrash); }
});
function puff(el) {
  const r = el.getBoundingClientRect();
  const wrap = document.createElement('div');
  wrap.className = 'smokewrap';
  wrap.style.left = (r.left + r.width / 2) + 'px';
  wrap.style.top = (r.top + r.height / 2) + 'px';
  for (let i = 0; i < 12; i++) {
    const sp = document.createElement('span');
    sp.className = 'smoke';
    const a = (Math.PI * 2 * i) / 12 + Math.random() * 0.6;
    const d = 26 + Math.random() * 46;
    sp.style.setProperty('--dx', (Math.cos(a) * d) + 'px');
    sp.style.setProperty('--dy', (Math.sin(a) * d - 30) + 'px');
    sp.style.setProperty('--sc', (0.7 + Math.random() * 1.5).toFixed(2));
    sp.style.animationDelay = (Math.random() * 90) + 'ms';
    wrap.appendChild(sp);
  }
  (document.getElementById('overlayroot') || document.body).appendChild(wrap);
  el.classList.add('puffout');
  setTimeout(() => el.remove(), 230);
  setTimeout(() => wrap.remove(), 1000);
}
function attachUndoDismiss(el, remove) {
  let sx = 0, dx = 0, moved = false, taps = 0, tapTimer = null;
  el.style.touchAction = 'none';
  el.onpointerdown = e => {
    if (e.target.closest('button')) return;
    try { el.setPointerCapture(e.pointerId); } catch {}
    sx = e.clientX; dx = 0; moved = false;
    el.style.transition = 'none';
  };
  el.onpointermove = e => {
    if (!el.hasPointerCapture || !el.hasPointerCapture(e.pointerId)) return;
    dx = e.clientX - sx;
    if (Math.abs(dx) > 6) moved = true;
    if (moved) el.style.transform = 'translateX(calc(-50% + ' + dx + 'px))';
  };
  const up = () => {
    const r = el.getBoundingClientRect();
    const out = r.left < -4 || r.right > window.innerWidth + 4;
    if (moved && out) {
      const dir = dx < 0 ? -1 : 1;
      el.style.transition = 'transform .2s ease-in, opacity .2s';
      el.style.transform = 'translateX(calc(-50% + ' + (dir * (window.innerWidth + r.width)) + 'px))';
      el.style.opacity = '0';
      setTimeout(remove, 210);
    } else {
      el.style.transition = 'transform .26s cubic-bezier(.2,1.4,.4,1)';
      el.style.transform = '';
    }
  };
  el.onpointerup = up;
  el.onpointercancel = up;
  el.addEventListener('click', e => {
    if (e.target.closest('button')) return;
    taps++;
    clearTimeout(tapTimer);
    tapTimer = setTimeout(() => { taps = 0; }, 600);
    if (taps >= 3) { taps = 0; puff(el); setTimeout(remove, 230); }
  });
}
let undoPillTimer = null;
function showUndoPill(text, onUndo, ms) {
  document.getElementById('undopill')?.remove();
  const root = document.getElementById('overlayroot') || document.body;
  const bar = document.createElement('div');
  bar.className = 'undopill'; bar.id = 'undopill';
  bar.innerHTML = '<span>' + esc(text) + '</span><button class="btn small warn" id="undopill_btn">Αναίρεση</button>';
  root.appendChild(bar);
  const remove = () => { clearTimeout(undoPillTimer); bar.remove(); };
  const btn = document.getElementById('undopill_btn');
  if (btn) btn.onclick = async () => { remove(); await onUndo(); };
  attachUndoDismiss(bar, remove);
  clearTimeout(undoPillTimer);
  undoPillTimer = setTimeout(remove, ms || 5000);
}
function saveQueue() {
  prefs = savePrefs({ queue: { ids: Q.map(i => i.id), index: PS.index, shuffle: PS.shuffle, repeat: PS.repeat } });
}
function restoreQueue() {
  const q = loadPrefs().queue;
  if (!q || !Array.isArray(q.ids) || !q.ids.length) return;
  const live = store.live('items').filter(i => i.kind === 'audio' && i.filePath);
  const byId = new Map(live.map(i => [i.id, i]));
  Q = q.ids.map(id => byId.get(id)).filter(Boolean);
  if (!Q.length) return;
  PS.index = Math.max(0, Math.min(q.index || 0, Q.length - 1));
  PS.shuffle = !!q.shuffle; PS.repeat = q.repeat || 0; PS.playing = false;
  PS.durationMs = Q[PS.index].durationMs || 0;
  PS.positionMs = q.positionMs || 0;
  MUS_EL.src = mediaSrc(Q[PS.index]);
  MUS_EL.load();
  PS.loaded = true;
}
/* Μετακίνηση στην ουρά: INSERT όχι swap — οι υπόλοιποι μετατοπίζονται κατά μία. */
function moveQueue(from, to) {
  if (from === to || from < 0 || to < 0 || from >= Q.length || to > Q.length) return;
  const playingId = Q[PS.index] ? Q[PS.index].id : null;
  const [it] = Q.splice(from, 1);
  Q.splice(to, 0, it);
  if (playingId) { const i = Q.findIndex(x => x.id === playingId); if (i >= 0) PS.index = i; }
  qSig = '';
  saveQueue();
  renderQueue(); updatePlayerDOM();
}
let qDrag = null;
const sel = { mode: null, ids: new Set(), kind: 'genre' };
function selKeys() {
  if (sel.mode === 'artists') return store.live('creators').map(c => c.id);
  const list = mSel ? musicList(store.data, mSel) : allAudio();
  return list.map(i => i.id);
}
function selBannerHTML() {
  if (!sel.mode) return '';
  const label = sel.mode === 'artists' ? 'Καλλιτέχνες' : 'Τραγούδια';
  return '<div class="selmode-banner" id="selmode_banner">Επιλογή ' + label + ' — <strong id="sel_count">' + sel.ids.size + '</strong> επιλεγμένα</div>';
}

function selFooterHTML() {
  if (!sel.mode) return '';
  return '<div class="selfooter" id="selfooter">' +
    '<button class="btn small" id="sel_back">Πίσω</button>' +
    '<button class="btn small" id="sel_apply">Σύνδεση</button>' +
    '<button class="btn small" id="sel_cancel">Άκυρωση</button>' +
    '</div>';
}

function updateSelCount() {
  const el = document.getElementById('sel_count');
  if (el) el.textContent = sel.ids.size;
}

function selBarHTML() {
  if (!sel.mode) return '';
  const keys = selKeys();
  const all = keys.length && keys.every(k => sel.ids.has(k));
  const opts = taxonomies(store.data, sel.kind).map(t => '<option value="' + t.id + '">' + esc(t.name) + '</option>').join('');
  return '<div class="selbar"><div class="selrow">' +
    '<select id="sel_kind"><option value="genre"' + (sel.kind === 'genre' ? ' selected' : '') + '>Είδος</option><option value="lang"' + (sel.kind === 'lang' ? ' selected' : '') + '>Γλώσσα</option></select>' +
    '<select id="sel_taxon">' + opts + '</select>' +
    '<label class="check selall"><input type="checkbox" id="sel_all"' + (all ? ' checked' : '') + '> Όλα</label></div>' +
    '<div class="selrow selrow2"><input type="text" id="sel_newname" placeholder="νέο όνομα…"><span class="muted">' + sel.ids.size + ' επιλεγμένα</span></div></div>';
}
function scopedSelKeys() {
  if (sel.mode === 'artists') return store.live('creators').map(c => c.id);
  const aud = allAudio();
  if (mSel.indexOf('artist:') === 0) return aud.filter(i => i.creatorId === mSel.slice(7)).map(i => i.id);
  if (mSel === 'favorites') return aud.filter(i => i.fav).map(i => i.id);
  return aud.map(i => i.id);
}
function selEnter(mode, keys) { sel.mode = mode; sel.ids = new Set(keys); sel.kind = mTab === 'langs' ? 'lang' : 'genre'; render(); }
function selExit() { sel.mode = null; sel.ids = new Set(); render(); }
async function selApply() {
  const kindEl = document.getElementById('sel_kind');
  const kind = (kindEl && ['genre', 'lang'].includes(kindEl.value)) ? kindEl.value : sel.kind;
  sel.kind = kind;
  let id = (document.getElementById('sel_taxon') || {}).value || '';
  const newName = ((document.getElementById('sel_newname') || {}).value || '').trim();
  if (newName) { const t = createTaxon(newName, kind); await store.upsert('categories', t); id = t.id; }
  if (!id) { alert('Διάλεξε ή δημιούργησε ' + (kind === 'genre' ? 'είδος' : 'γλώσσα') + '.'); return; }
  const r = assignTaxon(store.data, kind, id, sel.mode === 'artists' ? { creatorIds: [...sel.ids] } : { itemIds: [...sel.ids] });
  for (const c of r.creators) if ((c.genreIds || []).includes(id) || (c.langIds || []).includes(id)) await store.upsert('creators', c);
  for (const i of r.items) if ((i.genreIds || []).includes(id) || (i.langIds || []).includes(id)) await store.upsert('items', i);
  selExit();
}
function taxCabinetHTML() {
  const list = kind => taxonomies(store.data, kind).map(t => '<div class="row"><span class="qt">' + esc(t.name) + '</span><span class="muted">' + taxonCounts(store.data, kind)[t.id] + '</span><button class="btn small" data-taxkind="' + t.id + '">' + (kind === 'genre' ? '→ Γλώσσα' : '→ Είδος') + '</button><button class="btn small warn" data-taxdel="' + t.id + '">Διαγραφή</button></div>').join('') || '<p class="muted">Κανένα ακόμα.</p>';
  return '<p class="muted">Είδη (pop/rock/…) και γλώσσες. Σύνδεση: κράτημα σε τραγούδι ή σε καλλιτέχνη → selection mode → Σύνδεση. Η σύνδεση σε καλλιτέχνη πιάνει όλο το περιεχόμενό του.</p>' +
    '<div class="grp">Είδη</div>' + list('genre') +
    '<div class="row"><input type="text" id="tx_genre" placeholder="νέο είδος"><button class="btn small" id="tx_add_genre">Προσθήκη</button></div>' +
    '<div class="grp">Γλώσσες</div>' + list('lang') +
    '<div class="row"><input type="text" id="tx_lang" placeholder="νέα γλώσσα"><button class="btn small" id="tx_add_lang">Προσθήκη</button></div>';
}
function wireTax() {
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
  const add = async kind => { const el = document.getElementById(kind === 'genre' ? 'tx_genre' : 'tx_lang'); const v = el && el.value.trim(); if (!v) return; await store.upsert('categories', createTaxon(v, kind)); render(); };
  on('tx_add_genre', () => add('genre'));
  on('tx_add_lang', () => add('lang'));
  document.querySelectorAll('[data-taxkind]').forEach(b => {
    b.onclick = async () => {
      const id = b.dataset.taxkind;
      const cur = (store.data.categories || []).find(c => c.id === id);
      if (!cur) return;
      const to = cur.kind === 'genre' ? 'lang' : 'genre';
      const r = convertTaxon(store.data, id, to);
      for (const c of r.categories) if (c.id === id) await store.upsert('categories', c);
      for (const c of r.creators) if ((c[to] || []).includes(id)) await store.upsert('creators', c);
      for (const i of r.items) if ((i[to] || []).includes(id)) await store.upsert('items', i);
      render();
    };
  });
  document.querySelectorAll('[data-taxdel]').forEach(b => { b.onclick = async () => { const r = removeTaxon(store.data, b.dataset.taxdel); for (const c of r.categories) await store.upsert('categories', c); for (const c of r.creators) await store.upsert('creators', c); for (const i of r.items) await store.upsert('items', i); render(); }; });
}
function openLyricsEditor(id) {
  const it = store.live('items').find(x => x.id === id);
  if (!it) return;
  document.getElementById('lyredit')?.remove();
  const root = document.getElementById('overlayroot') || document.body;
  const d = document.createElement('div');
  d.className = 'uppanel'; d.id = 'lyredit';
  const seed = lyrCache.get(it.id) || it.lyrics || '';
  const hasLyrics = !!seed.trim();
  d.innerHTML = '<div class="uphead"><strong>Στίχοι — ' + esc(it.title) + '</strong><button class="upx" id="lyr_close">×</button></div><div class="upbody"><textarea id="lyr_text" rows="12">' + esc(seed) + '</textarea></div><div class="upfoot"><button class="btn small" id="lyr_save">' + (hasLyrics ? 'Αποθήκευση αλλαγών' : 'Αποθήκευση') + '</button></div>';
  root.appendChild(d);
  d.querySelectorAll('.upfoot button').forEach(b => {
    b.classList.add('btn', 'small');
  });
  const ta = document.getElementById('lyr_text');
  if (ta !== null) {
    ta.addEventListener('paste', ev => {
      const src = ev.clipboardData || window.clipboardData;
      const txt = src ? src.getData('text/plain') : '';
      if (!txt) return;
      ev.preventDefault();
      const clean = stripInvisible(txt);
      ta.setRangeText(clean, ta.selectionStart, ta.selectionEnd, 'end');
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }
  document.getElementById('lyr_close').onclick = () => d.remove();
  document.getElementById('lyr_save').onclick = async () => {
    const v = document.getElementById('lyr_text').value;
    const clean = stripInvisible(v);
    if (clean.trim() === '') {
      try { await removeLyrics(it); } catch {}
      lyrCache.delete(it.id);
      lyricsOn = false;
      lyrPanelKey = '';
      mountLyricsPanel();
      mountLyricsAffordance();
    } else {
      await saveLyricsUnified(it, clean);
      lyrCache.set(it.id, clean);
      lyrPanelKey = '';
      mountLyricsPanel();
      mountLyricsAffordance();
    }
    await store.upsert('items', { ...it, lyrics: v, lyricsAt: new Date().toISOString() });
    lyrCache.set(it.id, v);
    d.remove(); render();
  };
}
function closeLyrics(mode) {
  const c = document.getElementById('lyrics_panel_container');
  const panelEl = c && c.querySelector('.lyrics-panel');
  const finish = () => { lyricsOn = false; lyricsMin = false; lyricsAutoMin = false; mountLyricsPanel(); mountLyricsAffordance(); mountLyricsChip(); };
  if (!panelEl) { finish(); return; }
  if (mode === 'electric' && prefersReduced() === false) {
    const r = panelEl.getBoundingClientRect();
    const col = '#' + palBeam().map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
    panelEl.style.transition = 'transform .18s ease-in, opacity .18s ease-in';
    panelEl.style.transform = 'scale(.7)';
    panelEl.style.opacity = '0';
    setTimeout(() => { finish(); electricField(r, col, 1800); }, 180);
  } else finish();
}
const rAF = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn => setTimeout(fn, 16));
const cAF = typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : (id => clearTimeout(id));
function prefersReduced() {
  try {
    return !!(window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch {}
  return false;
}
function lyricsNow() {
  try {
    if (MUS_EL && typeof MUS_EL.currentTime === 'number') return MUS_EL.currentTime;
    if (PS && typeof PS.positionMs === 'number') return PS.positionMs / 1000;
  } catch {}
  return 0;
}
function chipFmt(t) {
  const m = Math.floor(t / 60), ss = Math.floor(t % 60);
  return m + ':' + (ss < 10 ? '0' : '') + ss;
}
function findMiniBar() {
  const vh = window.innerHeight || 800;
  let best = null, bestArea = Infinity;
  for (const el of document.querySelectorAll('body div, body footer, body section, body nav')) {
    const cs = getComputedStyle(el);
    if (cs.position !== 'fixed' && cs.position !== 'sticky' && cs.position !== 'absolute') continue;
    const r = el.getBoundingClientRect();
    if (r.height < 24 || r.height > 120 || r.bottom < vh * 0.8) continue;
    const btns = el.querySelectorAll('button');
    if (btns.length < 2 || btns.length > 8) continue;
    const hasPlay = Array.from(btns).some(b => /play|pause|παύση|αναπαραγωγή/i.test((b.id || '') + (b.className || '') + (b.getAttribute('aria-label') || '') + b.textContent));
    if (!hasPlay) continue;
    const area = r.width * r.height;
    if (area < bestArea) { bestArea = area; best = el; }
  }
  return best;
}
function mountLyricsChip() {
  const old = document.getElementById('lyrchip'); if (old) old.remove();
  const oh = document.getElementById('lyrhandle'); if (oh) oh.remove();
  if (chipTimer) { clearInterval(chipTimer); chipTimer = null; }
  if (!lyricsOn || !lyricsMin) return;
  const cur = Q[PS.index];
  const live = cur ? (store.live('items').find(x => x.id === cur.id) || cur) : null;
  if (!live) return;
  const rawChip = lyrCache.get(live.id) || live.lyrics || '';
  if (!rawChip.trim()) return;
  const selHost = document.querySelector('#miniplayer, .miniplayer, #minibar, .minibar, #npmini, .npmini, #nowmini, .nowmini');
  const bar = selHost ? null : findMiniBar();
  const b = document.createElement('button');
  b.innerHTML = '<span>lyrics</span><i class="lyrhandle-bar"></i>';
  if (selHost) {
    b.id = 'lyrhandle'; b.className = 'lyrhandle';
    b.style.position = 'absolute';
    b.style.bottom = '100%';
    b.style.left = '0';
    b.style.right = '0';
    b.style.width = 'auto';
    b.style.transform = 'translateY(50%)';
    b.style.marginBottom = '0';
    b.style.borderRadius = (getComputedStyle(selHost).borderTopLeftRadius || '14px') + ' ' + (getComputedStyle(selHost).borderTopLeftRadius || '14px') + ' 0 0';
    selHost.appendChild(b);
  } else if (bar) {
    const r = bar.getBoundingClientRect();
    const vh = window.innerHeight || 800;
    b.id = 'lyrhandle'; b.className = 'lyrhandle';
    b.style.position = 'fixed';
    b.style.left = r.left + 'px';
    b.style.width = r.width + 'px';
    b.style.bottom = (vh - r.top) + 'px';
    b.style.transform = 'translateY(50%)';
    b.style.zIndex = '119';
    b.style.borderRadius = (getComputedStyle(bar).borderTopLeftRadius || '14px') + ' ' + (getComputedStyle(bar).borderTopLeftRadius || '14px') + ' 0 0';
    document.body.appendChild(b);
  } else {
    if (world === 'music' && mSel === 'now') return;
    b.id = 'lyrhandle'; b.className = 'lyrhandle';
    b.style.position = 'fixed';
    b.style.left = '12px';
    b.style.right = '12px';
    b.style.width = 'auto';
    b.style.bottom = 'calc(12px + env(safe-area-inset-bottom))';
    b.style.zIndex = '119';
    b.style.borderRadius = '12px 12px 0 0';
    document.body.appendChild(b);
  }
  const tcH = palHi();
  const emRgb = (() => { try { return hexRgb(getComputedStyle(document.documentElement).getPropertyValue('--emissive')) || tcH; } catch { return tcH; } })();
  const vio = mixRgb(tcH, emRgb, 0.5);
  b.style.height = '18px';
  b.style.display = 'flex';
  b.style.alignItems = 'center';
  b.style.justifyContent = 'center';
  b.style.background = 'linear-gradient(100deg, rgb(' + tcH.join(',') + '), rgb(' + vio.join(',') + '))';
  b.style.color = '#fff';
  b.style.borderTop = '1px solid rgba(255,255,255,.28)';
  b.style.boxShadow = '0 -3px 14px rgba(' + tcH.join(',') + ',.45)';
  const sp = b.querySelector('span');
  if (sp) { sp.style.letterSpacing = '.18em'; sp.style.fontSize = '10px'; sp.style.color = '#fff'; sp.style.textShadow = '0 1px 6px rgba(0,0,0,.45)'; }
  b.onclick = () => restoreLyrics();
  const upd = () => {
    const t = lyricsNow();
    const dur = (PS && PS.duration) || (live.duration || 0);
    const bar = b.querySelector('.lyrhandle-bar');
    if (bar) bar.style.width = (dur ? Math.min(100, t / dur * 100) : 0).toFixed(1) + '%';
    b.classList.toggle('paused', !(PS && PS.playing));
  };
  upd();
  chipTimer = setInterval(upd, 500);
}
function minimizeLyrics() {
  if (!lyricsOn) return;
  lyricsMin = true; lyricsAutoMin = false;
  mountLyricsPanel(); mountLyricsChip();
}
function restoreLyrics() {
  lyricsMin = false; lyricsAutoMin = false; lyrRestoreSlide = true;
  mountLyricsPanel(); mountLyricsChip();
}
function lyricsOnViewChange(v) {
  if (!lyricsOn) return;
  if (v !== 'now') {
    if (!lyricsMin) { lyricsMin = true; lyricsAutoMin = true; mountLyricsPanel(); mountLyricsChip(); }
  } else if (lyricsAutoMin) {
    lyricsMin = false; lyricsAutoMin = false; lyrRestoreSlide = true; mountLyricsPanel(); mountLyricsChip();
  }
}
function mountLyricsPanel() {
  const cur = Q[PS.index];
  const live = cur ? (store.live('items').find(x => x.id === cur.id) || cur) : null;
  const raw = live ? (lyrCache.get(live.id) || live.lyrics || '') : '';
  const animPref = prefs.lyricsAnim === '3' ? '3' : prefs.lyricsAnim === '2' ? '2' : (prefs.lyricsAnim === '1' || prefs.lyricsAnim === 'projector') ? '1' : 'default';
  const anim = (lyrRestoreSlide || prefersReduced()) ? 'default' : animPref;
  const key = lyricsOn && raw.trim() ? live.id + '|' + animPref + '|' + raw.length + '|' + paletteSig() : '';
  const old = document.getElementById('lyrics_panel_container');
  if (lyricsMin) {
    if (lyrSyncStop) { lyrSyncStop(); lyrSyncStop = null; }
    if (lyrLaserStop) { lyrLaserStop(); lyrLaserStop = null; }
    if (old) old.remove();
    lyrPanelKey = '';
    mountLyricsChip();
    return;
  }
  if (!key) { if (lyrSyncStop) { lyrSyncStop(); lyrSyncStop = null; } if (old) old.remove(); lyrPanelKey = ''; mountLyricsChip(); return; }
  if (old && lyrPanelKey === key) return;
  if (key === lyrPanelKey && old) return;
  if (lyrSyncStop) { lyrSyncStop(); lyrSyncStop = null; }
  if (old) old.remove();
  if (lyrLaserStop) { lyrLaserStop(); lyrLaserStop = null; }
  lyrPanelKey = key;
  const html = lyricsViewHTML({ source: 'manual', lyrics: parseLRC(raw), raw });
  if (!html) { lyrPanelKey = ''; return; }
  const d = document.createElement('div');
  d.id = 'lyrics_panel_container';
  d.className = 'lyr-anim-' + anim;
  d.innerHTML = html;
  if (anim !== 'default') d.insertAdjacentHTML('beforeend', '<div class="pj-stage"><canvas class="pj-canvas"></canvas>' + (anim === '1' ? '<div class="pj-lead"></div>' : '') + '</div>');
  document.body.appendChild(d);
  const hull = d.querySelector('.lyr-hull');
  const panelEl = d.querySelector('.lyrics-panel');
  const tc = palHi();
  if (hull) {
    hull.style.backgroundColor = rgbStr(mixRgb(tc, palInk(), 0.82));
    hull.style.backgroundImage = 'repeating-linear-gradient(0deg,' + rgbaStr(tc, 0.05) + ' 0 1px,transparent 1px 3px),radial-gradient(120% 55% at 50% 0%,' + rgbaStr(tc, 0.16) + ',transparent 70%),radial-gradient(90% 40% at 50% 100%,' + rgbaStr(tc, 0.10) + ',transparent 70%)';
  }
  if (panelEl) {
    panelEl.style.background = 'linear-gradient(160deg,' + rgbStr(mixRgb(tc, [255, 255, 255], 0.15)) + ' 0%,' + rgbStr(tc) + ' 30%,' + rgbStr(mixRgb(tc, [0, 0, 0], 0.55)) + ' 100%)';
    panelEl.style.filter = 'drop-shadow(0 0 16px ' + rgbaStr(tc, 0.55) + ') drop-shadow(0 0 42px ' + rgbaStr(tc, 0.25) + ')';
  }
  const contentEl = d.querySelector('.lyrics-content');
  if (contentEl && panelEl) {
    let lastIdx = -1, lastUserScroll = 0, alive = true, raf = 0;
    contentEl.addEventListener('scroll', () => { lastUserScroll = Date.now(); }, { passive: true });
    const seek = tm => {
      try {
        if (MUS_EL) MUS_EL.currentTime = tm;
        else if (typeof musSeek === 'function') musSeek(tm * 1000);
      } catch {}
    };
    panelEl.addEventListener('click', e => {
      const l = e.target.closest('.lyrics-line[data-time]');
      if (l) seek(parseFloat(l.dataset.time));
    });
    panelEl.addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const l = e.target.closest('.lyrics-line[data-time]');
      if (l) { e.preventDefault(); seek(parseFloat(l.dataset.time)); }
    });
    const reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const tick = () => {
      if (!alive) return;
      const t = lyricsNow();
      const idx = syncLyricsTo(panelEl, t, { lastIdx, smooth: !reduced, scroll: Date.now() - lastUserScroll > 4000 });
      if (idx >= 0) lastIdx = idx;
      raf = rAF(tick);
    };
    raf = rAF(tick);
    lyrSyncStop = () => { alive = false; cAF(raf); };
  }
  if (lyrRestoreSlide && panelEl) {
    panelEl.style.transition = 'transform .32s cubic-bezier(.22,.9,.3,1)';
    panelEl.style.transform = 'translateY(102%)';
    requestAnimationFrame(() => { panelEl.style.transform = ''; });
    lyrRestoreSlide = false;
  }
  let gripEl = d.querySelector('.lyr-grip');
  const topEl = d.querySelector('.lyr-top');
  const headRow = d.querySelector('.lyrics-header') || topEl;
  if (!gripEl && headRow) {
    gripEl = document.createElement('div');
    gripEl.className = 'lyr-grip';
    headRow.insertBefore(gripEl, headRow.querySelector('select') || null);
  }
  if (gripEl) {
    gripEl.style.cssText = 'width:66px;height:22px;margin:0;flex:none;display:flex;align-items:center;justify-content:center;background:rgba(' + tc.join(',') + ',0.22);border:1px solid rgba(' + tc.join(',') + ',0.55);border-radius:999px;box-shadow:none;position:static;z-index:2;cursor:pointer';
    gripEl.innerHTML = '<svg viewBox="0 0 16 8" width="18" height="9" aria-hidden="true"><polyline points="1,2 8,6.5 15,2" fill="none" stroke="rgb(' + tc.join(',') + ')" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }
  if (gripEl) {
    gripEl.setAttribute('role', 'button');
    gripEl.setAttribute('tabindex', '0');
    gripEl.setAttribute('aria-label', 'Ελαχιστοποίηση στίχων');
    gripEl.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); minimizeLyrics(); }
    });
  }
  const headEl = d.querySelector('.lyrics-header');
  if (headEl) { headEl.style.paddingTop = '2px'; headEl.style.marginTop = '0'; }
  if (topEl) topEl.style.paddingTop = '2px';
  const top = d.querySelector('.lyr-top');
  if (top && panelEl) {
    let dy0 = null, downGrip = false;
    const grip = d.querySelector('.lyr-grip');
    if (grip) grip.addEventListener('pointerup', e => {
      if (downGrip && dy0 !== null && Math.abs(e.clientY - dy0) < 8) { e.stopPropagation(); minimizeLyrics(); }
    });
    const interactive = t => !!(t && t.closest && t.closest('select, option, input, textarea, button, a, label'));
    const down = e => {
      if (interactive(e.target) && !(e.target.closest && e.target.closest('.lyr-grip'))) { dy0 = null; downGrip = false; return; }
      dy0 = e.clientY; downGrip = !!(e.target.closest && e.target.closest('.lyr-grip'));
      if (top.setPointerCapture && e.pointerId !== undefined) { try { top.setPointerCapture(e.pointerId); } catch {} }
      panelEl.style.transition = 'none';
    };
    const move = e => { if (dy0 === null) return; const dy = Math.max(0, e.clientY - dy0); panelEl.style.transform = 'translateY(' + (dy * 0.7).toFixed(1) + 'px)'; panelEl.style.opacity = String(Math.max(0.25, 1 - dy / 420)); };
    const up = e => { if (dy0 === null) return; const dy = Math.max(0, e.clientY - dy0); dy0 = null;
      if (downGrip && dy < 8) { downGrip = false; e.stopPropagation(); minimizeLyrics(); return; }
      downGrip = false; panelEl.style.transition = 'transform .25s ease, opacity .25s ease'; if (dy > 90) { lyricsOn = false; mountLyricsPanel(); mountLyricsAffordance(); } else { panelEl.style.transform = ''; panelEl.style.opacity = '1'; } };
    top.addEventListener('pointerdown', down);
    top.addEventListener('pointermove', move);
    top.addEventListener('pointerup', up);
    top.addEventListener('pointercancel', up);
  }
  if (panelEl) {
    let downY = null, taps = 0, tTap = 0;
    panelEl.addEventListener('pointerdown', e => { downY = (e.target.closest && e.target.closest('select, option, input, textarea, button, a, label')) ? null : e.clientY; });
    panelEl.addEventListener('pointerup', e => {
      if (e.target.closest && (e.target.closest('.lyr-grip') || e.target.closest('select, option, input, textarea, button, a, label'))) return;
      if (downY === null || Math.abs(e.clientY - downY) > 8) { downY = null; return; }
      downY = null;
      const now = Date.now();
      if (now - tTap > 700) taps = 0;
      tTap = now; taps++;
      if (taps >= 3) { taps = 0; closeLyrics('electric'); }
    });
  }
  const head = d.querySelector('.lyrics-header');
  if (head) {
    head.insertAdjacentHTML('beforeend', '<select id="lyr_anim" aria-label="Κίνηση"><option value="default"' + (anim === 'default' ? ' selected' : '') + '>default</option><option value="1"' + (anim === '1' ? ' selected' : '') + '>1</option><option value="2"' + (anim === '2' ? ' selected' : '') + '>2</option><option value="3"' + (anim === '3' ? ' selected' : '') + '>3</option></select>');
    const sel = document.getElementById('lyr_anim');
    if (sel) sel.onchange = () => { prefs = savePrefs({ lyricsAnim: sel.value }); lyrPanelKey = ''; mountLyricsPanel(); };
  }
  if (anim !== 'default' && typeof CanvasRenderingContext2D !== 'undefined') {
    const cv = d.querySelector('.pj-canvas');
    const panel = d.querySelector('.lyrics-panel');
    const col = '#' + palBeam().map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
    if (panel) {
      panel.style.opacity = '1';
      panel.style.clipPath = anim !== 'default' ? 'polygon(0px 0px,0px 0px,0px 0px)' : 'inset(0 0 100% 0)';
    }
    const lead = d.querySelector('.pj-lead');
    if (cv) lyrLaserStop = mountLaser(cv, col, anim === '2' ? 2600 : 870,
      () => { if (panel) { panel.style.clipPath = ''; panel.style.opacity = '1'; } if (lead) lead.classList.add('pj-done'); },
      (se, closed, poly) => {
        if (panel) {
          if (anim === '2') {
            if (closed || !poly || !poly.length) panel.style.clipPath = '';
            else {
              const rw = cv ? cv.clientWidth : 0, rh = cv ? cv.clientHeight : 0;
              const ring = [[0, 0], [rw, 0], [rw, rh], [0, rh], [0, 0]].concat([poly[0]], poly.slice().reverse(), [poly[0]]);
              panel.style.clipPath = 'polygon(' + ring.map(pt => pt[0].toFixed(1) + 'px ' + pt[1].toFixed(1) + 'px').join(',') + ')';
            }
          } else if (anim === '3') panel.style.clipPath = closed ? '' : (poly || '');
          else panel.style.clipPath = 'inset(0 0 ' + ((1 - se) * 100).toFixed(2) + '% 0)';
        }
        if (lead) lead.style.top = (se * 100).toFixed(2) + '%';
      }, anim);
    const reveal = () => { if (panel) { panel.style.clipPath = ''; panel.style.opacity = '1'; } if (lead) lead.classList.add('pj-done'); };
    if (!cv || cv.clientWidth === 0 || cv.clientHeight === 0) reveal();
    else setTimeout(() => { if (panel && panel.style.clipPath && panel.style.clipPath !== 'none') reveal(); }, 3200);
  } else {
    const panel = d.querySelector('.lyrics-panel');
    if (panel) { panel.style.opacity = '1'; panel.style.clipPath = ''; }
  }
  alignLyricsHead();
}
function mountLyricsAffordance() {
  document.querySelectorAll('.lyraff').forEach(n => n.remove());
  const old = document.getElementById('lyr_affordance');
  if (old) old.remove();
  if (world !== 'music' || mSel !== 'now') return;
  const cover = document.getElementById('np_cover') || document.querySelector('.npcover img, .cover img');
  const host = cover ? (cover.parentElement || cover) : null;
  const cur = Q[PS.index];
  const it = cur ? (store.live('items').find(x => x.id === cur.id) || cur) : null;
  if (!host || !it) return;
  const cs = window.getComputedStyle ? window.getComputedStyle(host) : null;
  if (!cs || cs.position === 'static') host.style.position = 'relative';
  const raw = lyrCache.get(it.id) || it.lyrics || '';
  const has = !!raw.trim();
  const b = document.createElement('button');
  b.id = 'lyr_affordance';
  b.className = 'lyraff' + (has ? ' lyrtext' : '') + (has && lyricsOn ? ' on' : '');
  b.setAttribute('aria-label', has ? 'Στίχοι ενεργοί ή ανενεργοί' : 'Εισαγωγή στίχων');
  if (has) b.textContent = lyricsOn ? 'Στίχοι ON' : 'Στίχοι OFF';
  else b.innerHTML = ICON_IMPORT;
  const tc = palHi();
  if (has) {
    b.style.border = '1px solid ' + rgbStr(tc);
    b.style.background = lyricsOn ? rgbaStr(tc, 0.22) : 'rgba(25,29,33,.75)';
    b.style.color = lyricsOn ? '#ffffff' : rgbStr(tc);
    b.style.boxShadow = lyricsOn ? '0 0 10px ' + rgbaStr(tc, 0.6) : 'none';
  } else { b.style.border = '0'; b.style.background = 'none'; b.style.boxShadow = 'none'; }
  b.onclick = e => {
    e.stopPropagation();
    if (has) { if (lyricsOn && lyricsMin) restoreLyrics(); else if (lyricsOn) closeLyrics(); else { lyricsOn = true; mountLyricsPanel(); mountLyricsAffordance(); } }
    else openLyricsEditor(it.id);
  };
  host.appendChild(b);
}
function navigateBack() {
  if (sel.mode) { selExit(); return true; }
  if (viewer) { viewer = null; render(); return true; }
  if (catPanel) { catPanel = false; render(); return true; }
  if (drawerOpen) { drawerOpen = false; render(); return true; }
  if (searchOpen) { closeSearch(); return true; }
  const sc = document.getElementById('sy_close'); if (sc) { sc.click(); return true; }
  const uc = document.getElementById('up_close'); if (uc) { uc.click(); return true; }
  if (world === 'music') {
    if (mSel === 'now') { mSel = mReturn || null; mReturn = null; render(); return true; }
    if (mSel) { mSel = null; render(); return true; }
    world = 'visual'; render(); return true;
  }
  if (currentId || colId) { goHub(); return true; }
  return false;
}
function bindTaxSelect() {
  if (window.__taxBound) return;
  window.__taxBound = true;
  let hold = null;
  const rowOf = t => (world === 'music' && t && t.closest) ? t.closest('.mlist .qrow') : null;
  const disarm = () => { if (hold) clearTimeout(hold.timer); hold = null; };
  const arm = (row, x, y) => {
    if (sel.mode) return;
    const isArt = (row.dataset.mopen || '').startsWith('artist:');
    const key = isArt ? row.dataset.mopen.slice(7) : row.dataset.mid;
    if (!key) return;
    hold = { key, isArt, x, y };
    hold.timer = setTimeout(() => {
      if (!hold) return;
      window.__selSuppress = Date.now() + 450;
      selEnter(hold.isArt ? 'artists' : 'tracks', [hold.key]);
      hold = null;
    }, 260);
  };
  document.addEventListener('touchstart', e => {
    const row = rowOf(e.target);
    if (!row || e.target.closest('.mheart') || e.target.closest('.qtrash')) return;
    const t = e.touches[0];
    arm(row, t.clientX, t.clientY);
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!hold) return;
    const t = e.touches[0];
    if (Math.hypot(t.clientX - hold.x, t.clientY - hold.y) > 8) disarm();
  }, { passive: true });
  document.addEventListener('touchend', disarm, { passive: true });
  document.addEventListener('touchcancel', disarm, { passive: true });
  document.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse') return;
    const row = rowOf(e.target);
    if (!row || e.target.closest('.mheart') || e.target.closest('.qtrash')) return;
    arm(row, e.clientX, e.clientY);
  });
  document.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 8) disarm(); });
  document.addEventListener('pointerup', e => { if (e.pointerType === 'mouse') disarm(); });
  document.addEventListener('contextmenu', e => { if (rowOf(e.target)) e.preventDefault(); });
  document.addEventListener('click', e => {
    if (!sel.mode || world !== 'music') return;
    const row = rowOf(e.target);
    if (!row) return;
    e.stopPropagation(); e.preventDefault();
    if (Date.now() < (window.__selSuppress || 0)) return;
    const key = (row.dataset.mopen || '').startsWith('artist:') ? row.dataset.mopen.slice(7) : row.dataset.mid;
    if (!key) return;
    if (sel.ids.has(key)) sel.ids.delete(key); else sel.ids.add(key);
    render();
  }, true);
  document.addEventListener('change', e => {
    if (e.target.id === 'sel_all') { sel.ids = e.target.checked ? new Set(selKeys()) : new Set(); render(); }
    if (e.target.id === 'sel_kind') { sel.kind = e.target.value; render(); }
  });
  document.addEventListener('click', e => {
    if (e.target.closest('#sel_apply')) { e.stopPropagation(); selApply(); }
    else if (e.target.closest('#sel_cancel') || e.target.closest('#sel_back')) { e.stopPropagation(); selExit(); }
  }, true);
}
function bindQueueDrag() {
  const box = document.getElementById('pp_queue');
  if (!box) return;
  let hold = null;
  if (!box.__qGuard) {
    box.__qGuard = true;
    box.addEventListener('click', e => { if (Date.now() < (box.__qSuppress || 0)) { e.stopPropagation(); e.preventDefault(); } }, true);
  }
  const rows = () => Array.from(box.querySelectorAll('.qrow'));
  const gapAt = y => { const rs = rows(); let g = rs.length; for (let i = 0; i < rs.length; i++) { const r = rs[i].getBoundingClientRect(); if (y < r.top + r.height / 2) { g = i; break; } } return g; };
  const paint = y => {
    if (!qDrag) return;
    qDrag.to = gapAt(y);
    rows().forEach((r, i) => r.classList.toggle('dropbefore', i === qDrag.to));
    if (qDrag.row) qDrag.row.style.transform = 'translateY(' + (y - qDrag.startY) + 'px)';
    const br = box.getBoundingClientRect();
    if (y < br.top + 28) box.scrollTop -= 8;
    else if (y > br.bottom - 28) box.scrollTop += 8;
  };
  const begin = (row, y, id) => {
    hold = { from: +row.dataset.qrow, row, y, active: false, id };
    hold.timer = setTimeout(() => {
      if (!hold) return;
      hold.active = true;
      qDrag = { from: hold.from, to: hold.from, startY: hold.y, row: hold.row };
      hold.row.classList.add('lift');
      if (navigator.vibrate) navigator.vibrate(8);
    }, 200);
  };
  const end = () => {
    if (hold) clearTimeout(hold.timer);
    const act = !!(hold && hold.active);
    hold = null;
    if (!qDrag) return;
    const from = qDrag.from, to = qDrag.to, row = qDrag.row;
    qDrag = null;
    if (row) { row.classList.remove('lift'); row.style.transform = ''; }
    rows().forEach(r => r.classList.remove('dropbefore'));
    if (act) box.__qSuppress = Date.now() + 400;
    const ins = to > from ? to - 1 : to;
    if (act && ins !== from) moveQueue(from, ins);
    else { qSig = ''; renderQueue(); }
  };
  const abort = () => {
    if (hold) clearTimeout(hold.timer);
    hold = null;
    if (qDrag && qDrag.row) { qDrag.row.classList.remove('lift'); qDrag.row.style.transform = ''; }
    qDrag = null; qSig = ''; renderQueue();
  };
  box.ontouchstart = e => {
    const row = e.target.closest('.qrow');
    if (!row || e.target.closest('.mheart')) return;
    const t = e.touches[0];
    begin(row, t.clientY, t.identifier);
  };
  box.ontouchmove = e => {
    if (!hold) return;
    const t = Array.from(e.touches).find(x => x.identifier === hold.id) || e.touches[0];
    if (!hold.active) { if (Math.abs(t.clientY - hold.y) > 8) { clearTimeout(hold.timer); hold = null; } return; }
    e.preventDefault();
    paint(t.clientY);
  };
  box.ontouchend = () => end();
  box.ontouchcancel = () => abort();
  box.onpointerdown = e => {
    if (e.pointerType !== 'mouse') return;
    const row = e.target.closest('.qrow');
    if (!row || e.target.closest('.mheart')) return;
    try { box.setPointerCapture(e.pointerId); } catch {}
    begin(row, e.clientY, e.pointerId);
  };
  box.onpointermove = e => {
    if (e.pointerType !== 'mouse' || !hold) return;
    if (!hold.active) { if (Math.abs(e.clientY - hold.y) > 8) { clearTimeout(hold.timer); hold = null; } return; }
    e.preventDefault();
    paint(e.clientY);
  };
  box.onpointerup = e => { if (e.pointerType === 'mouse') end(); };
  box.onpointercancel = () => abort();
}
function wirePlayer() {
  const on = (id, ev, fn) => { const el = document.getElementById(id); if (el) el[ev] = fn; };
  const jump = d => { const dur = curDur(); const t = Math.max(0, dur ? Math.min(dur, PS.positionMs + d) : PS.positionMs + d); PS.positionMs = Math.round(t); seekHoldUntil = Date.now() + 1200; paintSeek(); musSeek(t / 1000); };
  const toggle = () => musToggle();
  on('pp_play', 'onclick', toggle);
  on('mb_play', 'onclick', e => { e.stopPropagation(); toggle(); });
  on('mb_next', 'onclick', e => { e.stopPropagation(); musStep(1); });
  on('mb_body', 'onclick', () => { if (mbDragMoved) { mbDragMoved = false; return; } world = 'music'; mReturn = mSel === 'now' ? mReturn : mSel; mSel = 'now'; render(); renderQueue(); renderRecent(); updatePlayerDOM(); });
  const mb = document.getElementById('minibar');
  if (mb) mb.onpointerdown = e => {
    if (e.target.closest('button') && !e.target.closest('.mbbody')) return;
    try { mb.setPointerCapture(e.pointerId); } catch {}
    const sx = e.clientX;
    let dx = 0, moved = false;
    mb.style.transition = 'none';
    const move = ev => {
      dx = ev.clientX - sx;
      if (Math.abs(dx) > 6) { moved = true; mbDragMoved = true; }
      if (moved) mb.style.transform = 'translateX(' + dx + 'px)';
    };
    const up = () => {
      mb.removeEventListener('pointermove', move); mb.removeEventListener('pointerup', up); mb.removeEventListener('pointercancel', up);
      const r = mb.getBoundingClientRect();
      const partOut = r.left < -4 || r.right > window.innerWidth + 4;
      if (moved && partOut) {
        const dir = dx < 0 ? -1 : 1;
        const dist = window.innerWidth + r.width;
        mb.style.transition = 'transform .22s cubic-bezier(.3,.7,.4,1), opacity .22s';
        mb.style.transform = 'translateX(' + (dir * dist) + 'px)';
        mb.style.opacity = '0';
        setTimeout(() => dismissMini(), 230);
      } else {
        mb.style.transition = 'transform .28s cubic-bezier(.2,1.4,.4,1)';
        mb.style.transform = '';
        setTimeout(() => { mb.style.transition = ''; mbDragMoved = false; }, 300);
      }
    };
    mb.addEventListener('pointermove', move); mb.addEventListener('pointerup', up); mb.addEventListener('pointercancel', up);
  };

  on('pp_prev', 'onclick', () => musStep(-1));
  on('pp_next', 'onclick', () => musStep(1));
  on('pp_back', 'onclick', () => jump(-10000));
  on('pp_fwd', 'onclick', () => jump(10000));
  on('pp_shuf', 'onclick', () => { PS.shuffle = !PS.shuffle; updatePlayerDOM(); });
  on('pp_rep', 'onclick', () => { PS.repeat = (PS.repeat + 1) % 3; updatePlayerDOM(); });
  const hearBind = (id, ev, fn) => { const el = document.getElementById(id); if (el) el[ev] = fn; };
  hearBind('hr_sones', 'oninput', e => {
    const v = parseFloat(e.target.value);
    prefs = savePrefs({ listen: { ...(prefs.listen || {}), sones: v } });
    const el = document.getElementById('hr_sonesval');
    if (el) el.textContent = v + ' sones · ' + Math.round(sonesToPhon(v)) + ' phon';
    applyHear();
  });
  hearBind('hr_eq', 'onchange', e => { prefs = savePrefs({ listen: { ...(prefs.listen || {}), eqOn: e.target.checked } }); applyHear(); });
  hearBind('hr_limit', 'oninput', e => {
    const v = parseInt(e.target.value, 10);
    prefs = savePrefs({ listen: { ...(prefs.listen || {}), limit: v } });
    const el = document.getElementById('hr_limitval'); if (el) el.textContent = v + ' dBA';
  });
  hearBind('hr_calib', 'oninput', e => {
    const v = parseInt(e.target.value, 10);
    prefs = savePrefs({ listen: { ...(prefs.listen || {}), calib: v } });
    const el = document.getElementById('hr_calibval'); if (el) el.textContent = v + ' dBA @ full';
  });
  hearBind('hr_notify', 'onchange', e => { prefs = savePrefs({ listen: { ...(prefs.listen || {}), notifyOn: e.target.checked } }); });
  hearBind('hr_reset', 'onclick', () => { prefs = savePrefs({ listen: { sones: 4, eqOn: true, limit: 80, calib: 100, notifyOn: true, dose: (prefs.listen || {}).dose || 0, week: (prefs.listen || {}).week || '' } }); applyHear(); render(); });
  hearBind('hr_dose0', 'onclick', () => { prefs = savePrefs({ listen: { ...(prefs.listen || {}), dose: 0, week: weekKey() } }); listenTick(); });
  on('hr_open', 'onclick', () => { openCab.mset = true; drawerOpen = true; render(); });
  on('pp_sleep', 'onclick', e => {
    const opts = [0, 15, 30, 45];
    sleepMin = opts[(opts.indexOf(sleepMin) + 1) % opts.length];
    clearTimeout(sleepTimer);
    if (sleepMin) sleepTimer = setTimeout(() => { musPause(); sleepMin = 0; const el = document.getElementById('pp_sleep'); if (el) el.textContent = 'Ύπνος: off'; }, sleepMin * 60000);
    e.target.textContent = 'Ύπνος: ' + (sleepMin ? sleepMin + '′' : 'off');
  });
  const sk = document.getElementById('pp_seek');
  if (sk) {
    const dur = () => curDur();
    const frac = e => { const r = sk.getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - r.left) / Math.max(1, r.width))); };
    const paint = f => {
      const fl = document.getElementById('pp_seekfill'), th = document.getElementById('pp_seekthumb'), c = document.getElementById('pp_cur');
      if (fl) fl.style.width = (f * 100) + '%';
      if (th) th.style.left = (f * 100) + '%';
      if (c) c.textContent = fmtDur(f * dur());
    };
    sk.onpointerdown = e => { seekDrag = true; try { sk.setPointerCapture(e.pointerId); } catch {} paint(frac(e)); };
    sk.onpointermove = e => { if (seekDrag) paint(frac(e)); };
    const up = e => { if (!seekDrag) return; seekDrag = false; seekHoldUntil = Date.now() + 1200; const f = frac(e); const t = Math.round(f * dur()); PS.positionMs = t; paint(f); musSeek(t / 1000); };
    sk.onpointerup = up;
    sk.onpointercancel = up;
  }
  on('np_open', 'onclick', () => { mSel = 'now'; render(); renderQueue(); renderRecent(); updatePlayerDOM(); });
  on('mfav', 'onclick', () => { mSel = 'favorites'; render(); });
  on('mrepo_open', 'onclick', () => { mSel = null; render(); });
  on('m_back', 'onclick', () => { mSel = mSel === 'now' ? (mReturn || null) : null; mReturn = null; render(); });
  const ms = (k, v) => { prefs = savePrefs({ music: { ...(prefs.music || {}), [k]: v } }); };
  on('ms_mini', 'onchange', e => { miniHidden = !e.target.checked; render(); });
  on('ms_shuf', 'onchange', e => ms('shuffleDefault', e.target.checked));
  on('ms_rep', 'onchange', e => ms('repeatDefault', parseInt(e.target.value, 10) || 0));
  on('ms_sleep', 'onchange', e => ms('sleepDefault', parseInt(e.target.value, 10) || 0));
  on('ms_focus', 'onchange', e => ms('focusPause', e.target.checked));
  on('mx_copy', 'onclick', () => { const a = document.getElementById('mx_art'); exportMedia(false, a && a.value !== 'all' ? a.value : null, 'audio'); });
  on('mx_copy2', 'onclick', () => exportMedia(false, null, 'audio', mSel));
  on('mx_move2', 'onclick', () => exportMedia(true, null, 'audio', mSel));
  on('mx_move', 'onclick', () => { const a = document.getElementById('mx_art'); exportMedia(true, a && a.value !== 'all' ? a.value : null, 'audio'); });
  on('mg_go', 'onclick', () => {
    const a = document.getElementById('mg_src'), b = document.getElementById('mg_dst');
    if (a && b) mergeArtists(a.value, b.value);
  });
}
document.addEventListener('click', e => {
  const r = e.target.closest('[data-recent]');
  if (r) {
    const list = audioContext().some(x => x.id === r.dataset.recent) ? audioContext() : allAudio();
    playContext(list, Math.max(0, list.findIndex(x => x.id === r.dataset.recent)), PS.shuffle);
  }
});

restoreUi();
restoreQueue();
try { render(); } catch (err) {
  try {
    const F = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Filesystem;
    if (F) F.writeFile({ path: 'crash.txt', data: String((err && err.stack) || err), directory: 'DATA', recursive: true , encoding: 'utf8' });
  } catch {}
  throw err;
}
if (!window.__lyrBound) {
  window.__lyrBound = true;
  document.addEventListener('click', e => {
    if (e.target.closest('#mtopback')) { e.stopPropagation(); navigateBack(); return; }
    if (e.target.closest('#sel_back')) { e.stopPropagation(); selExit(); return; }
    const ed = e.target.closest('[data-lyr-edit]');
    if (ed) { e.stopPropagation(); openLyricsEditor(ed.dataset.lyrEdit); }
  }, true);
}
if (!window.__backBound) {
  window.__backBound = true;
  const AppBack = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
  if (AppBack && AppBack.addListener) {
    AppBack.addListener('backButton', () => {
      if (!navigateBack()) {
        if (AppBack.minimizeApp) AppBack.minimizeApp();
        else if (AppBack.exitApp) AppBack.exitApp();
      }
    });
  }
  }
try { P()?.KeepAlive?.bootOk({ items: store.data.items.length }); } catch {}
if (window.__INTRANET_TEST__) (function () {
  const app = document.getElementById('app');
  if (!app || typeof MutationObserver === 'undefined') return;
  new MutationObserver(() => {
    lyricsOnViewChange(app.textContent.includes('Τώρα παίζει') ? 'now' : 'other');
  }).observe(app, { childList: true });
})();
document.addEventListener('click', e => {
  const t = e.target.closest && e.target.closest('button, [role="button"], a');
  if (!t) return;
  const txt = (t.textContent || '').trim();
  const meta = (t.id || '') + ' ' + (t.className || '') + ' ' + (t.getAttribute('aria-label') || '');
  if (txt === '‹' || txt === '<' || txt === '←' || /(^|[\s_-])(back|πισω|πίσω)([\s_-]|$)/i.test(meta)) exitSelectionMode();
}, true);
try {
  const SO = P() && P().ScreenOrientation;
  if (SO && SO.lock) SO.lock({ orientation: 'portrait' });
} catch {}
try {
  if (screen.orientation && screen.orientation.lock)
    screen.orientation.lock('portrait').catch(() => {});
} catch {}
document.addEventListener('visibilitychange', () => {
  if (document.hidden === false) {
    try {
      const SO = P() && P().ScreenOrientation;
      if (SO && SO.lock) SO.lock({ orientation: 'portrait' });
    } catch {}
  }
});
document.addEventListener('visibilitychange', () => { if (document.hidden === false) ingestBridgeReports(); });
window.__intranet = { store, render, playContext, musSeek, musStep, musToggle, MUS_EL, PS, Q: () => Q, setWorld: v => { world = v; render(); }, setSel: v => { mSel = v; render(); },
  setViewer: v => { viewer = v; render(); },
  navigateBack, uiState: () => ({ world, mSel, viewer, drawerOpen, selMode: sel.mode }),
  selEnter, selApply, selState: () => sel, exitSelectionMode, selectionState: () => ({ on: !!sel.mode, count: sel.ids.size }), selectModeOn: () => selEnter('artists', []), openLyricsEditor, closeLyrics, minimizeLyrics, restoreLyrics, lyricsViewChange: lyricsOnViewChange, lyricsState: () => ({ on: lyricsOn, min: lyricsMin }), setLyricsAnim: v => { prefs = savePrefs({ lyricsAnim: v }); lyrPanelKey = ''; mountLyricsPanel(); }, lyricsOn: () => lyricsOn, resetLyrics: () => { lyricsOn = false; lyrPanelKey = ''; mountLyricsPanel(); mountLyricsAffordance(); },
  dismissMini, undoMini, moveQueue, restoreQueue, saveQueue, deleteTrack, showUndoPill, miniHidden: () => !!miniHidden, queueIds: () => Q.map(x => x.id), psIndex: () => PS.index,
  exportNow: async pass => { const j = await sealBackup(store.exportData()); return pass ? encryptBackup(j, pass) : j; },
  importNow: async (text, pass) => {
    const j = await decryptBackup(text, pass || '');
    const d = await openBackup(j);
    await store.replaceAll(d, 'restore');
  } };
// Δείκτες υγείας για το fail-closed smoke: boot marker μετά το πρώτο render, crash marker σε σφάλμα.
(function () {
  const FS = () => window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Filesystem;
  const write = (path, data) => { const f = FS(); if (f) f.writeFile({ path, data, directory: 'DATA', recursive: true , encoding: 'utf8' }).catch(() => {}); };
  console.info('BOOT_MARK start');
  const I0 = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Importer;
  if (I0 && I0.bootPing) I0.bootPing().then(() => console.info('BOOT_MARK native ok')).catch(e => console.error('BOOT_MARK native fail', e && e.message));
  const F0 = FS();
  console.info('BOOT_MARK fs=', !!F0);
  if (!I0 && F0) F0.writeFile({ path: 'boot.txt', data: String(Date.now()), directory: 'DATA', recursive: true, encoding: 'utf8' }).catch(() => {});
})();

