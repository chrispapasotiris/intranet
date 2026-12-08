import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Store, validateData } from '../ui/core/store.js';
import { memoryAdapter } from '../ui/core/memory-adapter.js';
import { sealBackup, openBackup } from '../ui/core/backup.js';
import { createCreator, createItem } from '../ui/core/model.js';

const seed = () => ({
  creators: [createCreator({ username: 'tech' })],
  categories: [], items: [createItem({ kind: 'link', url: 'https://x.com/a/status/1' })]
});

test('backup round-trip', async () => {
  const back = await openBackup(await sealBackup(seed()));
  assert.deepEqual(back.creators.map(c => c.username), ['tech']);
  assert.equal(back.items.length, 1);
});
test('αλλοιωμένο payload απορρίπτεται', async () => {
  const outer = JSON.parse(await sealBackup(seed()));
  outer.payload = outer.payload.replace('tech', 'hacked');
  await assert.rejects(() => openBackup(JSON.stringify(outer)), /checksum/);
});
test('ξένο αρχείο απορρίπτεται', async () => {
  await assert.rejects(() => openBackup('{"app":"other"}'), /Intranet/);
});
test('replaceAll: snapshot πρώτα, μετά ατομική αντικατάσταση', async () => {
  const st = await new Store(memoryAdapter()).load();
  await st.upsert('creators', createCreator({ username: 'old' }));
  await st.replaceAll(seed(), 'import');
  assert.equal(st.snapshots.length, 1);
  assert.equal(st.live('creators')[0].username, 'tech');
  const restored = await st.restoreSnapshot(st.snapshots[0].id);
  assert.equal(restored.creators[0].username, 'old');
});
test('αποτυχία snapshot ΜΠΛΟΚΑΡΕΙ το replaceAll', async () => {
  const base = memoryAdapter();
  const saboteur = {
    all: s => base.all(s),
    batch: ops => ops.some(o => o.store === 'snapshots') ? Promise.reject(new Error('quota')) : base.batch(ops)
  };
  const st = await new Store(saboteur).load();
  await st.upsert('creators', createCreator({ username: 'keep' }));
  await assert.rejects(() => st.replaceAll(seed(), 'import'), /quota/);
  assert.equal(st.live('creators')[0].username, 'keep');
});
test('delete = tombstone, undoDelete αντιστρέφει', async () => {
  const st = await new Store(memoryAdapter()).load();
  const c = await st.upsert('creators', createCreator({ username: 'a' }));
  await st.delete('creators', c.id);
  assert.equal(st.live('creators').length, 0);
  assert.equal(st.data.creators[0].deleted, true);
  await st.undoDelete('creators', c.id);
  assert.equal(st.live('creators').length, 1);
});
test('snapshot cap 10', async () => {
  const st = await new Store(memoryAdapter()).load();
  for (let i = 0; i < 13; i++) await st.snapshot('r' + i);
  assert.equal(st.snapshots.length, 10);
});
test('validateData απορρίπτει ελλιπές σχήμα', () => {
  assert.throws(() => validateData({ creators: [] }), /πίνακας/);
});
