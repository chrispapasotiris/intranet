import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laserFrame2, octagon } from '../ui/core/laser.js';
const ctx = () => {
  const calls = { strokes: [], arcs: 0, grads: 0, blits: 0 };
  return {
    calls, lineCap: '', lineWidth: 0, globalAlpha: 1, strokeStyle: '', fillStyle: '', shadowBlur: 0, shadowColor: '',
    clearRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {},
    stroke() { calls.strokes.push({ w: this.lineWidth, style: this.strokeStyle }); },
    arc() { calls.arcs++; }, fill() {}, drawImage() { calls.blits++; },
    createRadialGradient() { calls.grads++; return { addColorStop() {} }; },
    setTransform() {},
  };
};
test('οκτάγωνο: 8 κορυφές, πολύγωνο όχι κύκλος', () => {
  const p = octagon(100, 100, 80, 60, 0);
  assert.equal(p.length, 8);
  const d = p.map(([x, y]) => Math.hypot(x - 100, y - 100));
  assert.ok(Math.max(...d) - Math.min(...d) > 1);
});
test('κίνηση 2: 4 ακτίνες ανά καρέ, δαχτυλίδια συσσωρεύονται προς το κέντρο', () => {
  const g = ctx(), sg = ctx();
  const surf = { canvas: {}, ctx: sg, drawn: 0, drawnRings: 0, drawnEdges: 0 };
  const a = laserFrame2(g, 400, 600, 0.5, '#ff00ff', surf);
  const b = laserFrame2(g, 400, 600, 0.8, '#ff00ff', surf);
  const c = laserFrame2(g, 400, 600, 1.0, '#ff00ff', surf);
  assert.ok(a.se < b.se && b.se < c.se);
  assert.equal(c.done, true);
  const one = ctx();
  laserFrame2(one, 400, 600, 0.8, '#ff00ff', { canvas: {}, ctx: ctx(), drawn: 0, drawnRings: 0, drawnEdges: 0 });
  assert.equal(one.calls.strokes.filter(s => s.w === 8).length, 4);
  assert.ok(surf.drawnEdges > 0);
  assert.equal(c.closed, true);
  assert.ok(g.calls.blits >= 1);
  assert.ok(g.calls.strokes.some(s => s.style === '#ffffff'));
});
