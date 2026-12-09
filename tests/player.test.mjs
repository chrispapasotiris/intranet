import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body><div id="app"></div></body></html>', { url: 'https://localhost/', pretendToBeVisual: true });
const w = dom.window;
class FakeAudio {
  constructor() { this._l = {}; this._ct = 0; this.duration = NaN; this.paused = true; this.ended = false; this.preload = ''; this._src = ''; this.playbackRate = 1; }
  get src() { return this._src; }
  set src(v) { this._src = v; this._ct = 0; this.duration = NaN; this.paused = true; }
  get currentTime() { return this._ct; }
  set currentTime(v) { this._ct = v; setTimeout(() => this._emit('seeked'), 0); }
  load() {}
  addEventListener(t, f) { (this._l[t] = this._l[t] || []).push(f); }
  removeEventListener(t, f) { this._l[t] = (this._l[t] || []).filter(x => x !== f); }
  _emit(t) { (this._l[t] || []).slice().forEach(f => f({})); }
  play() { this.paused = false; this._emit('play'); return Promise.resolve(); }
  pause() { this.paused = true; this._emit('pause'); }
}
const def = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
def('window', w); def('document', w.document); def('navigator', w.navigator);
def('localStorage', w.localStorage);
def('matchMedia', w.matchMedia ? w.matchMedia.bind(w) : (q => ({ matches: false, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} })));
def('getComputedStyle', w.getComputedStyle.bind(w)); def('scrollTo', () => {});
def('HTMLElement', w.HTMLElement); def('Element', w.Element); def('Node', w.Node);
def('Event', w.Event); def('CustomEvent', w.CustomEvent);
global.requestAnimationFrame = cb => setTimeout(() => cb(performance.now()), 0);
global.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
global.Audio = FakeAudio;
global.MediaMetadata = class { constructor(o) { Object.assign(this, o); } };
global.alert = () => {}; global.confirm = () => true;
w.Capacitor = { Plugins: {}, convertFileSrc: p => p };
w.__INTRANET_TEST__ = true;
await import('../ui/app.js');
const H = w.__intranet;
const tick = () => new Promise(r => setTimeout(r, 20));
const NOW = new Date().toISOString();
function audio(id, title, dur) {
  return { id, kind: 'audio', creatorId: 'c1', title, filePath: '/lib/media/Test/' + id + '.mp3', durationMs: dur, starred: false, deleted: false, tags: [], notes: '', collectionIds: [], positionMs: 0, watchLater: false, thumbPath: '', seenAt: '', ocrText: '', coverPath: '', album: 'A', lastPlayedAt: '', createdAt: NOW, updatedAt: NOW };
}
await H.store.upsert('creators', { id: 'c1', username: 'Test', categoryId: null, deleted: false, createdAt: NOW, updatedAt: NOW });
await H.store.upsert('items', audio('a1', 'Ένα', 100000));
await H.store.upsert('items', audio('a2', 'Δύο', 100000));
H.render();

test('world switch: το music mode ζωγραφίζει αποθετήριο χωρίς Αθέατα', async () => {
  document.querySelector('[data-world="music"]').click();
  await tick(); await tick();
  const html = document.getElementById('app').innerHTML;
  assert.ok(html.includes('Καλλιτέχνες'));
  assert.ok(!html.includes('Αθέατα'));
});

test('επιλογή καλλιτέχνη και αναπαραγωγή από τη λίστα', async () => {
  document.querySelector('[data-mopen="artist:c1"]').click();
  await tick();
  const row = document.querySelector('[data-mplay="0"]');
  assert.ok(row, 'η λίστα δείχνει κομμάτια');
  row.click();
  await tick();
  assert.equal(H.Q().length, 2);
  assert.ok(H.MUS_EL.src.includes('a1.mp3'));
});

test('seek: το currentTime μένει εκεί που το πήγαμε (όχι μηδενισμός)', async () => {
  H.MUS_EL.duration = 100;
  H.MUS_EL._emit('loadedmetadata');
  H.musSeek(30);
  await tick();
  assert.equal(H.MUS_EL.currentTime, 30);
  const fill = document.getElementById('pp_seekfill');
  assert.ok(fill && parseFloat(fill.style.width) > 25);
});

test('±10: μετακίνηση από την πραγματική θέση', async () => {
  document.getElementById('pp_fwd').click();
  await tick();
  assert.equal(H.MUS_EL.currentTime, 40);
  document.getElementById('pp_back').click();
  await tick();
  assert.equal(H.MUS_EL.currentTime, 30);
});

test('ουρά: πάτημα γραμμής αλλάζει κομμάτι, η ουρά δεν εξαφανίζεται', async () => {
  const rows = document.querySelectorAll('[data-qidx]');
  assert.ok(rows.length >= 2, 'η ουρά υπάρχει μετά την επιλογή');
  rows[1].click();
  await tick();
  assert.equal(H.PS.index, 1);
  assert.ok(document.querySelectorAll('[data-qidx]').length >= 2);
});

test('καρδούλα: άμεση οπτική κατάσταση + αποθήκευση', async () => {
  const heart = document.querySelector('[data-mheart="a2"]');
  heart.click();
  await tick();
  const it = H.store.data.items.find(x => x.id === 'a2');
  assert.equal(it.starred, true);
  assert.ok(document.querySelector('[data-mheart="a2"]').classList.contains('on'));
});
