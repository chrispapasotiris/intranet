import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import init, { pq_dsa_keygen, pq_dsa_sign, pq_dsa_verify } from '../ui/vendor/intranet-core/intranet_core.js';
await init({ module_or_path: await readFile(fileURLToPath(new URL('../ui/vendor/intranet-core/intranet_core_bg.wasm', import.meta.url))) });
test('ML-DSA: υπογραφή/επαλήθευση release payload', () => {
  const kp = JSON.parse(pq_dsa_keygen());
  const msg = new TextEncoder().encode('sha256sums payload');
  const sig = pq_dsa_sign(kp.sk, msg);
  assert.equal(pq_dsa_verify(kp.vk, msg, sig), true);
});
test('ML-DSA: αλλοιωμένο payload → απόρριψη', () => {
  const kp = JSON.parse(pq_dsa_keygen());
  const msg = new TextEncoder().encode('sha256sums payload');
  const sig = pq_dsa_sign(kp.sk, msg);
  assert.equal(pq_dsa_verify(kp.vk, new TextEncoder().encode('sha256sums payload!'), sig), false);
});
