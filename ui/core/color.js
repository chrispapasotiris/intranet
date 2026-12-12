export function hexRgb(h) {
  h = (h || '').trim();
  if (h[0] === '#') h = h.slice(1);
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16);
  if (h.length !== 6 || !Number.isFinite(n)) return [194, 73, 159];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function mixRgb(a, b, t) { return a.map((v, i) => Math.round(v + (b[i] - v) * t)); }
export const rgbStr = c => 'rgb(' + c.join(',') + ')';
export const rgbaStr = (c, a) => 'rgba(' + c.join(',') + ',' + a + ')';
