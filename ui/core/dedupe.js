/* Το SHA-256 αποφασίζει, ποτέ το μέγεθος/διάρκεια. */
export function findDuplicate(items, incoming) {
  const live = items.filter(i => !i.deleted && i.sha256);
  const exact = live.find(i => i.sha256 === incoming.sha256);
  if (exact) return { type: 'exact', match: exact, note: '' };
  const heuristic = live.find(i =>
    i.sizeBytes === incoming.sizeBytes &&
    i.durationMs === incoming.durationMs && i.durationMs > 0);
  return { type: 'none', match: null, note: heuristic ? 'same-size-duration' : '' };
}
export function fmtSize(b) {
  if (!b) return '0 MB';
  return b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.round(b / 1024) + ' KB';
}
export function fmtDur(ms) {
  const s = Math.round((ms || 0) / 1000);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
