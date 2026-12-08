import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCollection, createItem } from '../ui/core/model.js';
import { Store } from '../ui/core/store.js';
import { memoryAdapter } from '../ui/core/memory-adapter.js';
import { sealBackup, openBackup } from '../ui/core/backup.js';

test('συλλογή: απαιτεί όνομα, trim, μοναδικό id', () => {
  assert.throws(() => createCollection({}), /name/);
  const c = createCollection({ name: '  Μηχανική  ' });
  assert.equal(c.name, 'Μηχανική');
  assert.ok(c.id);
});
test('item: collectionIds default κενό, dedupe μέσα στο μοντέλο', () => {
  assert.deepEqual(createItem({ kind: 'video' }).collectionIds, []);
  assert.deepEqual(createItem({ kind: 'video', collectionIds: ['a', 'a', 'b'] }).collectionIds, ['a', 'b']);
});
test('ένταξη σε συλλογή επιβιώνει από backup round-trip', async () => {
  const st = await new Store(memoryAdapter()).load();
  const col = await st.upsert('collections', createCollection({ name: 'top' }));
  await st.upsert('items', createItem({ kind: 'video', collectionIds: [col.id], starred: true }));
  const back = await openBackup(await sealBackup(st.exportData()));
  const st2 = await new Store(memoryAdapter()).load();
  await st2.replaceAll(back, null);
  assert.equal(st2.live('collections').length, 1);
  assert.deepEqual(st2.live('items')[0].collectionIds, [col.id]);
});
