import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laserFrame2 } from '../ui/core/laser.js';
const ctx = () => {
  const calls = { strokes: [], arcs: [], moves: [], clips: [], fills: [] };
  return {
    calls, lineCap: '', lineWidth: 0, globalAlpha: 1, strokeStyle: '', fillStyle: '', shadowBlur: 0, shadowColor: '',
    clearRect() {}, save() {}, restore() {}, beginPath() {}, rect() {}, moveTo(x, y) { calls.moves.push([x, y]); }, lineTo(x, y) { calls.moves.push([x, y]); }, closePath() {},
    quadraticCurveTo() {},
    stroke() { calls.strokes.push({ w: this.lineWidth, style: this.strokeStyle }); },
    fill(rule) { calls.fills.push({ rule, style: this.fillStyle, alpha: this.globalAlpha }); }, clip(rule) { calls.clips.push(rule); },
    arc(x, y, r) { calls.arcs.push([x, y, r]); }, drawImage() {}, setTransform() {},
    createRadialGradient() { return { addColorStop() {} }; },
    createLinearGradient() { return { addColorStop() {} }; },
  };
};
const surf = () => ({ canvas: {}, ctx: ctx(), drawn: 0, drawnRings: 0, drawnEdges: 0, u2: 0 });
test('ισόπλευρο οκτάγωνο περιέχει το πλαίσιο· ψαλίδισμα· μόνο συρρίκνωση', () => {
  const r0 = laserFrame2(ctx(), 400, 600, 0.18, '#ff00ff', surf());
  const sides = r0.holeLocal.map((pt, i) => { const q = r0.holeLocal[(i + 1) % 8]; return Math.hypot(q[0] - pt[0], q[1] - pt[1]); });
  assert.ok(Math.max(...sides) - Math.min(...sides) < 1e-6);
  assert.equal(r0.holeArea, 400 * 600);
  assert.equal(r0.holePoly.length, 4);
  const a = laserFrame2(ctx(), 400, 600, 0.4, '#ff00ff', surf());
  const b = laserFrame2(ctx(), 400, 600, 0.7, '#ff00ff', surf());
  const c = laserFrame2(ctx(), 400, 600, 1.0, '#ff00ff', surf());
  assert.ok(r0.holeArea > a.holeArea && a.holeArea > b.holeArea && b.holeArea > 0);
  assert.equal(b.holePoly.length, 8);
  assert.equal(c.holeArea, 0);
  assert.equal(c.closed, true);
});
test('ίσα μήκη προβολέων· οι λεπίδες αποκλίνουν ενδιάμεσα αλλά συγχρονίζονται στα άκρα', () => {
  const r0 = laserFrame2(ctx(), 400, 600, 0.18, '#ff00ff', surf());
  const rm = laserFrame2(ctx(), 400, 600, 0.5, '#ff00ff', surf());
  const r1 = laserFrame2(ctx(), 400, 600, 1.0, '#ff00ff', surf());
  assert.equal(r0.dev, 0);
  assert.ok(rm.dev > 0);
  assert.equal(r1.dev, 0);
  const radii = [0, 2, 4, 6].map(i => Math.hypot(rm.holeLocal[i][0] - 200, rm.holeLocal[i][1] - 300));
  assert.ok(Math.max(...radii) - Math.min(...radii) < 1e-6);
  const g = ctx();
  laserFrame2(g, 400, 600, 0.5, '#ff00ff', surf());
  assert.equal(g.calls.strokes.filter(s => s.w === 10).length, 4);
  assert.equal(g.calls.strokes.filter(s => s.w === 4).length, 4);
  assert.equal(g.calls.strokes.filter(s => s.w === 2.2).length, 4);
  assert.ok(g.calls.strokes.filter(s => s.w === 1).length >= 12);
  assert.ok(g.calls.arcs.length > 8);
});
test('καμία επιφάνεια-υποκατάσταστο στον καμβά· μόνο λεπίδες/ακμή/αρχή', () => {
  const s = surf();
  const g = ctx();
  laserFrame2(g, 400, 600, 0.5, '#ff00ff', s);
  assert.equal(s.ctx.calls.fills.length, 0);
  assert.ok(g.calls.fills.some(f => f.style === '#060309'));
  const centerArcs = g.calls.arcs.filter(([x, y]) => Math.hypot(x - 200, y - 300) < 10);
  assert.ok(centerArcs.length <= 2 && centerArcs.every(a => a[2] <= 6));
});
