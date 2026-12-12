// Υπολειπόμενη εκκένωση τύπου ephemera: διακριτά διακλαδιζόμενα νήματα σε όλη την επιφάνεια,
// με staggered κύκλο ζωής, crawl και τρεμόπαισμα — όχι ένας κεραυνός, όχι κομφετί.
export function electricField(r, col, dur, env) {
  const E = env || { document, performance, requestAnimationFrame: fn => window.requestAnimationFrame(fn) };
  const cv = E.document.createElement('canvas');
  cv.className = 'fx-canvas';
  cv.style.cssText = 'position:fixed;left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px;z-index:130;pointer-events:none';
  E.document.body.appendChild(cv);
  const g = cv.getContext ? cv.getContext('2d') : null;
  if (!g) { cv.remove(); return; }
  const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
  cv.width = Math.max(1, Math.round(r.width * dpr));
  cv.height = Math.max(1, Math.round(r.height * dpr));
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const fils = [];
  const cols = 4, rows = 3;
  for (let iy = 0; iy < rows; iy++) for (let ix = 0; ix < cols; ix++) {
    const ax = (ix + 0.5) / cols * r.width + (Math.random() - 0.5) * 30;
    const ay = (iy + 0.5) / rows * r.height + (Math.random() - 0.5) * 24;
    const pts = [[ax, ay]];
    let x = ax, y = ay, a = Math.random() * Math.PI * 2;
    const n = 5 + Math.floor(Math.random() * 4);
    for (let k = 0; k < n; k++) { a += (Math.random() - 0.5) * 1.1; const L = 14 + Math.random() * 22; x += Math.cos(a) * L; y += Math.sin(a) * L; pts.push([x, y]); }
    const branches = [];
    if (Math.random() < 0.7) {
      const at = 1 + Math.floor(Math.random() * (pts.length - 2));
      const bp = [[pts[at][0], pts[at][1]]];
      let bx = pts[at][0], by = pts[at][1], ba = a + (Math.random() < 0.5 ? 1 : -1) * (0.7 + Math.random());
      for (let k = 0; k < 3; k++) { bx += Math.cos(ba) * (10 + Math.random() * 14); by += Math.sin(ba) * (10 + Math.random() * 14); bp.push([bx, by]); }
      branches.push(bp);
    }
    fils.push({ pts, branches, born: Math.random() * 0.55, life: 0.35 + Math.random() * 0.3, phase: Math.random() * 6.28 });
  }
  console.info('FX electric filaments', fils.length);
  const t0 = E.performance.now();
  const step = now => {
    const t = (now - t0) / dur;
    if (t >= 1) { cv.remove(); return; }
    g.clearRect(0, 0, r.width, r.height);
    g.lineCap = 'round';
    const jit = () => (Math.random() - 0.5) * 2.4;
    for (const f of fils) {
      const lt = (t - f.born) / f.life;
      if (lt < 0 || lt > 1) continue;
      const env2 = lt < 0.2 ? lt / 0.2 : lt > 0.7 ? (1 - lt) / 0.3 : 1;
      const flick = 0.6 + 0.4 * Math.abs(Math.sin(now / 110 + f.phase));
      const al = env2 * flick;
      g.strokeStyle = col; g.globalAlpha = al * 0.65; g.lineWidth = 4; g.shadowColor = col; g.shadowBlur = 18;
      g.beginPath(); f.pts.forEach((q, i) => i ? g.lineTo(q[0] + jit(), q[1] + jit()) : g.moveTo(q[0] + jit(), q[1] + jit())); g.stroke();
      g.strokeStyle = '#ffffff'; g.globalAlpha = al * 0.95; g.lineWidth = 1.6; g.shadowBlur = 0; g.stroke();
      for (const br of f.branches) {
        g.strokeStyle = col; g.globalAlpha = al * 0.55; g.lineWidth = 2; g.shadowColor = col; g.shadowBlur = 12;
        g.beginPath(); br.forEach((q, i) => i ? g.lineTo(q[0] + jit(), q[1] + jit()) : g.moveTo(q[0] + jit(), q[1] + jit())); g.stroke();
      }
    }
    g.globalAlpha = 1;
    E.requestAnimationFrame(step);
  };
  E.requestAnimationFrame(step);
}
