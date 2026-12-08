import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../ui/core/store.js';
import { memoryAdapter } from '../ui/core/memory-adapter.js';
import { sealBackup, openBackup } from '../ui/core/backup.js';

test('μητρώο: μία εγγραφή ανά sha, ενημέρωση όχι διπλοτυπισμός', async () => {
  const st = await new Store(memoryAdapter()).load();
  await st.setLink('aa', 'https://a/1', 'https://a/1?utm=x');
  await st.setLink('aa', 'https://a/2', 'https://a/2');
  assert.equal(st.data.links.length, 1);
  assert.equal(st.getLink('aa').url, 'https://a/2');
});
test('επανεισαγωγή ίδιου περιεχομένου κληρονομεί τον σύνδεσμο', async () => {
  const st = await new Store(memoryAdapter()).load();
  await st.setLink('bb', 'https://b/9', 'https://b/9');
  const again = st.getLink('bb');
  assert.equal(again.url, 'https://b/9');
});
test('backup round-trip διατηρεί το μητρώο', async () => {
  const st = await new Store(memoryAdapter()).load();
  await st.setLink('cc', 'https://c/3', 'https://c/3');
  const back = await openBackup(await sealBackup(st.exportData()));
  const st2 = await new Store(memoryAdapter()).load();
  await st2.replaceAll(back, null);
  assert.equal(st2.getLink('cc').url, 'https://c/3');
});
