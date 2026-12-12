import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laserFrame, proj } from '../ui/core/laser.js';
const ctx = () => {
  const calls = { strokes: [], arcs: 0, grads: 0, clears: 0 };
  return {
    calls,
    lineCap: '', lineWidth: 0, globalAlpha: 1, strokeStyle: '', fillStyle: '', shadowBlur: 0, shadowColor: '',
    clearRect() { calls.clears++; },
    beginPath() {}, moveTo() {}, lineTo(x, y) { calls.last = [x, y]; },
    quadraticCurveTo() {},
    stroke() { calls.strokes.push({ style: this.strokeStyle, w: this.lineWidth, alpha: this.globalAlpha, to: calls.last }); },
    arc() { calls.arcs++; }, fill() {},
    createRadialGradient() { calls.grads++; return { addColorStop() {} }; },
    setTransform() {},
    drawImage() { calls.blits = (calls.blits || 0) + 1; },
  };
};
test('βάθος: η κλίμακα ξεκινά μικρή και φτάνει 1 στην επιφάνεια', () => {
  assert.ok(proj(900, -1200) < 0.5);
  assert.equal(proj(900, 0), 1);
});
test('οι ακτίνες στραμμένες πάνω αρχικά, κάτω στο τέλος· layers συσσωρεύονται', () => {
  const a = ctx(), b = ctx(), c = ctx();
  const early = laserFrame(a, 400, 600, 0.30, '#ff00ff');
  const mid = laserFrame(b, 400, 600, 0.60, '#ff00ff');
  const end = laserFrame(c, 400, 600, 1.0, '#ff00ff');
  assert.ok(early.y < mid.y && mid.y < end.y);
  assert.equal(end.y, 600);
  const layers = x => x.calls.strokes.filter(s => s.w === 1).length;
  assert.ok(layers(a) < layers(b) && layers(b) < layers(c));
  assert.ok(c.calls.strokes.some(s => s.w === 10 && s.style.indexOf('rgba(255,0,255') === 0));
  assert.ok(c.calls.strokes.some(s => s.style === '#ffffff' && s.w === 2.2));
  assert.ok(c.calls.grads >= 1 && c.calls.arcs >= 3);
  assert.equal(end.done, true);
});

test('με επιφάνεια-καμβά: κάθε pixel row σχεδιάζεται ΜΙΑ φορά και συσσωρεύεται', () => {
  const g = ctx();
  const sg = ctx();
  const surf = { canvas: {}, ctx: sg, drawn: 0 };
  laserFrame(g, 400, 600, 0.6, '#ff00ff', surf);
  const first = surf.drawn;
  assert.ok(first > 0);
  assert.ok(g.calls.blits >= 1);
  laserFrame(g, 400, 600, 0.8, '#ff00ff', surf);
  assert.ok(surf.drawn > first);
  const rowsSecond = sg.calls.strokes.length;
  laserFrame(g, 400, 600, 0.8, '#ff00ff', surf);
  assert.equal(sg.calls.strokes.length, rowsSecond);
});
