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

import { afterEach } from 'node:test';
afterEach(() => {
  const HH = window.__intranet;
  if (HH) { try { HH.closeLyrics(); } catch {} try { HH.resetLyrics(); } catch {} }
});
test('χωρίς στίχους: βελάκι εισαγωγής, ΚΑΝΕΝΑ πάνελ «δεν βρέθηκαν»', () => {
  const b = document.getElementById('lyr_affordance');
  assert.ok(b);
  assert.equal(b.getAttribute('aria-label'), 'Εισαγωγή στίχων');
  assert.equal(document.getElementById('lyrics_panel_container'), null);
  assert.ok(!document.body.textContent.includes('Δεν βρέθηκαν'));
});
test('με στίχους: το βελάκι γίνεται διακόπτης on/off και το πάνελ εμφανίζεται μόνο όταν είναι on', async () => {
  H.resetLyrics();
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
  H.resetLyrics();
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

test('προβολέας: φακός στο κέντρο, ακτίνες αριστερά/δεξιά, σαρώσεις πάνω→κάτω', async () => {
  H.resetLyrics();
  H.setLyricsAnim('1');
  const it = H.store.live('items')[0];
  await H.store.upsert('items', { ...it, lyrics: '[00:01.00]α' });
  H.setSel('now'); H.render();
  document.getElementById('lyr_affordance').click();
  const c = document.getElementById('lyrics_panel_container');
  for (const cls of ['pj-stage','pj-canvas','lyr-bracket'])
    assert.ok(c.querySelector('.' + cls), cls);
  assert.ok(c.querySelector('.pj-canvas'));
  assert.ok(c.querySelector('.pj-lead'));
  assert.ok(c.querySelector('.lyr-hull'));
  assert.ok(c.querySelector('.lyr-hull').style.backgroundColor.startsWith('rgb('));
  document.getElementById('lyr_affordance').click();
});

test('ο προβολέας παίζει ΜΙΑ φορά ανά άνοιγμα — τα render δεν τον ξαναρχίζουν', async () => {
  H.resetLyrics();
  H.setLyricsAnim('1');
  const it = H.store.live('items')[0];
  await H.store.upsert('items', { ...it, lyrics: '[00:01.00]α' });
  H.setSel('now'); H.render();
  document.getElementById('lyr_affordance').click();
  const first = document.getElementById('lyrics_panel_container');
  H.render(); H.render();
  assert.equal(document.getElementById('lyrics_panel_container'), first);
  const stage = first.querySelector('.pj-stage');
  assert.ok(stage && stage.querySelector('.pj-canvas'));
  document.getElementById('lyr_affordance').click();
  assert.equal(document.getElementById('lyrics_panel_container'), null);
  document.getElementById('lyr_affordance').click();
  assert.notEqual(document.getElementById('lyrics_panel_container'), first);
});

test('συρτάρι: σύρσιμο προς τα κάτω κλείνει το πάνελ· δεν υπάρχει ×', async () => {
  H.resetLyrics();
  const it = H.store.live('items')[0];
  await H.store.upsert('items', { ...it, lyrics: '[00:01.00]α' });
  H.setSel('now'); H.render();
  document.getElementById('lyr_affordance').click();
  const c = document.getElementById('lyrics_panel_container');
  assert.equal(c.querySelector('.lyrics-close'), null);
  assert.ok(c.querySelector('.lyr-grip'));
  const top = c.querySelector('.lyr-top');
  const ev = (type, y) => top.dispatchEvent(new window.MouseEvent(type, { bubbles: true, clientY: y }));
  ev('pointerdown', 100); ev('pointermove', 240); ev('pointerup', 240);
  assert.equal(document.getElementById('lyrics_panel_container'), null);
});

test('τρεις τρόποι κλεισίματος: συρτάρι, ηλεκτρικό από το κουμπί, implosion από τριπλό tap', async () => {
  H.resetLyrics();
  H.setLyricsAnim('default');
  const it = H.store.live('items')[0];
  await H.store.upsert('items', { ...it, lyrics: '[00:01.00]α' });
  H.setSel('now'); H.render();
  const open = () => document.getElementById('lyr_affordance').click();
  open();
  assert.ok(document.getElementById('lyrics_panel_container'));
  document.getElementById('lyr_affordance').click();
  await new Promise(r => setTimeout(r, 60));
  assert.equal(document.getElementById('lyrics_panel_container'), null);
  open();
  const panel = document.querySelector('#lyrics_panel_container .lyrics-panel');
  const tap = y => { panel.dispatchEvent(new window.MouseEvent('pointerdown', { bubbles: true, clientY: y })); panel.dispatchEvent(new window.MouseEvent('pointerup', { bubbles: true, clientY: y })); };
  tap(200); tap(200); tap(200);
  await new Promise(r => setTimeout(r, 400));
  assert.equal(document.getElementById('lyrics_panel_container'), null);
  open();
  const opts = Array.from(document.getElementById('lyr_anim').options).map(o => o.value);
  assert.deepEqual(opts, ['default', '1', '2', '3']);
  assert.equal(document.querySelector('.lyr-status'), null);
});

test('κίνηση 2: τέσσερις ακτίνες και οκτάγωνα που συγκλίνουν στο κέντρο', async () => {
  H.resetLyrics();
  H.setLyricsAnim('2');
  const it = H.store.live('items')[0];
  await H.store.upsert('items', { ...it, lyrics: '[00:01.00]α' });
  H.setSel('now'); H.render();
  document.getElementById('lyr_affordance').click();
  const c = document.getElementById('lyrics_panel_container');
  assert.ok(c.querySelector('.pj-canvas'));
  assert.ok(c.className.includes('lyr-anim-2'));
  H.resetLyrics();
});
