import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { coverCandidates, nativeSrc, COVER_PH, placeCoverPlaceholder } from '../ui/core/cover.js';
test('cover candidates: ρητά πεδία πρώτα, μετά sidecar φακέλου/αρχείου, χωρίς διπλότυπα', () => {
  const it = { coverPath: '/a/x.jpg', filePath: '/a/song.mp3' };
  const c = coverCandidates(it);
  assert.equal(c[0], '/a/x.jpg');
  assert.ok(c.includes('/a/cover.jpg'));
  assert.ok(c.includes('/a/folder.jpg'));
  assert.ok(c.includes('/a/song.jpg'));
  assert.equal(new Set(c).size, c.length);
  assert.deepEqual(coverCandidates(null), []);
});
test('nativeSrc: passthrough χωρίς Capacitor', () => {
  assert.equal(nativeSrc('/a/x.jpg'), '/a/x.jpg');
});
test('placeholder: σκόπιμη νότα, όχι σπασμένο εικονίδιο', () => {
  assert.ok(COVER_PH.includes('covph'));
  assert.ok(COVER_PH.includes('<svg'));
  const dom = new JSDOM('<div class="th"><img src="/missing.jpg"></div>');
  const img = dom.window.document.querySelector('img');
  placeCoverPlaceholder(img, '<svg class="note"></svg>');
  assert.equal(dom.window.document.querySelector('img'), null);
  assert.ok(dom.window.document.querySelector('svg.note'));
});
test('manifest: μόνιμο portrait', () => {
  const m = readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
  assert.ok(m.includes('android:screenOrientation="portrait"'));
});

test('Y4: placeholder μπαίνει ακόμα κι αν ο host έχει άλλα svg (καρδούλα)', () => {
  const dom = new JSDOM('<div id="np_cover"><img src="/x.jpg"><button><svg class="heart"></svg></button></div>');
  const doc = dom.window.document;
  const img = doc.querySelector('img');
  placeCoverPlaceholder(img, '<svg class="note"></svg>');
  assert.ok(doc.querySelector('svg.note'));
  placeCoverPlaceholder(img, '<svg class="note"></svg>');
  assert.equal(doc.querySelectorAll('svg.note').length, 1);
});
test('Y2: το handle δεν έχει overflow:hidden που κόβει το safe cushion', () => {
  const src = readFileSync('ui/app.js', 'utf8');
  assert.ok(src.includes("inset:-12px -10px") || readFileSync('ui/styles.css', 'utf8').includes('inset:-12px -10px'));
  assert.equal(src.includes("b.style.overflow = 'hidden'"), false);
});
