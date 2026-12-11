import { test } from 'node:test';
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
const mk = id => ({ id, kind: 'audio', creatorId: 'c1', title: id, filePath: '/lib/' + id + '.mp3', durationMs: 1000, starred: false, deleted: false, tags: [], notes: '', collectionIds: [], genreIds: [], langIds: [], positionMs: 0, watchLater: false, thumbPath: '', seenAt: '', ocrText: '', coverPath: '', album: '', lastPlayedAt: '', createdAt: NOW, updatedAt: NOW });
await H.store.upsert('creators', { id: 'c1', username: 'A', categoryId: null, genreIds: [], langIds: [], deleted: false, createdAt: NOW, updatedAt: NOW });
await H.store.upsert('items', mk('i1'));
H.setWorld('music');
H.playContext(H.store.live('items'), 0, false);
H.setSel('now');
test('χωρίς στίχους: βελάκι εισαγωγής, ΚΑΝΕΝΑ πάνελ «δεν βρέθηκαν»', () => {
  const b = document.getElementById('lyr_affordance');
  assert.ok(b);
  assert.equal(b.getAttribute('aria-label'), 'Εισαγωγή στίχων');
  assert.equal(document.getElementById('lyrics_panel_container'), null);
  assert.ok(!document.body.textContent.includes('Δεν βρέθηκαν'));
});
test('με στίχους: το βελάκι γίνεται διακόπτης on/off και το πάνελ εμφανίζεται μόνο όταν είναι on', async () => {
  const it = H.store.live('items')[0];
  await H.store.upsert('items', { ...it, lyrics: '[00:01.00]πρώτος στίχος\n[00:05.00]δεύτερος' });
  H.render();
  const b = document.getElementById('lyr_affordance');
  assert.equal(b.getAttribute('aria-label'), 'Στίχοι ενεργοί ή ανενεργοί');
  b.click();
  assert.ok(document.getElementById('lyrics_panel_container'));
  b.click();
  assert.equal(document.getElementById('lyrics_panel_container'), null);
});
test('μπάρα επιλογής: Όλα αντιδιαμετρικά, νέο όνομα σε δική του γραμμή', () => {
  H.setSel('artist:c1');
  H.selEnter('tracks', ['i1']);
  assert.ok(document.querySelector('.selbar .selrow .selall'));
  assert.ok(document.querySelector('.selbar .selrow2 #sel_newname'));
});

test('το βελάκι εισαγωγής ανοίγει το πλαίσιο επικόλλησης, όχι επιλογή αρχείου', async () => {
  const it0 = H.store.live('items')[0];
  await H.store.upsert('items', { ...it0, lyrics: '' });
  H.setSel('now');
  H.render();
  const b = document.getElementById('lyr_affordance');
  b.click();
  assert.ok(document.getElementById('lyredit'), 'πλαίσιο επικόλλησης');
  assert.equal(document.getElementById('lyr_file'), null);
  document.getElementById('lyr_close').click();
});

test('με στίχους: κουμπί-κείμενο Στίχοι OFF/ON και προφίλ προβολέα στο πάνελ', async () => {
  const it = H.store.live('items')[0];
  await H.store.upsert('items', { ...it, lyrics: '[00:01.00]α' });
  H.setSel('now'); H.render();
  const b = document.getElementById('lyr_affordance');
  assert.equal(b.textContent, 'Στίχοι OFF');
  b.click();
  const b2 = document.getElementById('lyr_affordance');
  assert.equal(b2.textContent, 'Στίχοι ON');
  const c = document.getElementById('lyrics_panel_container');
  assert.ok(c.className.startsWith('lyr-anim-'));
  assert.ok(document.getElementById('lyr_anim'));
  b2.click();
});
