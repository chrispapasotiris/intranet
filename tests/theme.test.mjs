import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hexRgb, rgbHex, mix, lum, derive, DEFAULT_CHANNELS } from '../ui/core/theme.js';

test('hex round-trip και άκυρη είσοδος', () => {
  assert.deepEqual(hexRgb('#04A4C0'), [4, 164, 192]);
  assert.equal(rgbHex(4, 164, 192), '#04a4c0');
  assert.equal(hexRgb('zzz'), null);
});
test('mix στο μέσο δίνει το ενδιάμεσο χρώμα', () => {
  assert.equal(mix('#000000', '#ffffff', 0.5), '#808080');
});
test('ανοιχτό Primary → ανοιχτό surface και σκούρο κείμενο παραμένει αναγνώσιμο', () => {
  const v = derive({ ...DEFAULT_CHANNELS.light });
  assert.ok(lum(v['--surface']) > lum(v['--bg']));
  assert.ok(lum(v['--text']) < 0.2);
});
test('κάθε κανάλι αλλάζει τα παραγόμενα (όλα modifiable)', () => {
  const a = derive(DEFAULT_CHANNELS.dark);
  const b = derive({ ...DEFAULT_CHANNELS.dark, tertiary: '#ff00ff', emissive: '#00ff00' });
  assert.notEqual(a['--accent'], b['--accent']);
  assert.notEqual(a['--accent2'], b['--accent2']);
  assert.notEqual(a['--danger'], b['--danger']);
  assert.notEqual(a['--ok'], b['--ok']);
});
