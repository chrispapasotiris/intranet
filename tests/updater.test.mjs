import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import init, { pq_dsa_keygen, pq_dsa_sign } from '../ui/vendor/intranet-core/intranet_core.js';
import { APP_VERSION } from '../ui/version.js';
await init({ module_or_path: await readFile(fileURLToPath(new URL('../ui/vendor/intranet-core/intranet_core_bg.wasm', import.meta.url))) });
const dom = new JSDOM('<!doctype html><html><body><div id="overlayroot"></div><button id="upbtn"><span id="upbadge"></span></button></body></html>', { url: 'https://localhost/' });
const w = dom.window;
const def = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
def('window', w); def('document', w.document);
const kp = JSON.parse(pq_dsa_keygen());
const SHA = 'ab'.repeat(32);
const SUMS = SHA + '  app-release.apk\n';
const SIG = pq_dsa_sign(kp.sk, new TextEncoder().encode(SUMS));
global.fetch = async () => ({ json: async () => ({ vk: kp.vk }) });
const calls = [];
let mode = 'same';
const rel = tag => ({ tag_name: tag, body: 'Σημειώσεις έκδοσης', assets: [{ name: 'app-release.apk', state: 'uploaded', digest: 'sha256:' + SHA, size: 46658091 }] });
w.Capacitor = { Plugins: { IntranetUpdater: {
  netOpen: async () => { calls.push('open'); },
  netClose: async () => { calls.push('close'); },
  fetchText: async ({ url }) => {
    if (mode === 'fail') throw new Error('offline-test');
    if (url.includes('/releases/latest')) return { ok: true, text: JSON.stringify(rel(mode === 'same' ? 'v' + APP_VERSION : 'v99.0.0')) };
    if (url.endsWith('SHA256SUMS')) return { ok: true, text: SUMS };
    if (url.endsWith('.mldsa')) return { ok: true, text: SIG };
    return { ok: false, status: 404, text: '' };
  },
  canInstall: async () => ({ allowed: true }),
  openInstallSettings: async () => {},
  cancel: async () => { calls.push('cancel'); },
  addListener: () => {},
  download: async () => { calls.push('download'); return { received: 10, total: 10 }; },
  install: async () => { calls.push('install'); },
} } };
const M = await import('../ui/updater.js');
test('ίδια έκδοση → «Είσαι ενημερωμένος», ΧΩΡΙΣ λήψη/μπάρα, δίκτυο κλειστό', async () => {
  mode = 'same'; calls.length = 0;
  await M.__testCheck();
  const S = M.__testState();
  assert.equal(S.stage, 'result');
  assert.ok(S.msg.includes('ενημερωμένος'));
  assert.equal(S.offer, null);
  assert.ok(!calls.includes('download'));
  assert.equal(calls[0], 'open');
  assert.equal(calls[calls.length - 1], 'close');
});
test('νεότερη έκδοση → προσφορά με ερώτηση, ΟΧΙ αυτόματη λήψη', async () => {
  mode = 'new'; calls.length = 0;
  await M.__testCheck();
  const S = M.__testState();
  assert.equal(S.stage, 'offer');
  assert.equal(S.offer.tag, 'v99.0.0');
  assert.ok(!calls.includes('download'));
  assert.equal(calls[calls.length - 1], 'close');
});
test('«Ενημέρωση τώρα» → λήψη + εγκατάσταση + αυτόματο cut', async () => {
  calls.length = 0;
  await M.__testConfirm();
  assert.ok(calls.includes('download'));
  assert.ok(calls.includes('install'));
  assert.equal(calls[calls.length - 1], 'close');
  assert.equal(M.__testState().stage, 'result');
});
test('«Όχι τώρα» → καμία λήψη, δίκτυο κλειστό', async () => {
  mode = 'new'; calls.length = 0;
  await M.__testCheck();
  calls.length = 0;
  await M.__testDecline();
  assert.ok(!calls.includes('download'));
  assert.equal(calls[calls.length - 1], 'close');
});
test('αποτυχία ελέγχου → αποτέλεσμα σφάλματος, δίκτυο κλειστό', async () => {
  mode = 'fail'; calls.length = 0;
  await M.__testCheck();
  assert.equal(M.__testState().stage, 'result');
  assert.equal(calls[0], 'open');
  assert.equal(calls[calls.length - 1], 'close');
});
