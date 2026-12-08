/* Εξαγωγή συνδέσμου από κοινόχρηστο κείμενο (share sheet, captions, mixed text). */
export function extractUrl(text) {
  const m = String(text || '').match(/https?:\/\/[^\s<>"')\]]+/);
  return m ? m[0].replace(/[.,;:]+$/, '') : null;
}
