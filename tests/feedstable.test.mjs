import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const s = readFileSync('ui/app.js', 'utf8');
test('συρτάρια: το άνοιγμα δεν καλεί render, άρα δεν αλλάζει το βίντεο', () => {
  const i = s.indexOf("document.querySelectorAll('[data-cab]').forEach");
  const block = s.slice(i, s.indexOf('});', s.indexOf('openCab[k] = willOpen;')) + 3);
  assert.ok(block.includes('body.hidden = false'));
  assert.equal(block.includes('render()'), false);
});
test('ροή: τα προβεβλημένα ids διατηρούνται και αποκαθίστανται', () => {
  assert.ok(s.includes('feedShown = []'));
  assert.ok(s.includes('feedShown.push(i.id)'));
  assert.ok(s.includes('restored.map(slotHTML).join'));
  assert.ok(s.includes('cursors.clear(); feedShown = [];'));
});
test('τέλος ουράς: τα κουμπιά δένονται με delegation και υπάρχουν στο DOM', () => {
  assert.ok(s.includes("e.target.closest('#qrestart')"));
  assert.ok(s.includes("e.target.closest('#qall')"));
  assert.ok(s.includes('id="qrestart"'));
  assert.ok(s.includes('id="qall"'));
  assert.equal(s.includes("on('qrestart'"), false);
});
