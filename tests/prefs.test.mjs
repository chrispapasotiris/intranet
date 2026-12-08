import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPrefs, savePrefs, DEFAULTS } from '../ui/core/prefs.js';

test('χωρίς αποθήκευση → defaults (autoplay off)', () => {
  globalThis.localStorage = { getItem: () => null, setItem: () => {} };
  assert.equal(loadPrefs().autoplay, false);
  assert.equal(DEFAULTS.autoplay, false);
});
test('savePrefs συγχωνεύει και διατηρεί', () => {
  let mem = {};
  globalThis.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } };
  savePrefs({ autoplay: true });
  assert.equal(loadPrefs().autoplay, true);
  savePrefs({});
  assert.equal(loadPrefs().autoplay, true);
});
