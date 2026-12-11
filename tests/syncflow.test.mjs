import { test } from 'node:test';
import assert from 'node:assert/strict';
import { partyKeys, senderKey, sealTransfer } from '../ui/core/sync.js';
import { initSync, handleReq, __testState } from '../ui/sync.js';
const calls = [];
const replies = new Map();
let merged = null;
const store = {
  exportData: () => ({ creators: [], categories: [], items: [{ id: 'local1', title: 'τοπικό', updatedAt: '2026-01-01T00:00:00Z', deleted: false }], links: [], collections: [] }),
  replaceAll: async (d, reason) => { merged = d; calls.push('replaceAll:' + reason); },
};
const U = {
  IntranetUpdater: {
    netOpen: async () => { calls.push('open'); },
    netClose: async () => { calls.push('close'); },
    syncPost: async ({ url, body }) => {
      const path = url.split('/intranet-sync/')[1].split('/').slice(1).join('/');
      const id = calls.length;
      await handleReq({ id, path, body });
      return { status: 200, text: replies.get(id) };
    },
  },
  SyncServer: {
    start: async () => ({ ip: '192.168.1.10', port: 43210 }),
    stop: async () => { calls.push('stop'); },
    addListener: () => {},
    respond: async ({ id, body }) => { replies.set(id, body); },
  },
};
initSync({ store, U, render: () => {} });
test('ροή λήπτη: hello → key → data → merge + αυτόματο cut', async () => {
  await import('../ui/sync.js').then(m => m.__testReceiver());
  const S = __testState();
  assert.ok(S.token.length >= 32);
  await handleReq({ id: 0, path: 'hello', body: '' });
  const sender = await senderKey(replies.get(0));
  await handleReq({ id: 1, path: 'key', body: JSON.stringify({ ct: sender.ct, xpk: sender.xpk }) });
  const payload = { creators: [], categories: [], items: [{ id: 'remote1', title: 'απομακρυσμένο', updatedAt: '2026-06-01T00:00:00Z', deleted: false }], links: [], collections: [] };
  const enc = await sealTransfer(payload, sender.key);
  await handleReq({ id: 2, path: 'data', body: enc });
  assert.ok(merged, 'το merge γράφτηκε στο store');
  assert.ok(merged.items.some(i => i.id === 'local1') && merged.items.some(i => i.id === 'remote1'));
  assert.ok(calls.includes('close'), 'το δίκτυο κόπηκε αυτόματα');
});
