import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { encryptBackup, decryptBackup } from '../ui/core/crypto.js';

const te = new TextEncoder();
const b64 = b => Buffer.from(b).toString('base64');
/* Παλιό envelope v1 όπως το έγραφε η JS WebCrypto υλοποίηση (PBKDF2-150k). */
async function sealV1(json, pass) {
  const salt = webcrypto.getRandomValues(new Uint8Array(16));
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const km = await webcrypto.subtle.importKey('raw', te.encode(pass), 'PBKDF2', false, ['deriveKey']);
  const k = await webcrypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, km, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const ct = await webcrypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, te.encode(json));
  return JSON.stringify({ app: 'intranet', enc: true, salt: b64(salt), iv: b64(iv), ct: b64(new Uint8Array(ct)) });
}

test('v2: Argon2id + AES-256-GCM round-trip με τον ίδιο κωδικό', async () => {
  const json = JSON.stringify({ app: 'intranet', data: { creators: [], categories: [], items: [] } });
  const enc = await encryptBackup(json, 'σωστός-κωδικός');
  const o = JSON.parse(enc);
  assert.equal(o.enc, 2);
  assert.equal(o.kdf, 'argon2id');
  assert.equal(o.m, 65536);
  assert.equal(await decryptBackup(enc, 'σωστός-κωδικός'), json);
});
test('λάθος κωδικός → καθαρή απόρριψη, όχι σιωπηλή διαφθορά', async () => {
  const enc = await encryptBackup('{"a":1}', 'x');
  await assert.rejects(() => decryptBackup(enc, 'y'), /κωδικός/);
});
test('μη κρυπτογραφημένο envelope περνάει ως έχει', async () => {
  assert.equal(await decryptBackup('{"a":1}', 'οτιδήποτε'), '{"a":1}');
});
test('legacy v1 backup ανοίγει ακόμα (συμβατότητα προς τα πίσω)', async () => {
  const json = '{"items":[1,2,3]}';
  const v1 = await sealV1(json, 'παλιός');
  assert.equal(JSON.parse(v1).enc, true);
  assert.equal(await decryptBackup(v1, 'παλιός'), json);
  await assert.rejects(() => decryptBackup(v1, 'λάθος'), /κωδικός/);
});
test('αλλοιωμένο ciphertext → απόρριψη (GCM authentication)', async () => {
  const enc = await encryptBackup('{"a":1}', 'x');
  const o = JSON.parse(enc);
  const ct = Buffer.from(o.ct, 'base64');
  ct[0] ^= 0xff;
  o.ct = ct.toString('base64');
  await assert.rejects(() => decryptBackup(JSON.stringify(o), 'x'), /κωδικός|κατεστραμμένο/);
});
