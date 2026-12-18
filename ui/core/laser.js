import { hexRgb, rgbaStr, rgbStr, mixRgb } from './color.js';
// Πλάσμα-λέιζερ: δύο ακτίνες αναδύονται από το βάθος, στραμμένες στις πάνω γωνίες και
// περιστρεφόμενες προς τις κάτω· κάθε οριζόντιο pixel row του πλαισίου ανάβει ζωντανά
// ανάμεσά τους, συσσωρευμένο σε επιφάνεια-καμβά ώστε να μην ξανασχεδιάζεται.
function ionBeam(g, a, b, rgb, time, seed, power) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const L = Math.hypot(dx, dy) || 1;
  const px = -dy / L, py = dx / L;
  g.lineCap = 'round';
  g.strokeStyle = rgbaStr(rgb, 0.30); g.lineWidth = 10; g.shadowColor = rgbaStr(rgb, 0.9); g.shadowBlur = 22;
  g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
  const n = 12;
  const path = (amp, from) => {
    g.beginPath();
    for (let i = 0; i <= n; i++) {
      const u = from + (1 - from) * i / n;
      const j = Math.sin(u * 23 + time * 0.02 + seed * 7) * amp * Math.sin(u * Math.PI);
      const x = a[0] + dx * u + px * j, y = a[1] + dy * u + py * j;
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.stroke();
  };
  g.shadowBlur = 12; g.strokeStyle = rgbaStr(rgb, 0.9); g.lineWidth = 4; path(2.4 * power, 0);
  g.shadowBlur = 0; g.strokeStyle = '#ffffff'; g.lineWidth = 2.2; g.globalAlpha = 0.95; path(1.1 * power, 0.18);
  g.globalAlpha = 1;
  g.lineWidth = 1; g.shadowBlur = 6;
  for (let k = 0; k < 3; k++) {
    const u = 0.3 + 0.2 * k + 0.05 * Math.sin(time * 0.013 + seed + k);
    const x = a[0] + dx * u, y = a[1] + dy * u;
    const sgn = (k % 2 ? 1 : -1);
    const ex = x + px * sgn * (14 + 8 * Math.sin(time * 0.017 + k + seed)) + dx * 0.06;
    const ey = y + py * sgn * (14 + 8 * Math.cos(time * 0.015 + k)) + dy * 0.06;
    g.strokeStyle = rgbaStr(rgb, 0.35);
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + px * sgn * 8 + dx * 0.03, y + py * sgn * 8 + dy * 0.03, ex, ey); g.stroke();
  }
  g.shadowBlur = 0;
  const gr = g.createRadialGradient(b[0], b[1], 0, b[0], b[1], 30 * power);
  gr.addColorStop(0, 'rgba(255,255,255,0.95)');
  gr.addColorStop(0.3, rgbaStr(rgb, 0.55));
  gr.addColorStop(1, rgbaStr(rgb, 0));
  g.fillStyle = gr; g.beginPath(); g.arc(b[0], b[1], 30 * power, 0, Math.PI * 2); g.fill();
  g.strokeStyle = rgbaStr(rgb, 0.8); g.lineWidth = 1;
  for (let k = 0; k < 6; k++) {
    const ang = seed * 3 + k * 1.047 + time * 0.004;
    const r1 = 10 + 8 * ((k * 37 + Math.floor(time / 40)) % 3);
    g.beginPath(); g.moveTo(b[0] + Math.cos(ang) * 4, b[1] + Math.sin(ang) * 4); g.lineTo(b[0] + Math.cos(ang) * r1, b[1] + Math.sin(ang) * r1); g.stroke();
  }
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(b[0], b[1], 2.6, 0, Math.PI * 2); g.fill();
}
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
  const rgb1 = hexRgb(color);
  ionBeam(g, [ex, ey], [px(0), py(y)], rgb1, t * 4000, 1, s);
  ionBeam(g, [ex, ey], [px(w), py(y)], rgb1, t * 4000, 2, s);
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
  const surf = { canvas: sc, ctx: sg, drawn: 0, drawnRings: 0, drawnEdges: 0, u2: 0 };
  const ink = rgbStr(mixRgb(hexRgb(getComputedStyle(document.documentElement).getPropertyValue('--tertiary')) || [0,0,0], hexRgb(getComputedStyle(document.documentElement).getPropertyValue('--bg')) || [0, 0, 0], 0.88));
  const t0 = performance.now();
  let raf = 0;
  const step = now => {
    const t = Math.min(1, (now - t0) / dur);
    const st = mode === '2' ? laserFrame2(g, W, H, t, color, surf, ink) : mode === '3' ? laserFrame3(g, W, H, t, color) : laserFrame(g, W, H, t, color, surf);
    if (onProgress) onProgress(st.se, st.closed || st.done, st.holePoly || st.clip);
    if (t < 1) raf = requestAnimationFrame(step);
    else { canvas.classList.add('pj-done'); if (onDone) onDone(); }
  };
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
}
export function laserFrame2(g, w, h, t, color, surf, ink = '#060309') {
  const depth = Math.min(1, t / 0.18);
  const es = proj(700, -1600 * (1 - depth));
  const p = Math.max(0, Math.min(1, (t - 0.18) / 0.72));
  const pe = p * p * (3 - 2 * p);
  const cx = w / 2, cy = h / 2;
  const TILT = 0.55, F = 700, D = 2200;
  const cosT = Math.cos(TILT), sinT = Math.sin(TILT);
  const Pc = pt => [cx + (pt[0] - cx), cy + (pt[1] - cy) * cosT];
  const Po = (pt, z) => {
    const y = pt[1] - cy;
    const zz = y * sinT + (z || 0);
    const sc = F / (F - zz);
    return [cx + (pt[0] - cx) * sc, cy + y * cosT * sc];
  };
  const oct = (R, rot) => {
    const pts = [];
    for (let i = 0; i < 8; i++) {
      const a = rot + i * Math.PI / 4;
      pts.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R]);
    }
    return pts;
  };
  const R0 = Math.max((h / 2) / cosT, w / 2) / Math.cos(Math.PI / 8) * 1.2;
  const phi = pe * 2.6;
  const k = 1 - pe;
  const holeLocal = oct(R0 * k, phi);
  const inner = holeLocal.map(Pc);
  const dev = (pe <= 0 || pe >= 1) ? 0 : Math.sin(pe * Math.PI);
  const beamLocal = [0, 2, 4, 6].map((vi, i) => {
    const da = dev * (0.16 + 0.06 * ((i * 7) % 3)) * (i % 2 ? 1 : -1);
    const dr = 1 + Math.sin(pe * Math.PI * 2 + i * 1.7) * 0.05 * k;
    const x = (holeLocal[vi][0] - cx) * dr, y = (holeLocal[vi][1] - cy) * dr;
    const c = Math.cos(da), q = Math.sin(da);
    return Pc([cx + x * c - y * q, cy + x * q + y * c]);
  });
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
  const origin = Po([cx, cy], -D * (2 - es));
  const rgb = hexRgb(color);
  if (surf) { surf.u2 = pe; surf.drawnEdges = pe >= 1 ? 8 : 0; }
  g.clearRect(0, 0, w, h);
  g.save();
  g.beginPath();
  inner.forEach((pt, i) => i ? g.lineTo(pt[0], pt[1]) : g.moveTo(pt[0], pt[1]));
  g.closePath();
  g.fillStyle = ink; g.globalAlpha = 1; g.fill();
  g.clip();
  g.globalAlpha = 0.05; g.strokeStyle = color; g.lineWidth = 1;
  for (let y = 0; y < h; y += 4) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(w, y + 0.5); g.stroke(); }
  g.restore();
  g.globalAlpha = 1;
  g.save();
  g.beginPath(); g.rect(0, 0, w, h); g.clip();
  g.lineCap = 'round';
  g.strokeStyle = color; g.lineWidth = 5; g.shadowColor = color; g.shadowBlur = 16; g.globalAlpha = 0.5;
  g.beginPath(); inner.forEach((pt, i) => i ? g.lineTo(pt[0], pt[1]) : g.moveTo(pt[0], pt[1])); g.closePath(); g.stroke();
  g.strokeStyle = '#ffffff'; g.lineWidth = 1.3; g.shadowBlur = 0; g.globalAlpha = 0.95;
  g.beginPath(); inner.forEach((pt, i) => i ? g.lineTo(pt[0], pt[1]) : g.moveTo(pt[0], pt[1])); g.closePath(); g.stroke();
  for (let i = 0; i < 4; i++) {
    ionBeam(g, origin, beamLocal[i], rgb, t * 4000, i, 1);
  }
  const or = 3 * es + 1;
  g.fillStyle = color; g.shadowColor = color; g.shadowBlur = 14;
  g.beginPath(); g.arc(origin[0], origin[1], or, 0, Math.PI * 2); g.fill();
  g.shadowBlur = 0; g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(origin[0], origin[1], or * 0.45, 0, Math.PI * 2); g.fill();
  g.restore();
  g.globalAlpha = 1;
  return { se: pe, closed: pe >= 1, holeArea: polyArea(visible), holePoly: visible, holeLocal, tipsLocal: [0, 2, 4, 6].map(i => holeLocal[i]), dev, done: t >= 1 };
}

