import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const app = readFileSync('ui/app.js', 'utf8');
const css = readFileSync('ui/styles.css', 'utf8');
const theme = readFileSync('ui/core/theme.js', 'utf8');
test('χρώματα: κανένα επεξηγηματικό σχόλιο στο συρτάρι', () => {
  assert.equal(/Πέντε κανάλια/.test(app), false);
  assert.equal(/Τέσσερα κανάλια/.test(app), false);
  assert.equal(/λαβές και κουμπιά/.test(app), false);
  assert.equal(/ανεξάρτητες παλέτες/.test(app), false);
  assert.ok(app.includes("highlight: 'Highlight'"));
});
test('χρώματα: το Highlight ξεκινά από τον τονισμό, όχι από τη λάμψη', () => {
  assert.equal(/MUSIC_CHANNELS\[k\]\.highlight = MUSIC_CHANNELS\[k\]\.emissive/.test(app), false);
  assert.ok(app.includes('MUSIC_CHANNELS[k].highlight = MUSIC_CHANNELS[k].tertiary'));
  assert.equal(/DEFAULT_CHANNELS\[m\]\.highlight = DEFAULT_CHANNELS\[m\]\.emissive/.test(theme), false);
  assert.ok(app.includes('alignHighlight'));
});
test('χρώματα: όλες οι διαδραστικές επιφάνειες δένονται στο --hi', () => {
  for (const sel of ['.btn{', '.icon-btn{', '.chip{', '.badge{', '.seekthumb{', '.qrow.on{', '.drawer [data-cab] span{'])
    assert.ok(css.includes(sel), sel);
  const tail = css.slice(css.indexOf(':root{--hi:'));
  for (const sel of ['.btn', '.icon-btn', '.chip', '.stab.on', '.seekfill', '.lyrics-panel', '.lyr-hull', '.lyrhandle', '.lyraff'])
    assert.ok(tail.includes(sel), sel);
  assert.ok(tail.includes('var(--hi)'));
  assert.ok(css.includes('::-webkit-scrollbar-thumb'));
});
test('χρώματα: το πλαίσιο στίχων και οι λαβές αλλάζουν με τη ρύθμιση', () => {
  assert.ok(app.includes('function palHi'));
  assert.ok(app.includes('function rethemeSurfaces'));
  assert.ok(app.includes('rethemeSurfaces();'));
  assert.equal(/hexRgb\(getComputedStyle\(document\.documentElement\)\.getPropertyValue\('--tertiary'\)\)/.test(app), false);
  const panel = css.slice(css.indexOf('.lyrics-panel{border-color'));
  assert.ok(panel.includes('var(--hi)'));
});
