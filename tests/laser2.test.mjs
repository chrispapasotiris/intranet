import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laserFrame2 } from '../ui/core/laser.js';
const ctx = () => {
  const calls = { strokes: [], fills: [], clips: [], arcs: 0, moves: [] };
  return {
    calls, lineCap: '', lineWidth: 0, globalAlpha: 1, strokeStyle: '', fillStyle: '', shadowBlur: 0, shadowColor: '',
    clearRect() {}, save() {}, restore() {}, beginPath() {}, rect() {}, moveTo(x, y) { calls.moves.push([x, y]); }, lineTo() {}, closePath() {},
    stroke() { calls.strokes.push({ w: this.lineWidth, style: this.strokeStyle }); },
    fill(rule) { calls.fills.push(rule); }, clip(rule) { calls.clips.push(rule); },
    arc() { calls.arcs++; }, drawImage() {}, setTransform() {},
    createRadialGradient() { return { addColorStop() {} }; },
  };
};
const surf = () => ({ canvas: {}, ctx: ctx(), drawn: 0, drawnRings: 0, drawnEdges: 0, u2: 0 });
test('το πλαίσιο ξεκινά από τις γωνίες/έξω· το κενό εξάγωνο συρρικνώνεται και κλείνει', () => {
  const s0 = surf(), g0 = ctx();
  laserFrame2(g0, 400, 600, 0.18, '#ff00ff', s0);
  for (const c of [[0, 0], [400, 0], [400, 600], [0, 600]])
    assert.ok(s0.ctx.calls.moves.some(m => m[0] === c[0] && m[1] === c[1]), 'ζώνη από τη γωνία ' + c);
  const ra = laserFrame2(ctx(), 400, 600, 0.4, '#ff00ff', surf());
  const rb = laserFrame2(ctx(), 400, 600, 0.7, '#ff00ff', surf());
  const rc = laserFrame2(ctx(), 400, 600, 1.0, '#ff00ff', surf());
  assert.ok(ra.holeArea > rb.holeArea && rb.holeArea > 0);
  assert.equal(rc.holeArea, 0);
  assert.equal(rc.closed, true);
});
test('έξι συνεργατικές λεπίδες-χορδές ανά καρέ (όχι ακτίνες προς το κέντρο), λευκός πυρήνας', () => {
  const one = ctx();
  laserFrame2(one, 400, 600, 0.6, '#ff00ff', surf());
  assert.equal(one.calls.strokes.filter(s => s.w === 8).length, 6);
  assert.ok(one.calls.strokes.some(s => s.style === '#ffffff'));
  assert.ok(one.calls.clips.length >= 1);
});
test('η επιφάνεια συσσωρεύεται πίσω από τις κεφαλές σε offscreen καμβά', () => {
  const s = surf();
  laserFrame2(ctx(), 400, 600, 0.4, '#ff00ff', s);
  const f1 = s.ctx.calls.fills.length;
  laserFrame2(ctx(), 400, 600, 0.7, '#ff00ff', s);
  assert.ok(s.ctx.calls.fills.length > f1);
  assert.ok(s.ctx.calls.fills.includes('evenodd'));
  assert.ok(s.u2 > 0);
});
