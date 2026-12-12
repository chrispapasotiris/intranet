import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laserFrame2 } from '../ui/core/laser.js';
const ctx = () => {
  const calls = { strokes: [], arcs: [], moves: [], clips: [], fills: [] };
  return {
    calls, lineCap: '', lineWidth: 0, globalAlpha: 1, strokeStyle: '', fillStyle: '', shadowBlur: 0, shadowColor: '',
    clearRect() {}, save() {}, restore() {}, beginPath() {}, rect() {}, moveTo(x, y) { calls.moves.push([x, y]); }, lineTo(x, y) { calls.moves.push([x, y]); }, closePath() {},
    stroke() { calls.strokes.push({ w: this.lineWidth, style: this.strokeStyle }); },
    fill(rule) { calls.fills.push({ rule, style: this.fillStyle, alpha: this.globalAlpha }); }, clip(rule) { calls.clips.push(rule); },
    arc(x, y, r) { calls.arcs.push([x, y, r]); }, drawImage() {}, setTransform() {},
    createRadialGradient() { return { addColorStop() {} }; },
    createLinearGradient() { return { addColorStop() {} }; },
  };
};
const surf = () => ({ canvas: {}, ctx: ctx(), drawn: 0, drawnRings: 0, drawnEdges: 0, u2: 0 });
const S = 'rgb(30,10,32)';
test('ισόπλευρο οκτάγωνο περιέχει το πλαίσιο αρχικά· ψαλίδισμα στο ορθογώνιο· μόνο συρρίκνωση', () => {
  const r0 = laserFrame2(ctx(), 400, 600, 0.18, '#ff00ff', surf(), S);
  const sides = r0.holeLocal.map((pt, i) => { const q = r0.holeLocal[(i + 1) % 8]; return Math.hypot(q[0] - pt[0], q[1] - pt[1]); });
  assert.ok(Math.max(...sides) - Math.min(...sides) < 1e-6);
  assert.equal(r0.holeArea, 400 * 600);
  const a = laserFrame2(ctx(), 400, 600, 0.4, '#ff00ff', surf(), S);
  const b = laserFrame2(ctx(), 400, 600, 0.7, '#ff00ff', surf(), S);
  const c = laserFrame2(ctx(), 400, 600, 1.0, '#ff00ff', surf(), S);
  assert.ok(r0.holeArea > a.holeArea && a.holeArea > b.holeArea && b.holeArea > 0);
  assert.equal(b.holePoly.length, 8);
  assert.equal(c.holeArea, 0);
  assert.equal(c.closed, true);
});
test('η σχεδιασμένη επιφάνεια είναι αδιαφανής· ξεκινά από τις γωνίες/πλευρές προς τα μέσα', () => {
  const s = surf();
  laserFrame2(ctx(), 400, 600, 0.5, '#ff00ff', s, S);
  const band = s.ctx.calls.fills.find(f => f.rule === 'evenodd');
  assert.ok(band);
  assert.equal(band.style, S);
  assert.equal(band.alpha, 1);
  assert.ok(s.ctx.calls.clips.includes(undefined) || s.ctx.calls.clips.length >= 2);
});
test('τέσσερις προβολείς βάθους· μία μόνο σημειακή αρχή στο κέντρο', () => {
  const one = ctx();
  laserFrame2(one, 400, 600, 0.6, '#ff00ff', surf(), S);
  assert.equal(one.calls.strokes.filter(s => s.w === 10).length, 4);
  assert.equal(one.calls.strokes.filter(s => s.w === 4).length, 4);
  const centerArcs = one.calls.arcs.filter(([x, y]) => Math.hypot(x - 200, y - 300) < 10);
  assert.ok(centerArcs.length <= 2 && centerArcs.every(a => a[2] <= 6));
});
