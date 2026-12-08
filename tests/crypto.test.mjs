import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encryptBackup, decryptBackup } from '../ui/core/crypto.js';

test('κρυπτογράφηση → αποκρυπτογράφηση με τον ίδιο κωδικό', async () => {
  const json = JSON.stringify({ app: 'intranet', data: { creators: [], categories: [], items: [] } });
  const enc = await encryptBackup(json, 'σωστός-κωδικός');
  assert.equal(JSON.parse(enc).enc, true);
  assert.equal(await decryptBackup(enc, 'σωστός-κωδικός'), json);
});
test('λάθος κωδικός → καθαρή απόρριψη, όχι σιωπηλή διαφθορά', async () => {
  const enc = await encryptBackup('{"a":1}', 'x');
  await assert.rejects(() => decryptBackup(enc, 'y'), /κωδικός/);
});
test('μη κρυπτογραφημένο envelope περνάει ως έχει', async () => {
  assert.equal(await decryptBackup('{"a":1}', 'οτιδήποτε'), '{"a":1}');
});
