/* Πέντε κανάλια χρώματος: Primary / Secondary / Tertiary / Emissive / Highlight.
 * Όλα τα υπόλοιπα (surface, line, muted, hi, danger, ok, on-emissive) παράγονται από αυτά,
 * ώστε κάθε επιλογή χρήστη να αλλάζει ολόκληρη την εφαρμογή συνεκτικά. */
export const VISUAL_CHANNELS = ['primary', 'secondary', 'tertiary', 'emissive'];
export const CHANNELS = ['primary', 'secondary', 'tertiary', 'emissive', 'highlight'];
export const DEFAULT_CHANNELS = {
  dark:  { primary: '#212121', secondary: '#e8e8e8', tertiary: '#04A4C0', emissive: '#e0a458' },
  light: { primary: '#ececec', secondary: '#262626', tertiary: '#04A4C0', emissive: '#a06b1f' }
};
export function hexRgb(h) {
  h = String(h || '').replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
export function rgbHex(r, g, b) {
  const c = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return '#' + c(r) + c(g) + c(b);
}
export function mix(a, b, t) {
  const A = hexRgb(a), B = hexRgb(b);
  if (!A || !B) return a;
  return rgbHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
}
export function lum(h) {
  const c = hexRgb(h);
  if (!c) return 0;
  const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
}
export function hslHex(h, s, l) {
  s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return rgbHex(255 * f(0), 255 * f(8), 255 * f(4));
}
export function derive(ch) {
  const dark = lum(ch.primary) < 0.35;
  return {
    '--bg': ch.primary,
    '--surface': dark ? mix(ch.primary, '#ffffff', 0.05) : mix(ch.primary, '#ffffff', 0.55),
    '--line': dark ? mix(ch.primary, '#ffffff', 0.14) : mix(ch.primary, '#000000', 0.12),
    '--text': ch.secondary,
    '--muted': mix(ch.secondary, ch.primary, 0.42),
    '--accent': ch.tertiary,
    '--accent-hi': dark ? mix(ch.tertiary, '#ffffff', 0.28) : mix(ch.tertiary, '#000000', 0.28),
    '--accent2': ch.emissive,
    '--on-emissive': lum(ch.emissive) > 0.45 ? '#212121' : '#f2f2f2',
    '--danger': mix(ch.emissive, '#c0392b', 0.65),
    '--ok': mix(ch.tertiary, '#2ecc71', 0.6)
  };
}
export function randomChannels(mode) {
  const h = Math.floor(Math.random() * 360);
  const h2 = (h + 140 + Math.floor(Math.random() * 80)) % 360;
  return mode === 'light'
    ? { primary: hslHex(h, 14, 93), secondary: hslHex(h, 10, 15), tertiary: hslHex(h, 72, 38), emissive: hslHex(h2, 80, 42) }
    : { primary: hslHex(h, 12, 13), secondary: hslHex(h, 8, 92), tertiary: hslHex(h, 72, 45), emissive: hslHex(h2, 82, 60) };
}


for (const k of Object.keys(DEFAULT_CHANNELS)) { const d = DEFAULT_CHANNELS[k]; if (d.highlight === undefined) d.highlight = d.tertiary; }
