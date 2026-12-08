/* Προαιρετική κρυπτογράφηση αντιγράφου: PBKDF2-SHA256 (150k) → AES-256-GCM.
 * Το envelope κρατά salt/iv/ct σε base64· λάθος κωδικός → καθαρή απόρριψη. */
const te = new TextEncoder(), td = new TextDecoder();
function b64(buf) {
  const u = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192));
  return btoa(s);
}
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function derive(pass, salt) {
  const km = await crypto.subtle.importKey('raw', te.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, km,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function encryptBackup(json, pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const k = await derive(pass, salt);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, te.encode(json));
  return JSON.stringify({ app: 'intranet', enc: true, salt: b64(salt), iv: b64(iv), ct: b64(ct) });
}
export async function decryptBackup(text, pass) {
  const o = JSON.parse(text);
  if (!o || !o.enc) return text;
  const k = await derive(pass, unb64(o.salt));
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(o.iv) }, k, unb64(o.ct));
    return td.decode(pt);
  } catch { throw new Error('Λάθος κωδικός ή κατεστραμμένο αντίγραφο.'); }
}
