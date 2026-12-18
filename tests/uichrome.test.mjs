import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const app = readFileSync('ui/app.js', 'utf8');
const css = readFileSync('ui/styles.css', 'utf8');
const b = css.slice(css.indexOf('/* ui-layer */'));
test('δεν αγγίζονται scrollbar, btn, chip, badge, drawer, inputs', () => {
  for (const sel of ['scrollbar', '.btn{', '.chip{', '.badge{', '.drawer ', '.cabinet{', 'input[type='])
    assert.equal(b.includes(sel), false, sel);
});
test('Highlight: δικός του σπόρος και ζωντανές μεταβλητές', () => {
  assert.ok(app.includes("highlight: '#ff5fd2'"));
  assert.ok(app.includes('function hiSeed'));
  assert.ok(app.includes("root.style.setProperty('--' + k, ch[k])"));
  assert.ok(b.includes('.lyrics-panel{border-color:var(--hi) !important'));
});
test('χρώματα: χωρίς επεξηγηματικά σχόλια', () => {
  assert.equal(/Πέντε κανάλια/.test(app), false);
  assert.equal(/λαβές και κουμπιά/.test(app), false);
  assert.ok(app.includes("highlight: 'Highlight'"));
});
test('στίχοι: αποκλειστικοί ανά τραγούδι', () => {
  const i = app.indexOf('function musLoad(');
  const body = app.slice(i, app.indexOf('\n}\n', i));
  assert.ok(body.includes('const it = Q[index];'));
  assert.ok(body.includes('if (PS.index !== index) return;'));
  assert.ok(app.includes('if (lyricsOn && hasLyr === false)'));
});
