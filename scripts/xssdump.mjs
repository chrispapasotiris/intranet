/* Διαγνωστικό: τυπώνει τα raw markup sinks για ένα payload item. Dev-only. */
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
def('Audio', class { constructor() { this.paused = true; } addEventListener() {} removeEventListener() {} load() {} play() { return Promise.resolve(); } pause() {} });
def('MediaMetadata', class { constructor(o) { Object.assign(this, o); } });
def('alert', () => {}); def('confirm', () => true);
w.Capacitor = { Plugins: {}, convertFileSrc: p => p };
w.__INTRANET_TEST__ = true;
await import('../ui/app.js');
const H = w.__intranet;
const NOW = new Date().toISOString();
const PAY = '<img src=x onerror="window.__pwned=1">';
await H.store.upsert('creators', { id: 'c1', username: 'Δοκιμή', categoryId: null, deleted: false, createdAt: NOW, updatedAt: NOW });
await H.store.upsert('items', { id: 'v1', kind: 'video', creatorId: 'c1', title: PAY, filePath: '/lib/v1.mp4', durationMs: 1000, starred: false, deleted: false, tags: [PAY], notes: PAY, collectionIds: [], positionMs: 0, watchLater: false, thumbPath: '', seenAt: '', ocrText: PAY, coverPath: '', album: PAY, lastPlayedAt: '', createdAt: NOW, updatedAt: NOW });
H.setViewer('v1');
const html = document.getElementById('app').innerHTML + (document.getElementById('overlayroot') || { innerHTML: '' }).innerHTML;
let i = -1, n = 0;
while ((i = html.indexOf('__pwned', i + 1)) >= 0 && n < 6) {
  console.log('--- RAW SINK #' + (++n) + ' ---');
  console.log(html.slice(Math.max(0, i - 220), i + 120).replace(/\n/g, ' '));
}
if (!n) console.log('(καμία raw εμφάνιση)');
