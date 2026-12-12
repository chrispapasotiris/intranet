import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laserFrame2 } from '../ui/core/laser.js';
const ctx = () => {
  const calls = { strokes: [], fills: [], clips: [], arcs: 0, moves: [] };
  return {
    calls, lineCap: '', lineWidth: 0, globalAlpha: 1, strokeStyle: '', fillStyle: '', shadowBlur: 0, shadowColor: '',
    clearRect() {}, save() {}, restore() {}, beginPath() {}, moveTo(x, y) { calls.moves.push([x, y]); }, lineTo() {}, closePath() {},
    stroke() { calls.strokes.push({ w: this.lineWidth, style: this.strokeStyle }); },
    fill(rule) { calls.fills.push(rule); }, clip(rule) { calls.clips.push(rule); },
    arc() { calls.arcs++; }, drawImage() {}, setTransform() {},
    createRadialGradient() { return { addColorStop() {} }; },
  };
};
const surf = () => ({ canvas: {}, ctx: ctx(), drawn: 0, drawnRings: 0, drawnEdges: 0, u2: 0 });
test('οι κεφαλές ξεκινούν στις γωνίες· το κενό κέντρο συρρικνώνεται και κλείνει', () => {
  const s0 = surf(), g0 = ctx();
  laserFrame2(g0, 400, 600, 0.2, '#ff00ff', s0);
  for (const c of [[0, 0], [400, 0], [400, 600], [0, 600]])
    assert.ok(g0.calls.moves.some(m => m[0] === c[0] && m[1] === c[1]), 'κεφαλή στη γωνία ' + c);
  const sa = surf(), sb = surf(), sc = surf();
  const ra = laserFrame2(ctx(), 400, 600, 0.4, '#ff00ff', sa);
  const rb = laserFrame2(ctx(), 400, 600, 0.7, '#ff00ff', sb);
  const rc = laserFrame2(ctx(), 400, 600, 1.0, '#ff00ff', sc);
  assert.ok(ra.holeArea > rb.holeArea && rb.holeArea > 0);
  assert.equal(rc.holeArea, 0);
  assert.equal(rc.closed, true);
});
test('το πλαίσιο συσσωρεύεται πίσω από τις κεφαλές (ζώνες evenodd στον offscreen καμβά)', () => {
  const s = surf();
  laserFrame2(ctx(), 400, 600, 0.4, '#ff00ff', s);
  const f1 = s.ctx.calls.fills.length;
  laserFrame2(ctx(), 400, 600, 0.7, '#ff00ff', s);
  assert.ok(s.ctx.calls.fills.length > f1);
  assert.ok(s.ctx.calls.fills.includes('evenodd'));
  assert.ok(s.ctx.calls.clips.includes('evenodd'));
  assert.ok(s.u2 > 0);
});
test('τέσσερα λέιζερ γερμένα προς το κέντρο ανά καρέ, λευκός πυρήνας', () => {
  const one = ctx();
  laserFrame2(one, 400, 600, 0.6, '#ff00ff', surf());
  assert.equal(one.calls.strokes.filter(s => s.w === 8).length, 4);
  assert.ok(one.calls.strokes.some(s => s.style === '#ffffff'));
});
