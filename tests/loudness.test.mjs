import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aWeightDb, iso226Spl, phonToSones, sonesToPhon, compGains, allowedSeconds } from '../ui/core/loudness.js';

test('A-weighting: 0 dB @ 1 kHz, βαθιά απόρριψη στα 20 Hz, ώθηση στα 4 kHz', () => {
  assert.ok(Math.abs(aWeightDb(1000)) < 0.05);
  assert.ok(aWeightDb(20) < -45);
  assert.ok(aWeightDb(4000) > 0);
});
test('ISO 226: στα 1 kHz η καμπύλη ισούται με τη στάθμη phon', () => {
  assert.ok(Math.abs(iso226Spl(1000, 60) - 60) < 0.6);
  assert.ok(Math.abs(iso226Spl(1000, 40) - 40) < 0.6);
});
test('Stevens: 60 phon = 4 sones, +10 phon = διπλασιασμός', () => {
  assert.ok(Math.abs(phonToSones(60) - 4) < 1e-9);
  assert.ok(Math.abs(phonToSones(70) - 8) < 1e-9);
  assert.ok(Math.abs(sonesToPhon(4) - 60) < 1e-9);
});
test('αντιστάθμιση ISO 226: μπάσα θετικά σε χαμηλή στάθμη, 0 @ 1 kHz, clamp ±12', () => {
  const g = compGains([60, 1000, 8000], 40);
  assert.ok(g[0] > 3);
  assert.ok(Math.abs(g[1]) < 0.01);
  assert.ok(compGains([20], 20)[0] <= 12);
});
test('WHO δόση: 80 dBA → 40h, +3 dB → μισός χρόνος', () => {
  assert.equal(allowedSeconds(80), 144000);
  assert.equal(allowedSeconds(83), 72000);
});
