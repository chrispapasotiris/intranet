export function parseLRC(text) {
  if (!text || typeof text !== 'string') return [];
  const out = [];
  const re = /^\[(\d{2}):(\d{2})[.:](\d{2,3})\]/;
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(re);
    if (m) {
      const t = parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + parseInt(m[3].padEnd(3, '0'), 10) / 1000;
      out.push({ time: t, text: line.slice(m[0].length).trim() });
    } else if (line.trim()) out.push({ time: null, text: line.trim() });
  }
  return out;
}
export function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}
export function lyricsViewHTML(data) {
  if (!data || !data.lyrics || !data.lyrics.length) return '';
  const lines = data.lyrics.map((l, i) => '<div class="lyrics-line"' + (l.time !== null ? ' data-time="' + l.time.toFixed(2) + '"' : '') + ' data-idx="' + i + '">' + escapeHtml(l.text) + '</div>').join('');
  return '<div class="lyrics-panel"><div class="lyrics-header"><span class="lyrics-title">ΣΤΙΧΟΙ</span><button class="lyrics-close" id="lyrics_close_btn">×</button></div><div class="lyrics-content">' + lines + '</div></div>';
}
