import { SCHEMA_VERSION } from './model.js';
const enc = new TextEncoder();

export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', enc.encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function sealBackup(data) {
  const payload = JSON.stringify({
    app: 'intranet', schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(), data
  });
  const sha256 = await sha256Hex(payload);
  return JSON.stringify({ app: 'intranet', schemaVersion: SCHEMA_VERSION, sha256, payload });
}

export async function openBackup(text) {
  let outer;
  try { outer = JSON.parse(text); } catch { throw new Error('Μη έγκυρο JSON.'); }
  if (outer?.app !== 'intranet' || typeof outer.payload !== 'string' || typeof outer.sha256 !== 'string')
    throw new Error('Δεν είναι αντίγραφο Intranet.');
  const actual = await sha256Hex(outer.payload);
  if (actual !== outer.sha256) throw new Error('Το checksum δεν ταιριάζει — το αρχείο αλλοιώθηκε.');
  let inner;
  try { inner = JSON.parse(outer.payload); } catch { throw new Error('Κατεστραμμένο payload.'); }
  if (inner?.app !== 'intranet' || !inner.data) throw new Error('Άγνωστη μορφή αντιγράφου.');
  return inner.data;
}