export function staircaseClip(widths, w, h) {
  const B = widths.length, hb = h / B;
  const pts = [[0, 0]];
  for (let b = 0; b < B; b++) {
    const x = widths[b] * w;
    pts.push([x, b * hb]);
    pts.push([x, (b + 1) * hb]);
  }
  pts.push([0, h]);
  return 'polygon(' + pts.map(q => q[0].toFixed(1) + 'px ' + q[1].toFixed(1) + 'px').join(',') + ')';
}
export function laserFrame3(g, w, h, t, color) {
  const N = 24;
  const S = 3 / (N + 2);
  const BOLT = 0.22;
  const p = Math.max(0, Math.min(1, t));
  const cx = w / 2, cy = h / 2;
  const cosT = Math.cos(0.5);
  const ceil = y => cy + (y - cy) * cosT;
  const widths = new Array(N).fill(0);
  const beams = [];
  for (let k = 0; k < 3; k++) {
    for (let c = 0; c * 3 + k < N; c++) {
      const b = c * 3 + k;
      const start = c * S + k * S / 3;
      const u = (p - start) / S;
      if (u >= 1) widths[b] = 1;
      else if (u > 0) {
        const tail = Math.max(0, u - BOLT);
        widths[b] = tail;
        beams.push({ b, u, y: (b + 0.5) * h / N, x: u * w, tail: tail * w });
      }
    }
  }
  g.clearRect(0, 0, w, h);
  const rgb = hexRgb(color);
  g.lineCap = 'round';
  const hb = h / N;
  const detail = [];
  for (const bm of beams) {
    const yC = ceil(bm.y), yF = yC;
    if (bm.tail > 0) {
      const grad = g.createLinearGradient(0, bm.y, bm.tail, bm.y);
      grad.addColorStop(0, rgbaStr(rgb, 0.05));
      grad.addColorStop(1, rgbaStr(rgb, 0.20));
      g.fillStyle = grad; g.fillRect(0, bm.b * hb, bm.tail, hb);
    }
    if (bm.u < 0.12) {
      const f = 1 - bm.u / 0.12;
      const mg = g.createRadialGradient(0, yF, 0, 0, yF, 30 * f + 4);
      mg.addColorStop(0, 'rgba(255,255,255,' + (0.9 * f).toFixed(3) + ')');
      mg.addColorStop(0.4, rgbaStr(rgb, 0.5 * f));
      mg.addColorStop(1, rgbaStr(rgb, 0));
      g.fillStyle = mg; g.beginPath(); g.arc(0, yF, 30 * f + 4, 0, Math.PI * 2); g.fill();
    }
    const bl = Math.min(1, bm.u / 0.1);
    const ox = 0, oy = yF;
    const hx = bm.x, hy = yC;
    ionBeam(g, [ox + (hx - ox) * (1 - bl), oy + (hy - oy) * (1 - bl)], [hx, hy], rgb, t * 4000, bm.b, 0.8);
    detail.push({ b: bm.b, u: bm.u, x: bm.x, tail: bm.tail, ox, oy, hx, hy });
  }
  return { se: p, widths, beams: beams.length, beamsDetail: detail, clip: staircaseClip(widths, w, h), done: p >= 1 };
}
