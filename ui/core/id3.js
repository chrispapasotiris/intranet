const dec = new TextDecoder();
const cat = parts => { const n = parts.reduce((a, b) => a + b.length, 0); const o = new Uint8Array(n); let k = 0; for (const p of parts) { o.set(p, k); k += p.length; } return o; };
const ss = (b, o) => (b[o] << 21) | (b[o + 1] << 14) | (b[o + 2] << 7) | b[o + 3];
const wss = n => [(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127];
export function parseTag(b) {
  if (b[0] !== 0x49 || b[1] !== 0x44 || b[2] !== 0x33) return null;
  return { major: b[3], size: ss(b, 6), end: 10 + ss(b, 6) };
}
function frames(b, t) {
  const out = []; let o = 10;
  while (o + 10 <= t.end) {
    const id = String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
    const n = (b[o + 4] << 24) | (b[o + 5] << 16) | (b[o + 6] << 8) | b[o + 7];
    if (!id.trim() || n <= 0) break;
    out.push({ id, bytes: b.slice(o, o + 10 + n) });
    o += 10 + n;
  }
  return out;
}
export function readUsult(b) {
  const t = parseTag(b);
  if (!t || t.major < 3) return null;
  for (const f of frames(b, t)) {
    if (f.id !== 'USLT') continue;
    const d = f.bytes.slice(10); const e = d[0]; let p = 4;
    if (e === 0 || e === 3) { while (p < d.length && d[p] !== 0) p++; p++; return dec.decode(d.slice(p)).replace(/\0[\s\S]*$/, ''); }
    if (e === 1 || e === 2) {
      while (p + 1 < d.length && !(d[p] === 0 && d[p + 1] === 0)) p += 2; p += 2;
      const body = d.slice(p);
      const bom = e === 1 && body[0] === 0xFF && body[1] === 0xFE ? 'utf-16le' : 'utf-16be';
      return new TextDecoder(bom).decode(body).replace(/\0[\s\S]*$/, '');
    }
  }
  return null;
}
export function embedUslt(b, text) {
  const t = parseTag(b);
  if (t && t.major === 2) return null;
  const keep = t ? frames(b, t).filter(f => f.id !== 'USLT').map(f => f.bytes) : [];
  const le = new Uint8Array(text.length * 2);
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); le[i * 2] = c & 255; le[i * 2 + 1] = c >> 8; }
  const uslt = cat([new Uint8Array([1, 0x75, 0x6e, 0x64, 0, 0, 0xFF, 0xFE]), le, new Uint8Array([0, 0])]);
  const fh = new Uint8Array(10);
  fh.set([0x55, 0x53, 0x4c, 0x54], 0);
  const n = uslt.length;
  fh[4] = (n >>> 24) & 255; fh[5] = (n >>> 16) & 255; fh[6] = (n >>> 8) & 255; fh[7] = n & 255;
  const payload = cat([...keep, cat([fh, uslt])]);
  const head = new Uint8Array(10);
  head.set([0x49, 0x44, 0x33, 3, 0, 0]); head.set(wss(payload.length), 6);
  return cat([head, payload, t ? b.slice(t.end) : b]);
}
export const toB64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
export const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
