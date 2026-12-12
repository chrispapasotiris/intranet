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

test('a11y: timed γραμμές και grip έχουν role/tabindex· Enter κάνει seek', async () => {
  H.resetLyrics();
  const it = H.store.live('items')[0];
  await H.store.upsert('items', { ...it, lyrics: '[00:01.00]alpha\n[00:04.00]beta' });
  H.setSel('now'); H.render();
  document.getElementById('lyr_affordance').click();
  const line = document.querySelector('#lyrics_panel_container .lyrics-line[data-time]');
  assert.equal(line.getAttribute('role'), 'button');
  assert.equal(line.getAttribute('tabindex'), '0');
  line.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  assert.equal(H.MUS_EL.currentTime, 1);
  const grip = document.querySelector('#lyrics_panel_container .lyr-grip');
  assert.equal(grip.getAttribute('role'), 'button');
  grip.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  assert.equal(document.getElementById('lyrics_panel_container'), null);
  H.closeLyrics();
});
test('reduced-motion: χωρίς canvas λέιζερ, το πάνελ εμφανίζεται άμεσα', async () => {
  H.resetLyrics();
  H.setLyricsAnim('2');
  const it = H.store.live('items')[0];
  await H.store.upsert('items', { ...it, lyrics: '[00:01.00]alpha' });
  const mm = window.matchMedia;
  window.matchMedia = q => ({ matches: q.includes('reduce'), media: q, addListener() {}, removeListener() {} });
  H.setSel('now'); H.render();
  document.getElementById('lyr_affordance').click();
  const c = document.getElementById('lyrics_panel_container');
  assert.ok(c);
  assert.equal(c.querySelector('.pj-canvas'), null);
  window.matchMedia = mm;
  H.closeLyrics();
});
