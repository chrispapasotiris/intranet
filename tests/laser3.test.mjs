import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laserFrame3, staircaseClip } from '../ui/core/laser.js';
const ctx = () => {
  const calls = { strokes: [], fills: [], arcs: 0 };
  return {
    calls, lineCap: '', lineWidth: 0, globalAlpha: 1, strokeStyle: '', fillStyle: '', shadowBlur: 0, shadowColor: '',
    clearRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, rect() {}, save() {}, restore() {}, clip() {},
    stroke() { calls.strokes.push({ w: this.lineWidth, style: this.strokeStyle }); },
    fill() { calls.fills.push(this.fillStyle); }, fillRect() { calls.fills.push(this.fillStyle); },
    arc() { calls.arcs++; }, drawImage() {}, setTransform() {}, quadraticCurveTo() {},
    createRadialGradient() { return { addColorStop() {} }; },
    createLinearGradient() { return { addColorStop() {} }; },
  };
};
test('stagger 1/3: μία ακτίνα αρχικά, δύο στο 1/3+, τρεις σταθερά μετά', () => {
  const N = 24, S = 3 / (N + 2);
  const a = laserFrame3(ctx(), 400, 600, S * 0.2, '#ff00ff');
  const b = laserFrame3(ctx(), 400, 600, S * 0.5, '#ff00ff');
  const c = laserFrame3(ctx(), 400, 600, S * 1.2, '#ff00ff');
  assert.equal(a.beams, 1);
  assert.equal(b.beams, 2);
  assert.equal(c.beams, 3);
});
test('οι ζώνες γεμίζουν διαδοχικά πάνω→κάτω· τα πλάτη είναι μονοτονικά μη αύξοντα', () => {
  const r = laserFrame3(ctx(), 400, 600, 0.4, '#ff00ff');
  for (let i = 1; i < r.widths.length; i++) assert.ok(r.widths[i] <= r.widths[i - 1] + 1e-9);
  assert.ok(r.widths[0] > 0);
  const end = laserFrame3(ctx(), 400, 600, 1, '#ff00ff');
  assert.ok(end.widths.every(x => x === 1));
  assert.equal(end.done, true);
  assert.equal(end.beams, 0);
});
test('το σκαλοπάτι είναι έγκυρο polygon clip που καλύπτει όλο το πλαίσιο στο τέλος', () => {
  const mid = laserFrame3(ctx(), 400, 600, 0.4, '#ff00ff');
  assert.ok(mid.clip.startsWith('polygon('));
  const end = laserFrame3(ctx(), 400, 600, 1, '#ff00ff');
  assert.ok(end.clip.includes('400.0px 0.0px'));
  assert.ok(end.clip.includes('400.0px 600.0px'));
  assert.equal(staircaseClip([1, 1], 100, 50), 'polygon(0.0px 0.0px,100.0px 0.0px,100.0px 25.0px,100.0px 25.0px,100.0px 50.0px,0.0px 50.0px)');
});
test('κάθε ακτίνα πυροδοτεί αριστερά→δεξιά με ion γλώσσα', () => {
  const g = ctx();
  laserFrame3(g, 400, 600, 0.4, '#ff00ff');
  assert.ok(g.calls.strokes.some(s => s.w === 10));
  assert.ok(g.calls.strokes.some(s => s.w === 2.2 && s.style === '#ffffff'));
  assert.ok(g.calls.fills.length >= 3);
  const r = laserFrame3(ctx(), 400, 600, 0.4, '#ff00ff');
  assert.ok(r.beamsDetail.length === 3);
  for (const bm of r.beamsDetail) assert.ok(bm.tail < bm.x);
  for (const bm of r.beamsDetail) { assert.equal(bm.ox, 0); assert.equal(bm.oy, bm.hy); }
});
