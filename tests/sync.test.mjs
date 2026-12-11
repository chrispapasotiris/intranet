import { test } from 'node:test';
import assert from 'node:assert/strict';
import { partyKeys, hello, senderKey, receiverKey, sealTransfer, openTransfer, mergeTransfer } from '../ui/core/sync.js';
const A = await partyKeys();
const B = await partyKeys();
const shape = o => Object.assign({ creators: [], categories: [], items: [], links: [], collections: [] }, o);
test('hybrid pairing: sender/receiver καταλήγουν στο ίδιο κλειδί', async () => {
  const s = await senderKey(hello(B));
  const k = await receiverKey(B, s.ct, s.xpk);
  assert.equal(s.key, k);
});
test('transfer round-trip με το κοινό κλειδί· λάθος κλειδί → απόρριψη', async () => {
  const s = await senderKey(hello(B));
  const k = await receiverKey(B, s.ct, s.xpk);
  const payload = shape({ creators: [{ id: 'c1', username: 'x' }] });
  const enc = await sealTransfer(payload, k);
  assert.deepEqual(await openTransfer(enc, k), payload);
  const other = await senderKey(hello(A));
  await assert.rejects(() => openTransfer(enc, other.key));
});
test('συγχώνευση: newest-wins, τα tombstones δεν ανασταίνονται', async () => {
  const local = shape({ items: [{ id: 'i1', title: 'παλιό', updatedAt: '2026-01-01T00:00:00Z', deleted: false }] });
  const remote = shape({ items: [
    { id: 'i1', title: 'νέο', updatedAt: '2026-06-01T00:00:00Z', deleted: false },
    { id: 'i2', title: 'σβησμένο', updatedAt: '2026-07-01T00:00:00Z', deleted: true },
  ] });
  const m = await mergeTransfer(local, remote);
  assert.equal(m.items.find(x => x.id === 'i1').title, 'νέο');
  assert.equal(m.items.find(x => x.id === 'i2').deleted, true);
});
test('άκυρο hello → fail-closed', async () => {
  await assert.rejects(() => senderKey('{"v":2}'));
  await assert.rejects(() => senderKey('όχι json'));
});
