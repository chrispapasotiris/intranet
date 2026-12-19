import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const app = readFileSync('ui/app.js', 'utf8');
const css = readFileSync('ui/styles.css', 'utf8');
const b = css.slice(css.indexOf('/* ui-layer */'));
test('±10 στο 0,45 της απόστασης previous→play', () => {
  assert.ok(app.includes('function positionSeekButtons'));
  assert.ok(app.includes('const shift = (row.clientWidth / 7) * 0.1;'));
  assert.ok(app.includes("b.style.translate = (-shift).toFixed(2) + 'px 0'"));
  assert.ok(app.includes('positionSeekButtons();'));
});
test('επτά ίσες στήλες, μόνο δύο κύκλοι με ρητό μέγεθος', () => {
  assert.ok(b.includes('grid-template-columns:repeat(7,minmax(0,1fr)) !important'));
  assert.ok(b.includes('.pcontrols .pcgroup{display:contents !important}'));
  assert.ok(app.includes('<div class="pcgroup left">'));
  assert.ok(b.includes('.pcontrols #pp_shuf{width:clamp(37px,12.4vw,50px) !important'));
  assert.ok(b.includes('.pcontrols #pp_play{width:clamp(48px,16.8vw,69px) !important'));
});
test('handle: ίδια γραμμή, ενιαίο περίγραμμα από την παλέτα', () => {
  assert.ok(app.includes("row.style.display = 'flex';"));
  assert.ok(app.includes("row.style.gap = '14px';"));
  assert.ok(app.includes('const gtc = palHi();'));
  assert.ok(app.includes("grip.style.background = 'rgba(' + gtc.join(',') + ',0.22)'"));
  assert.ok(app.includes("grip.style.border = '1px solid rgba(' + gtc.join(',') + ',0.55)'"));
  assert.ok(app.includes('grip.style.color = rgbStr(gtc);'));
});
test('μολυβάκι λευκό, scrollbar ανέπαφο', () => {
  assert.ok(b.includes('.qedit,.qedit svg{color:var(--tx) !important}'));
  assert.equal(b.includes('scrollbar'), false);
});
