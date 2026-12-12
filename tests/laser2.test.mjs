import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laserFrame2 } from '../ui/core/laser.js';
const ctx = () => {
  const calls = { strokes: [], arcs: [], moves: [], clips: 0, fills: [] };
  return {
    calls, lineCap: '', lineWidth: 0, globalAlpha: 1, strokeStyle: '', fillStyle: '', shadowBlur: 0, shadowColor: '',
    clearRect() {}, save() {}, restore() {}, beginPath() {}, rect() {}, moveTo(x, y) { calls.moves.push([x, y]); }, lineTo(x, y) { calls.moves.push([x, y]); }, closePath() {},
    stroke() { calls.strokes.push({ w: this.lineWidth, style: this.strokeStyle }); },
    fill(rule) { calls.fills.push({ rule, style: this.fillStyle, alpha: this.globalAlpha }); }, clip() { calls.clips++; },
    arc(x, y, r) { calls.arcs.push([x, y, r]); }, drawImage() {}, setTransform() {},
    createRadialGradient() { return { addColorStop() {} }; },
    createLinearGradient() { return { addColorStop() {} }; },
  };
};
const surf = () => ({ canvas: {}, ctx: ctx(), drawn: 0, drawnRings: 0, drawnEdges: 0, u2: 0 });
test('πραγματικό οκτάγωνο από το πρώτο καρέ· κορυφές κοντά στις γωνίες· άνοιγμα μόνο συρρικνώνεται', () => {
  const g0 = ctx(), s0 = surf();
  const r0 = laserFrame2(g0, 400, 600, 0.18, '#ff00ff', s0, 'rgb(30,10,32)');
  assert.equal(r0.holeLocal.length, 8);
  assert.ok(r0.holeArea < 400 * 600 && r0.holeArea > 0.5 * 400 * 600);
  const near = (p, c) => Math.hypot(p[0] - c[0], p[1] - c[1]) < 140;
  assert.ok(near(r0.tipsLocal[0], [0, 0]) && near(r0.tipsLocal[1], [400, 0]) && near(r0.tipsLocal[2], [400, 600]) && near(r0.tipsLocal[3], [0, 600]));
  const a = laserFrame2(ctx(), 400, 600, 0.4, '#ff00ff', surf(), 'rgb(30,10,32)');
  const b = laserFrame2(ctx(), 400, 600, 0.7, '#ff00ff', surf(), 'rgb(30,10,32)');
  const c = laserFrame2(ctx(), 400, 600, 1.0, '#ff00ff', surf(), 'rgb(30,10,32)');
  assert.ok(r0.holeArea > a.holeArea && a.holeArea > b.holeArea && b.holeArea > 0);
  assert.equal(c.holeArea, 0);
  assert.equal(c.closed, true);
});
test('η επιφάνεια που σχεδιάζεται είναι ΑΔΙΑΦΑΝΗΣ (ίδια με του hull), όχι διαφανές πεδίο', () => {
  const s = surf();
  laserFrame2(ctx(), 400, 600, 0.4, '#ff00ff', s, 'rgb(30,10,32)');
  const band = s.ctx.calls.fills.find(f => f.rule === 'evenodd');
  assert.ok(band);
  assert.equal(band.style, 'rgb(30,10,32)');
  assert.equal(band.alpha, 1);
});
test('τέσσερις προβολείς με κλιμάκωση βάθους· ένα μόνο σημείο-αρχή στο κέντρο', () => {
  const one = ctx();
  laserFrame2(one, 400, 600, 0.6, '#ff00ff', surf(), 'rgb(30,10,32)');
  assert.equal(one.calls.strokes.filter(s => s.w === 10).length, 4);
  assert.equal(one.calls.strokes.filter(s => s.w === 4).length, 4);
  const centerArcs = one.calls.arcs.filter(([x, y]) => Math.hypot(x - 200, y - 300) < 10);
  assert.ok(centerArcs.length <= 2 && centerArcs.every(a => a[2] <= 6));
});
