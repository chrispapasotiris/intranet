import { test } from 'node:test';
import assert from 'node:assert/strict';
import { embedUslt, readUsult, parseTag, toB64, fromB64 } from '../ui/core/id3.js';
const audio = new Uint8Array([0xFF, 0xFB, 0x90, 0x00, 1, 2, 3, 4]);
test('χωρίς tag: δημιουργείται ID3v2.3 με USLT και ο ήχος μένει ανέπαφος', () => {
  const out = embedUslt(audio, '[00:01.00]γεια σου κόσμε');
  const t = parseTag(out);
  assert.equal(t.major, 3);
  assert.equal(readUsult(out), '[00:01.00]γεια σου κόσμε');
  assert.deepEqual(Array.from(out.slice(t.end)), Array.from(audio));
});
test('με υπάρχον tag v2.3: τα άλλα frames διατηρούνται, το USLT αντικαθίσταται', () => {
  const first = embedUslt(audio, 'παλιοί');
  const t = parseTag(first);
  const other = new Uint8Array(10 + 5);
  other.set([0x54, 0x49, 0x54, 0x32], 0); other[7] = 5; other.set([1, 2, 3, 4, 5], 10);
  const payload = new Uint8Array([...first.slice(10, t.end), ...other]);
  const head = new Uint8Array(10); head.set([0x49, 0x44, 0x33, 3, 0, 0]);
  const n = payload.length; head[6] = (n >> 21) & 127; head[7] = (n >> 14) & 127; head[8] = (n >> 7) & 127; head[9] = n & 127;
  const withOther = new Uint8Array([...head, ...payload, ...audio]);
  const out = embedUslt(withOther, 'νέοι στίχοι');
  assert.equal(readUsult(out), 'νέοι στίχοι');
  const t2 = parseTag(out);
  let o = 10, ids = [];
  while (o + 10 <= t2.end) { const id = String.fromCharCode(...out.slice(o, o + 4)); const sz = (out[o + 4] << 24) | (out[o + 5] << 16) | (out[o + 6] << 8) | out[o + 7]; if (!id.trim() || sz <= 0) break; ids.push(id); o += 10 + sz; }
  assert.ok(ids.includes('TIT2'));
  assert.equal(ids.filter(x => x === 'USLT').length, 1);
});
test('v2.2 → επιστροφή null (ασφαλές fallback σε συνοδευτικό)', () => {
  const old = new Uint8Array([0x49, 0x44, 0x33, 2, 0, 0, 0, 0, 0, 0, ...audio]);
  assert.equal(embedUslt(old, 'x'), null);
});
test('base64 round-trip μεγάλου payload', () => {
  const big = new Uint8Array(20000).map((_, i) => i % 251);
  assert.deepEqual(Array.from(fromB64(toB64(big))), Array.from(big));
});
