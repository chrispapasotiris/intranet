import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

test('ντουλάπα: άνοιγμα δεύτερου συρταριού κλείνει το πρώτο', () => {
  document.getElementById('menu').click();
  const btns = document.querySelectorAll('[data-cab]');
  assert.ok(btns.length >= 2);
  btns[0].click();
  let open = [...document.querySelectorAll('.cabinet .body')].filter(b => b.hidden === false);
  assert.equal(open.length, 1);
  document.querySelectorAll('[data-cab]')[1].click();
  open = [...document.querySelectorAll('.cabinet .body')].filter(b => b.hidden === false);
  assert.equal(open.length, 1);
  document.querySelectorAll('[data-cab]')[1].click();
  open = [...document.querySelectorAll('.cabinet .body')].filter(b => b.hidden === false);
  assert.equal(open.length, 0);
});
