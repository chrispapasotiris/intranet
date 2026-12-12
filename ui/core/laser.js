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
export function mountLaser(canvas, color, dur, onDone, onProgress, mode = '1') {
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
  const surf = { canvas: sc, ctx: sg, drawn: 0 };
  const t0 = performance.now();
  let raf = 0;
  const step = now => {
    const t = Math.min(1, (now - t0) / dur);
    const st = mode === '2' ? laserFrame2(g, W, H, t, color, surf) : laserFrame(g, W, H, t, color, surf);
    if (onProgress) onProgress(st.se);
    if (t < 1) raf = requestAnimationFrame(step);
    else { canvas.classList.add('pj-done'); if (onDone) onDone(); }
  };
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
}
export function octagon(cx, cy, rx, ry, rot) {
  const pts = [];
  for (let i = 0; i < 8; i++) {
    const a = rot + Math.PI / 8 + i * Math.PI / 4;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return pts;
}
function polyPoint(pts, f) {
  const n = pts.length;
  const x = f * n;
  const i = Math.floor(x) % n;
  const j = (i + 1) % n;
  const t = x - Math.floor(x);
  return [pts[i][0] + (pts[j][0] - pts[i][0]) * t, pts[i][1] + (pts[j][1] - pts[i][1]) * t];
}
function strokePoly(g, pts, close) {
  g.beginPath();
  pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
  if (close) g.closePath();
  g.stroke();
}
export function laserFrame2(g, w, h, t, color, surf) {
  const depth = Math.min(1, t / 0.35);
  const s = proj(900, -1200 * (1 - depth));
  const p = Math.max(0, Math.min(1, (t - 0.35) / 0.6));
  const pe = p * p * (3 - 2 * p);
  const cx = w / 2, cy = h / 2;
  const R = 5;
  const ring = k => {
    const sc = 1.12 - 1.07 * (k / (R - 1));
    return octagon(cx, cy, (w / 2) * sc * s, (h / 2) * sc * s, k * 0.1);
  };
  g.clearRect(0, 0, w, h);
  const idx = Math.min(R - 1, Math.floor(pe * R));
  const f = pe * R - idx;
  if (surf) {
    while (surf.drawnRings < idx) {
      const pts = ring(surf.drawnRings);
      surf.ctx.strokeStyle = color; surf.ctx.globalAlpha = 0.30; surf.ctx.lineWidth = 2; surf.ctx.shadowColor = color; surf.ctx.shadowBlur = 10;
      strokePoly(surf.ctx, pts, true);
      surf.ctx.shadowBlur = 0; surf.ctx.globalAlpha = 1;
      surf.drawnRings++;
    }
    g.drawImage(surf.canvas, 0, 0, w, h);
  }
  const cur = ring(idx);
  const edges = Math.floor(f * 8);
  const part = f * 8 - edges;
  g.strokeStyle = color; g.lineWidth = 2.5; g.shadowColor = color; g.shadowBlur = 12; g.globalAlpha = 0.9;
  g.beginPath();
  g.moveTo(cur[0][0], cur[0][1]);
  for (let i = 1; i <= edges; i++) g.lineTo(cur[i % 8][0], cur[i % 8][1]);
  if (part > 0) { const tip = polyPoint(cur, f); g.lineTo(tip[0], tip[1]); }
  g.stroke();
  g.shadowBlur = 0; g.globalAlpha = 1;
  const piv = [[-14, -14], [w + 14, -14], [w + 14, h + 14], [-14, h + 14]];
  g.lineCap = 'round';
  for (let q = 0; q < 4; q++) {
    const tip = polyPoint(cur, (f + q / 4) % 1);
    const X = cx + (piv[q][0] - cx) * s, Y = cy + (piv[q][1] - cy) * s;
    g.strokeStyle = color; g.globalAlpha = 0.35; g.lineWidth = 8; g.shadowColor = color; g.shadowBlur = 18;
    g.beginPath(); g.moveTo(X, Y); g.lineTo(tip[0], tip[1]); g.stroke();
    g.globalAlpha = 0.92; g.lineWidth = 3; g.shadowBlur = 8;
    g.beginPath(); g.moveTo(X, Y); g.lineTo(tip[0], tip[1]); g.stroke();
    g.strokeStyle = '#fff'; g.globalAlpha = 1; g.lineWidth = 1.2; g.shadowBlur = 0;
    g.beginPath(); g.moveTo(X, Y); g.lineTo(tip[0], tip[1]); g.stroke();
    g.fillStyle = '#fff'; g.shadowColor = color; g.shadowBlur = 12;
    g.beginPath(); g.arc(tip[0], tip[1], 2.4, 0, Math.PI * 2); g.fill();
    g.shadowBlur = 0;
  }
  const r = 9 * s + 3;
  const grad = g.createRadialGradient(cx, cy, 0, cx, cy, r * 3);
  grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.25, color); grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad; g.beginPath(); g.arc(cx, cy, r * 3, 0, Math.PI * 2); g.fill();
  return { se: pe, done: t >= 1 };
}
