/* LAN sync pairing: X25519 + ML-KEM-768 → SHA-256 hybrid κλειδί· μεταφορά key-sealed.
 * Καθαρή λογική· το δίκτυο ζει στο native plugin (private-IP gate + token). */
import { core } from './wasm.js';
export async function partyKeys() {
  const c = await core();
  return { kem: JSON.parse(c.pq_kem_keygen()), x: JSON.parse(c.pq_x_keygen()) };
}
export function hello(keys) { return JSON.stringify({ v: 1, ek: keys.kem.ek, pk: keys.x.pk }); }
export async function senderKey(helloStr) {
  const c = await core();
  const h = JSON.parse(helloStr);
  if (h.v !== 1 || !h.ek || !h.pk) throw new Error('Άκυρο hello pairing');
  const x = JSON.parse(c.pq_x_keygen());
  const shared = c.pq_x_dh(x.sk, h.pk);
  const enc = JSON.parse(c.pq_kem_encaps(h.ek));
  return { key: c.pq_hybrid_key(shared, enc.ss), ct: enc.ct, xpk: x.pk };
}
export async function receiverKey(keys, ct, xpk) {
  const c = await core();
  const shared = c.pq_x_dh(keys.x.sk, xpk);
  const ss = c.pq_kem_decaps(keys.kem.dk, ct);
  return c.pq_hybrid_key(shared, ss);
}
export async function sealTransfer(data, key) { return (await core()).seal_key(JSON.stringify(data), key); }
export async function openTransfer(text, key) { return JSON.parse((await core()).open_key(text, key)); }
export async function mergeTransfer(local, remote) {
  return JSON.parse((await core()).merge_json(JSON.stringify(local), JSON.stringify(remote)));
}
