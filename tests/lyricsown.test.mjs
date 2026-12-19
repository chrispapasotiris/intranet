import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', { url: 'https://localhost/', pretendToBeVisual: true });
const w = dom.window;
const def = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
def('window', w); def('document', w.document); def('navigator', w.navigator);
def('localStorage', w.localStorage); def('matchMedia', w.matchMedia ? w.matchMedia.bind(w) : () => ({ matches: false }));
def('requestAnimationFrame', cb => setTimeout(() => cb(performance.now()), 0));
def('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });
def('MutationObserver', w.MutationObserver || class { observe() {} disconnect() {} takeRecords() { return []; } });
def('ResizeObserver', w.ResizeObserver || class { observe() {} unobserve() {} disconnect() {} });
def('Audio', class { constructor() { this.paused = true; this.readyState = 0; } addEventListener() {} removeEventListener() {} load() {} play() { return Promise.resolve(); } pause() {} });
def('MediaMetadata', class { constructor(o) { Object.assign(this, o); } });
def('getComputedStyle', w.getComputedStyle.bind(w));
def('alert', () => {}); def('confirm', () => true);
w.Capacitor = { Plugins: {}, convertFileSrc: p => p };
w.__INTRANET_TEST__ = true;
await import('../ui/app.js');
const H = w.__intranet;
const NOW = new Date().toISOString();
const mk = (id, lyr) => ({ id, kind: 'audio', creatorId: 'c1', title: id, filePath: '/lib/' + id + '.mp3', durationMs: 1000, starred: false, deleted: false, tags: [], notes: '', collectionIds: [], genreIds: [], langIds: [], positionMs: 0, watchLater: false, thumbPath: '', seenAt: '', ocrText: '', coverPath: '', album: '', lyrics: lyr, lastPlayedAt: '', createdAt: NOW, updatedAt: NOW });
await H.store.upsert('creators', { id: 'c1', username: 'A', categoryId: null, genreIds: [], langIds: [], deleted: false, createdAt: NOW, updatedAt: NOW });
await H.store.upsert('items', mk('i1', '[00:01.00]alpha'));
await H.store.upsert('items', mk('i2', '[00:01.00]gamma'));
H.setWorld('music');
const pair = () => { const l = H.store.live('items'); return [l.find(x => x.id === 'i1'), l.find(x => x.id === 'i2')]; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const openNow = async () => { H.setSel('now'); H.render(); await wait(20); };
afterEach(() => { try { H.closeLyrics(); } catch {} try { H.resetLyrics(); } catch {} });

test('στίχοι: δεν ανάβουν μόνοι τους στη φόρτωση τραγουδιού', async () => {
  H.resetLyrics();
  H.playContext(pair(), 0, false);
  await openNow();
  assert.equal(H.lyricsState().on, false);
  assert.equal(document.getElementById('lyrics_panel_container'), null);
});

test('στίχοι: κρατούν την πρόθεση του χρήστη και δείχνουν μόνο το τρέχον τραγούδι', async () => {
  H.resetLyrics();
  H.playContext(pair(), 0, false);
  await openNow();
  document.getElementById('lyr_affordance').click();
  assert.equal(H.lyricsState().on, true);
  assert.ok(document.getElementById('lyrics_panel_container').textContent.includes('alpha'));
  H.playContext(pair(), 1, false);
  await wait(40);
  assert.equal(H.lyricsState().on, true);
  const c = document.getElementById('lyrics_panel_container');
  assert.ok(c, 'το πλαίσιο πρέπει να ακολουθεί το νέο τραγούδι');
  assert.ok(c.textContent.includes('gamma'));
  assert.equal(c.textContent.includes('alpha'), false);
});

test('στίχοι: σβήνουν όταν το τρέχον τραγούδι δεν έχει στίχους', async () => {
  H.resetLyrics();
  H.playContext(pair(), 0, false);
  await openNow();
  document.getElementById('lyr_affordance').click();
  assert.equal(H.lyricsState().on, true);
  const it = H.store.live('items').find(x => x.id === 'i1');
  await H.store.upsert('items', { ...it, lyrics: '' });
  H.playContext(pair(), 0, false);
  await wait(40);
  assert.equal(H.lyricsState().on, false);
  assert.equal(document.getElementById('lyrics_panel_container'), null);
});
