export function coverCandidates(item) {
  const out = [];
  const push = p => { if (p && out.indexOf(p) < 0) out.push(p); };
  if (item === null || item === undefined) return out;
  push(item.coverPath); push(item.cover); push(item.artPath); push(item.coverUrl);
  const f = item.filePath || '';
  const dir = f.slice(0, f.lastIndexOf('/'));
  const base = f.slice(0, f.lastIndexOf('.'));
  if (dir) { push(dir + '/cover.jpg'); push(dir + '/folder.jpg'); push(dir + '/front.jpg'); push(dir + '/album.jpg'); }
  if (base) { push(base + '.jpg'); push(base + '.png'); }
  return out;
}
export function nativeSrc(p) {
  try {
    const C = window.Capacitor;
    if (C && typeof C.convertFileSrc === 'function') return C.convertFileSrc(p);
  } catch {}
  return p;
}
export const COVER_PH = '<div class="covph"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg></div>';
export function placeCoverPlaceholder(img, html) {
  const holder = img.parentElement;
  if (holder === null) return;
  img.remove();
  if (holder.querySelector('.covph') === null && holder.querySelector('svg') === null) holder.insertAdjacentHTML('beforeend', html || COVER_PH);
}
