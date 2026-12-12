import { test } from 'node:test';
import assert from 'node:assert/strict';
import { electricField } from '../ui/core/fx.js';
const stub = () => {
  const calls = { strokes: [], moves: [], removes: 0 };
  const ctx = {
    calls, lineCap: '', lineWidth: 0, globalAlpha: 1, strokeStyle: '', shadowBlur: 0, shadowColor: '',
    clearRect() {}, beginPath() {}, setTransform() {},
    moveTo(x, y) { calls.moves.push([x, y]); }, lineTo() {},
    stroke() { calls.strokes.push({ style: this.strokeStyle, w: this.lineWidth }); },
  };
  const cv = { style: {}, className: '', width: 0, height: 0, getContext: () => ctx, remove() { calls.removes++; } };
  let now = 0; const queue = [];
  const env = {
    document: { createElement: () => cv, body: { appendChild() {} } },
    performance: { now: () => now },
    requestAnimationFrame: fn => queue.push(fn),
  };
  return { calls, env, cv, pump: (ms, steps) => { for (let i = 0; i < steps; i++) { now += ms; const q = queue.splice(0); q.forEach(f => f(now)); } } };
};
test('ephemera: νήματα απλωμένα σε όλη την επιφάνεια, λευκός πυρήνας + έγχρωμη λάμψη, σβήνουν μόνα τους', () => {
  const s = stub();
  electricField({ left: 0, top: 0, width: 400, height: 600 }, '#44ccff', 1800, s.env);
  s.pump(60, 40);
  const xs = s.calls.moves.map(m => m[0]);
  const ys = s.calls.moves.map(m => m[1]);
  assert.ok(Math.min(...xs) < 120 && Math.max(...xs) > 280);
  assert.ok(Math.min(...ys) < 180 && Math.max(...ys) > 420);
  assert.ok(s.calls.strokes.some(x => x.style === '#ffffff'));
  assert.ok(s.calls.strokes.some(x => x.style === '#44ccff' && x.w === 4));
  assert.ok(s.calls.strokes.length > 40);
  assert.equal(s.calls.removes, 1);
  assert.equal(s.cv.width, 400);
  assert.equal(s.cv.height, 600);
});
