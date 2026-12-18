import { readUsult, embedUslt, toB64, fromB64 } from './core/id3.js';
export function parseLRC(text) {
  if (!text || typeof text !== 'string') return [];
  const out = [];
  const re = /^\[(\d{2}):(\d{2})[.:](\d{2,3})\]/;
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(re);
    if (m) out.push({ time: parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + parseInt(m[3].padEnd(3, '0'), 10) / 1000, text: line.slice(m[0].length).trim() });
    else if (line.trim()) out.push({ time: null, text: line.trim() });
  }
  return out;
}
export function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}
export const CHAMFER = 'polygon(18px 0,calc(100% - 18px) 0,100% 18px,100% calc(100% - 18px),calc(100% - 18px) 100%,18px 100%,0 calc(100% - 18px),0 18px)';
export function lyricsViewHTML(data) {
  if (!data || !data.lyrics || !data.lyrics.length) return '';
  const lines = data.lyrics.map((l, i) => '<div class="lyrics-line"' + (l.time !== null ? ' data-time="' + l.time.toFixed(2) + '"' : '') + ' data-idx="' + i + '"' + (l.time !== null ? ' role="button" tabindex="0"' : '') + '><span class="lyr-txt">' + escapeHtml(l.text) + '</span></div>').join('');
  return '<div class="lyrics-panel"><div class="lyr-hull">' +
    '<div class="lyr-top"><div class="lyr-grip"><svg viewBox="0 0 16 8" width="18" height="9" aria-hidden="true"><polyline points="1,2 8,6.5 15,2"/></svg></div>' +
    '<div class="lyrics-header"><span class="lyrics-title">ΣΤΙΧΟΙ</span></div></div>' +
    '<div class="lyrics-content">' + lines + '</div></div></div>';
}
const plug = () => (typeof window !== 'undefined' && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Importer) || null;
export async function readLyricsAuto(item) {
  if (item && item.lyrics && item.lyrics.trim()) return { source: 'store', raw: item.lyrics, lyrics: parseLRC(item.lyrics) };
  if (item && item.lyricsRemoved === true) return null;
  const p = plug();
  if (p === null || !item || !item.filePath) return null;
  const base = item.filePath.replace(/\.[^.]+$/, '');
  for (const ext of ['.lrc', '.txt']) {
    try {
      const r = await p.readBytes({ path: base + ext });
      const txt = new TextDecoder().decode(fromB64(r.data));
      if (txt.trim()) return { source: ext === '.lrc' ? 'lrc' : 'txt', raw: txt, lyrics: parseLRC(txt) };
    } catch {}
  }
  if (/\.mp3$/i.test(item.filePath) && (item.sizeBytes || 0) < 12000000) {
    try {
      const r = await p.readBytes({ path: item.filePath });
      const txt = readUsult(fromB64(r.data));
      if (txt && txt.trim()) return { source: 'embedded', raw: txt, lyrics: parseLRC(txt) };
    } catch {}
  }
  return null;
}
export async function saveLyricsUnified(item, text, opts = {}) {
  const p = plug();
  if (p === null || !item || !item.filePath) return { mode: 'store', path: item ? item.filePath : '' };
  const base = item.filePath.replace(/\.[^.]+$/, '');
  if (opts.embed !== false && /\.mp3$/i.test(item.filePath)) {
    try {
      const r = await p.readBytes({ path: item.filePath });
      const out = embedUslt(fromB64(r.data), text);
      if (out) {
        await p.writeBytes({ path: item.filePath, data: toB64(out) });
        let sha = null;
        try {
          const d = await crypto.subtle.digest('SHA-256', out);
          sha = [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
        } catch {}
        return { mode: 'embedded', path: item.filePath, audioChanged: true, sha256: sha, sizeBytes: out.length };
      }
    } catch {}
  }
  try {
    const path = base + '.lrc';
    await p.writeBytes({ path, data: toB64(new TextEncoder().encode(text)) });
    return { mode: 'sidecar', path, audioChanged: false };
  } catch { return { mode: 'store', path: item.filePath, audioChanged: false }; }
}
export async function removeLyrics(item) {
  const p = plug();
  const res = { cleared: true, sidecar: false };
  if (p && item && item.filePath) {
    const base = item.filePath.replace(/\.[^.]+$/, '');
    for (const ext of ['.lrc', '.txt']) {
      try { await p.deleteFile({ path: base + ext }); res.sidecar = true; } catch {}
    }
  }
  return res;
}
export function lyricLineState(lines, t) {
  let idx = -1;
  for (let i = 0; i < lines.length; i++) {
    const tm = parseFloat(lines[i].dataset.time);
    if (!Number.isFinite(tm)) continue;
    if (tm <= t + 0.12) idx = i; else break;
  }
  return idx;
}
export function syncLyricsTo(panel, t, opts = {}) {
  if (!panel) return -1;
  const content = panel.querySelector('.lyrics-content');
  const lines = Array.from(panel.querySelectorAll('.lyrics-line'));
  const timed = lines.filter(l => l.dataset.time !== undefined);
  if (!timed.length) return -1;
  const idx = lyricLineState(timed, t);
  lines.forEach(l => { l.classList.remove('active'); l.style.removeProperty('--p'); });
  if (idx < 0) return -1;
  const cur = timed[idx];
  cur.classList.add('active');
  const t0 = parseFloat(cur.dataset.time);
  const nxt = timed[idx + 1];
  const t1 = nxt ? parseFloat(nxt.dataset.time) : t0 + 4;
  const p = Math.max(0, Math.min(1, (t - t0) / Math.max(0.4, t1 - t0)));
  cur.style.setProperty('--p', (p * 100).toFixed(1) + '%');
  if (content && opts.scroll !== false && (opts.force || idx !== opts.lastIdx)) {
    const top = Math.max(0, cur.offsetTop - content.clientHeight * 0.38);
    if (opts.smooth && content.scrollTo) content.scrollTo({ top, behavior: 'smooth' });
    else content.scrollTop = top;
  }
  return idx;
}
