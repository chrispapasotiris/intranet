import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const app = readFileSync('ui/app.js', 'utf8');
const css = readFileSync('ui/styles.css', 'utf8');
const b = css.slice(css.indexOf('/* ui-layer */'));
test('μπάρα: συμπαγές γέμισμα χωρίς λάμψη', () => {
  assert.ok(app.includes('fl.style.width = pct'));
  assert.ok(app.includes("fl.style.background = 'var(--tertiary)'"));
  assert.ok(app.includes("fl.style.boxShadow = 'none'"));
  assert.ok(b.includes('.seekfill{position:absolute'));
});
test('διάρκεια και θέση πραγματικά, παντού', () => {
  assert.ok(app.includes('const dur = Math.round(musDur());'));
  assert.ok(app.includes('seekable: dur > 0'));
  assert.ok(app.includes("MUS_EL.addEventListener('durationchange'"));
  assert.ok(app.includes('if (Date.now() - remoteAt > 500)'));
  assert.equal(app.includes('Math.min(dur - 20, sec * 1000)'), false);
});
test('next γυρίζει στο πρώτο, πληκτρολόγιο στη μπάρα', () => {
  assert.ok(app.includes('function musStep(d, manual = true)'));
  assert.ok(app.includes('else musStep(1, false);'));
  assert.ok(app.includes("e.target.closest('#pp_seek')"));
});
