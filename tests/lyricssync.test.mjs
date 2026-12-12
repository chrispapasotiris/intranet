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

test('K2: ο συγχρονισμός διαβάζει τον πραγματικό χρόνο του player, όχι ανύπαρκτο PS.time', async () => {
  H.resetLyrics();
  const it = H.store.live('items')[0];
  await H.store.upsert('items', { ...it, lyrics: '[00:01.00]alpha\n[00:04.00]beta' });
  H.setSel('now'); H.render();
  document.getElementById('lyr_affordance').click();
  H.MUS_EL.currentTime = 3.5;
  await new Promise(r => setTimeout(r, 90));
  const act = document.querySelector('#lyrics_panel_container .lyrics-line.active');
  assert.ok(act);
  assert.equal(act.dataset.idx, '0');
  const p = parseFloat(act.style.getPropertyValue('--p'));
  assert.ok(p > 50);
  const lines = document.querySelectorAll('#lyrics_panel_container .lyrics-line');
  lines[1].dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  assert.equal(H.MUS_EL.currentTime, 4);
  H.closeLyrics();
});
test('K2 boundary: χωρίς timed στίχους καμία ενεργή γραμμή όσο παίζει', async () => {
  H.resetLyrics();
  const it = H.store.live('items')[0];
  await H.store.upsert('items', { ...it, lyrics: 'plain one\nplain two' });
  H.setSel('now'); H.render();
  document.getElementById('lyr_affordance').click();
  H.MUS_EL.currentTime = 30;
  await new Promise(r => setTimeout(r, 60));
  assert.equal(document.querySelector('#lyrics_panel_container .lyrics-line.active'), null);
  H.closeLyrics();
});
test('Y1: ίδιο key δεν ξαναχτίζει το πάνελ σε κάθε render', async () => {
  H.resetLyrics();
  const it = H.store.live('items')[0];
  await H.store.upsert('items', { ...it, lyrics: '[00:01.00]alpha' });
  H.setSel('now'); H.render();
  document.getElementById('lyr_affordance').click();
  const panel = document.querySelector('#lyrics_panel_container .lyrics-panel');
  H.render();
  H.render();
  assert.equal(document.querySelector('#lyrics_panel_container .lyrics-panel'), panel);
  H.closeLyrics();
});
