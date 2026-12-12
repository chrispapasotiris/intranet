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
  const lines = data.lyrics.map((l, i) => '<div class="lyrics-line"' + (l.time !== null ? ' data-time="' + l.time.toFixed(2) + '"' : '') + ' data-idx="' + i + '">' + escapeHtml(l.text) + '</div>').join('');
  return '<div class="lyrics-panel"><div class="lyr-hull">' +
    '<div class="lyr-top"><div class="lyr-grip"></div>' +
    '<div class="lyrics-header"><span class="lyrics-title">ΣΤΙΧΟΙ</span></div></div>' +
    '<div class="lyrics-content">' + lines + '</div></div></div>';
}
const plug = () => (typeof window !== 'undefined' && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Importer) || null;
export async function readLyricsAuto(item) {
  if (item && item.lyrics && item.lyrics.trim()) return { source: 'store', raw: item.lyrics, lyrics: parseLRC(item.lyrics) };
  const p = plug();
  if (!p || !item || !item.filePath) return null;
  if (/\.mp3$/i.test(item.filePath)) {
    try {
      const r = await p.readBytes({ path: item.filePath });
      const txt = readUsult(fromB64(r.data));
      if (txt && txt.trim()) return { source: 'embedded', raw: txt, lyrics: parseLRC(txt) };
    } catch {}
  }
  const base = item.filePath.replace(/\.[^.]+$/, '');
  for (const ext of ['.lrc', '.txt']) {
    try {
      const r = await p.readBytes({ path: base + ext });
      const txt = new TextDecoder().decode(fromB64(r.data));
      if (txt.trim()) return { source: ext === '.lrc' ? 'lrc' : 'txt', raw: txt, lyrics: parseLRC(txt) };
    } catch {}
  }
  return null;
}
export async function saveLyricsUnified(item, text) {
  const p = plug();
  if (!p || !item || !item.filePath) return { mode: 'store', path: item ? item.filePath : '' };
  if (/\.mp3$/i.test(item.filePath)) {
    try {
      const r = await p.readBytes({ path: item.filePath });
      const out = embedUslt(fromB64(r.data), text);
      if (out) { await p.writeBytes({ path: item.filePath, data: toB64(out) }); return { mode: 'embedded', path: item.filePath }; }
    } catch {}
  }
  const path = item.filePath.replace(/\.[^.]+$/, '') + '.lrc';
  try {
    await p.writeBytes({ path, data: toB64(new TextEncoder().encode(text)) });
    return { mode: 'sidecar', path };
  } catch { return { mode: 'store', path: item.filePath }; }
}
