import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stripInvisible } from '../ui/core/textclean.js';

test('αφαιρεί αόρατους και κατευθυντικούς χαρακτήρες', () => {
  const dirty = 'a\u200Bb\u200Cc\u200Dd\uFEFFe\u00ADf\u202Eg\u2066h\u2069i\u200Ej\u200Fk';
  assert.equal(stripInvisible(dirty), 'abcdefghijk');
});
test('μετατρέπει ξένα κενά και άκρα γραμμών σε απλά', () => {
  assert.equal(stripInvisible('a\u00A0b\u2003c\u3000d'), 'a b c d');
  assert.equal(stripInvisible('a\r\nb\rc'), 'a\nb\nc');
  assert.equal(stripInvisible('a\u2028b\u2029c'), 'a\nb\nc');
});
test('κρατά ελληνικά, χρόνους LRC και αρίθμηση', () => {
  const lrc = '[00:01.00]Καλημέρα κόσμε\n[00:04.50]δεύτερη γραμμή';
  assert.equal(stripInvisible(lrc), lrc);
});
test('καθαρίζει trailing κενά και πλεονάζουσες κενές γραμμές', () => {
  assert.equal(stripInvisible('a   \nb\t\n\n\n\nc'), 'a\nb\n\nc');
  assert.equal(stripInvisible(null), '');
});
test('αφαιρεί tag characters και variation selectors', () => {
  assert.equal(stripInvisible('a\uDB40\uDC01b\uFE0Fc'), 'abc');
});
