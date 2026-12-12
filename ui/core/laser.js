import { hexRgb, rgbaStr } from './color.js';
// Πλάσμα-λέιζερ: δύο ακτίνες αναδύονται από το βάθος, στραμμένες στις πάνω γωνίες και
// περιστρεφόμενες προς τις κάτω· κάθε οριζόντιο pixel row του πλαισίου ανάβει ζωντανά
// ανάμεσά τους, συσσωρευμένο σε επιφάνεια-καμβά ώστε να μην ξανασχεδιάζεται.
export const proj = (f, z) => f / (f - z);
function row(g, w, i, h, color) {
  g.strokeStyle = color;
  g.globalAlpha = 0.08 + 0.10 * (i / h) + (i % 4 === 0 ? 0.07 : 0);
  g.lineWidth = 1;
  g.beginPath(); g.moveTo(0, i + 0.5); g.lineTo(w, i + 0.5); g.stroke();
  g.globalAlpha = 1;
}
export function laserFrame(g, w, h, t, color, surf) {
  const depth = Math.min(1, t / 0.505);
  const s = proj(900, -1200 * (1 - depth));
  const sweep = Math.max(0, Math.min(1, (t - 0.505) / 0.495));
  const se = sweep * sweep * (3 - 2 * sweep);
  const cx = w / 2, cy = h / 2;
  const px = x => cx + (x - cx) * s;
  const py = y => cy + (y - cy) * s;
  const y = h * se;
  const rows = Math.floor(y);
  g.clearRect(0, 0, w, h);
  if (surf) {
    for (let i = surf.drawn; i <= rows; i++) row(surf.ctx, w, i, h, color);
    surf.drawn = rows + 1;
    g.drawImage(surf.canvas, 0, 0, w, h);
  } else {
    for (let i = 0; i <= rows; i += 3) row(g, w, i, h, color);
  }
  g.lineCap = 'round';
  const ex = px(cx), ey = py(cy);
  const beam = (x2, y2) => {
    const X = px(x2), Y = py(y2);
    g.shadowColor = color; g.shadowBlur = 20;
    g.strokeStyle = color; g.globalAlpha = 0.35; g.lineWidth = 9;
    g.beginPath(); g.moveTo(ex, ey); g.lineTo(X, Y); g.stroke();
    g.globalAlpha = 0.92; g.lineWidth = 3.5; g.shadowBlur = 10;
    g.beginPath(); g.moveTo(ex, ey); g.lineTo(X, Y); g.stroke();
    g.shadowBlur = 0; g.globalAlpha = 1; g.strokeStyle = '#ffffff'; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(ex, ey); g.lineTo(X, Y); g.stroke();
    g.fillStyle = '#ffffff'; g.shadowColor = color; g.shadowBlur = 14;
    g.beginPath(); g.arc(X, Y, 2.6, 0, Math.PI * 2); g.fill();
    g.shadowBlur = 0;
  };
  beam(0, y); beam(w, y);
  const r = 10 * s + 4;
  const grad = g.createRadialGradient(ex, ey, 0, ex, ey, r * 3);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.25, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.beginPath(); g.arc(ex, ey, r * 3, 0, Math.PI * 2); g.fill();
  return { y, s, se, done: t >= 1 };
}
export function mountLaser(canvas, color, dur, onDone, onProgress, mode = '1', surface = null) {
  if (typeof CanvasRenderingContext2D === 'undefined') return () => {};
  let g = null;
  try { g = canvas.getContext('2d'); } catch { g = null; }
  if (!g) return () => {};
  const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
  const r0 = canvas.getBoundingClientRect();
  const W = Math.max(1, Math.round(r0.width)), H = Math.max(1, Math.round(r0.height));
  canvas.width = W * dpr; canvas.height = H * dpr;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sc = document.createElement('canvas');
  sc.width = W * dpr; sc.height = H * dpr;
  const sg = sc.getContext('2d');
  sg.setTransform(dpr, 0, 0, dpr, 0, 0);
  const surf = { canvas: sc, ctx: sg, drawn: 0, drawnRings: 0, drawnEdges: 0, u2: 0 };
  const t0 = performance.now();
  let raf = 0;
  const step = now => {
    const t = Math.min(1, (now - t0) / dur);
    const st = mode === '2' ? laserFrame2(g, W, H, t, color, surf, surface) : laserFrame(g, W, H, t, color, surf);
    if (onProgress) onProgress(st.se, st.closed, st.holePoly);
    if (t < 1) raf = requestAnimationFrame(step);
    else { canvas.classList.add('pj-done'); if (onDone) onDone(); }
  };
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
}
export function laserFrame2(g, w, h, t, color, surf, surface) {
  const depth = Math.min(1, t / 0.18);
  const es = proj(700, -1600 * (1 - depth));
  const p = Math.max(0, Math.min(1, (t - 0.18) / 0.72));
  const pe = p * p * (3 - 2 * p);
  const cx = w / 2, cy = h / 2;
  const TILT = 0.55, F = 700, D = 2200;
  const P3 = (pt, z) => {
    const y = pt[1] - cy;
    const zz = y * Math.sin(TILT) + (z || 0);
    const sc = F / (F - zz);
    return [cx + (pt[0] - cx) * sc, cy + y * Math.cos(TILT) * sc];
  };
  const oct = (R, rot) => {
    const pts = [];
    for (let i = 0; i < 8; i++) {
      const a = rot + i * Math.PI / 4;
      pts.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R]);
    }
    return pts;
  };
  const R0 = (Math.hypot(w, h) / 2) / Math.cos(Math.PI / 8) * 1.15;
  const phi = pe * 1.6;
  const holeLocal = oct(R0 * (1 - pe), phi);
  const inner = holeLocal.map(pt => P3(pt, 0));
  const clipRect = pts => {
    let out = pts;
    const edges = [
      { inside: q => q[0] >= 0, cross: (a, b) => [0, a[1] + (b[1] - a[1]) * ((0 - a[0]) / (b[0] - a[0]))] },
      { inside: q => q[0] <= w, cross: (a, b) => [w, a[1] + (b[1] - a[1]) * ((w - a[0]) / (b[0] - a[0]))] },
      { inside: q => q[1] >= 0, cross: (a, b) => [a[0] + (b[0] - a[0]) * ((0 - a[1]) / (b[1] - a[1])), 0] },
      { inside: q => q[1] <= h, cross: (a, b) => [a[0] + (b[0] - a[0]) * ((h - a[1]) / (b[1] - a[1])), h] },
    ];
    for (const e of edges) {
      const inp = out; out = [];
      for (let i = 0; i < inp.length; i++) {
        const cur = inp[i], prev = inp[(i + inp.length - 1) % inp.length];
        const ci = e.inside(cur), pi = e.inside(prev);
        if (ci) { if (!pi) out.push(e.cross(prev, cur)); out.push(cur); }
        else if (pi) out.push(e.cross(prev, cur));
      }
      if (!out.length) break;
    }
    return out;
  };
  const polyArea = pts => {
    let a = 0;
    for (let i = 0; i < pts.length; i++) {
      const p1 = pts[i], p2 = pts[(i + 1) % pts.length];
      a += p1[0] * p2[1] - p2[0] * p1[1];
    }
    return Math.abs(a) / 2;
  };
  const visible = clipRect(inner);
  const tips = [0, 2, 4, 6].map(i => inner[i]);
  const origin = P3([cx, cy], -D * (2 - es));
  const rgb = hexRgb(color);
  const u0 = surf ? (surf.u2 || 0) : 0;
  if (surf && (pe > u0 || !surf.started)) {
    surf.started = true;
    const sg = surf.ctx;
    const outer = u0 === 0 ? [[0, 0], [w, 0], [w, h], [0, h]] : (surf.prevInner || inner);
    sg.save();
    sg.beginPath(); sg.rect(0, 0, w, h); sg.clip();
    sg.beginPath();
    outer.forEach((pt, i) => i ? sg.lineTo(pt[0], pt[1]) : sg.moveTo(pt[0], pt[1]));
    sg.closePath();
    inner.forEach((pt, i) => i ? sg.lineTo(pt[0], pt[1]) : sg.moveTo(pt[0], pt[1]));
    sg.closePath();
    sg.fillStyle = surface || color; sg.globalAlpha = 1; sg.fill('evenodd');
    sg.clip('evenodd');
    sg.globalAlpha = 0.08; sg.strokeStyle = color; sg.lineWidth = 1;
    for (let y = 0; y < h; y += 3) { sg.beginPath(); sg.moveTo(0, y + 0.5); sg.lineTo(w, y + 0.5); sg.stroke(); }
    sg.globalAlpha = 0.05;
    for (let i = 0; i <= 8; i++) { sg.beginPath(); sg.moveTo(origin[0], origin[1]); sg.lineTo(w * i / 8, 0); sg.stroke(); }
    sg.restore(); sg.globalAlpha = 1;
    surf.u2 = pe; surf.prevInner = inner; surf.drawnEdges = pe >= 1 ? 8 : 0;
  }
  g.clearRect(0, 0, w, h);
  if (surf) g.drawImage(surf.canvas, 0, 0, w, h);
  g.save();
  g.beginPath(); g.rect(0, 0, w, h); g.clip();
  g.lineCap = 'round';
  g.strokeStyle = color; g.lineWidth = 5; g.shadowColor = color; g.shadowBlur = 16; g.globalAlpha = 0.5;
  g.beginPath(); inner.forEach((pt, i) => i ? g.lineTo(pt[0], pt[1]) : g.moveTo(pt[0], pt[1])); g.closePath(); g.stroke();
  g.strokeStyle = '#ffffff'; g.lineWidth = 1.3; g.shadowBlur = 0; g.globalAlpha = 0.95;
  g.beginPath(); inner.forEach((pt, i) => i ? g.lineTo(pt[0], pt[1]) : g.moveTo(pt[0], pt[1])); g.closePath(); g.stroke();
  for (let i = 0; i < 4; i++) {
    const a = tips[i];
    const grad = g.createLinearGradient(origin[0], origin[1], a[0], a[1]);
    grad.addColorStop(0, rgbaStr(rgb, 0.10));
    grad.addColorStop(0.45, rgbaStr(rgb, 0.55));
    grad.addColorStop(1, rgbaStr(rgb, 0.95));
    g.strokeStyle = color; g.globalAlpha = 0.30; g.lineWidth = 10; g.shadowColor = color; g.shadowBlur = 20;
    g.beginPath(); g.moveTo(origin[0], origin[1]); g.lineTo(a[0], a[1]); g.stroke();
    g.strokeStyle = grad; g.globalAlpha = 1; g.lineWidth = 4; g.shadowBlur = 10;
    g.beginPath(); g.moveTo(origin[0], origin[1]); g.lineTo(a[0], a[1]); g.stroke();
    const mx = origin[0] + (a[0] - origin[0]) * 0.35, my = origin[1] + (a[1] - origin[1]) * 0.35;
    g.strokeStyle = '#ffffff'; g.globalAlpha = 0.9; g.lineWidth = 1.6; g.shadowBlur = 0;
    g.beginPath(); g.moveTo(mx, my); g.lineTo(a[0], a[1]); g.stroke();
    g.fillStyle = '#ffffff'; g.shadowColor = color; g.shadowBlur = 12;
    g.beginPath(); g.arc(a[0], a[1], 2.6, 0, Math.PI * 2); g.fill();
    g.shadowBlur = 0;
  }
  const or = 3 * es + 1;
  g.fillStyle = color; g.shadowColor = color; g.shadowBlur = 14;
  g.beginPath(); g.arc(origin[0], origin[1], or, 0, Math.PI * 2); g.fill();
  g.shadowBlur = 0; g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(origin[0], origin[1], or * 0.45, 0, Math.PI * 2); g.fill();
  g.restore();
  g.globalAlpha = 1;
  return { se: pe, closed: pe >= 1, holeArea: polyArea(visible), holePoly: visible, holeLocal, tipsLocal: [0, 2, 4, 6].map(i => holeLocal[i]), done: t >= 1 };
}
