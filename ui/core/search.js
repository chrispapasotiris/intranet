/* Αναζήτηση παντού: τίτλος, σημειώσεις, tags, σύνδεσμοι — ίδιο πεδίο, case-insensitive. */
export function itemMatches(i, q) {
  const s = String(q || '').trim().toLowerCase();
  if (!s) return false;
  const hay = [i.title, i.notes, (i.tags || []).join(' '), i.url, i.rawUrl, i.ocrText].join(' ').toLowerCase();
  return hay.includes(s);
}
export function parseTags(s) {
  return [...new Set(String(s || '').split(',').map(t => t.trim().toLowerCase()).filter(Boolean))].slice(0, 12);
}
