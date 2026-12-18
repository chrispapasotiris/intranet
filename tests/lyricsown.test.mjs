import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const app = readFileSync('ui/app.js', 'utf8');
const i = app.indexOf('function musLoad(');
const body = app.slice(i, app.indexOf('\n}\n', i));
test('στίχοι μόνο του τρέχοντος τραγουδιού', () => {
  assert.ok(body.includes('const it = Q[index];'));
  assert.equal(body.includes('const cur = Q[PS.index];'), false);
  assert.ok(body.includes('if (PS.index !== index) return;'));
  assert.ok(body.includes("lyricsOn = raw !== '';"));
  assert.ok(app.includes('if (lyricsOn && hasLyr === false)'));
});
test('παλέτα: Highlight δικός του, χωρίς σχόλια', () => {
  assert.ok(app.includes("highlight: '#ff5fd2'"));
  assert.ok(app.includes("root.style.setProperty('--' + k, ch[k])"));
  assert.equal(/Πέντε κανάλια/.test(app), false);
  assert.equal(/λαβές και κουμπιά/.test(app), false);
});
