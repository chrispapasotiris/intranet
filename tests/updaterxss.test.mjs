import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import init, { pq_dsa_keygen, pq_dsa_sign } from '../ui/vendor/intranet-core/intranet_core.js';
await init({ module_or_path: await readFile(fileURLToPath(new URL('../ui/vendor/intranet-core/intranet_core_bg.wasm', import.meta.url))) });
const dom = new JSDOM('<!doctype html><html><body><div id="overlayroot"></div><button id="upbtn"><span id="upbadge"></span></button></body></html>', { url: 'https://localhost/' });
const w = dom.window;
const def = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
def('window', w); def('document', w.document);
const kp = JSON.parse(pq_dsa_keygen());
const SHA = 'cd'.repeat(32);
const SUMS = SHA + '  app-release.apk\n';
const SIG = pq_dsa_sign(kp.sk, new TextEncoder().encode(SUMS));
global.fetch = async () => ({ json: async () => ({ vk: kp.vk }) });
const PAYLOAD = '<img src=x onerror="window.__pwned=1">';
w.Capacitor = { Plugins: { IntranetUpdater: {
  netOpen: async () => {}, netClose: async () => {},
  fetchText: async ({ url }) => {
    if (url.includes('/releases/latest')) return { ok: true, text: JSON.stringify({ tag_name: 'v99.0.0', body: PAYLOAD, assets: [{ name: 'app-release.apk', state: 'uploaded', digest: 'sha256:' + SHA, size: 1 }] }) };
    if (url.endsWith('SHA256SUMS')) return { ok: true, text: SUMS };
    if (url.endsWith('.mldsa')) return { ok: true, text: SIG };
    return { ok: false, status: 404, text: '' };
  },
  canInstall: async () => ({ allowed: true }), openInstallSettings: async () => {},
  cancel: async () => {}, addListener: () => {}, download: async () => ({ received: 1, total: 1 }), install: async () => {},
} } };
const M = await import('../ui/updater.js');
test('remote release notes δεν εκτελούνται: escaped στο panel', async () => {
  M.wireUpdater();
  document.getElementById('upbtn').click();
  await M.__testCheck();
  const html = document.getElementById('uppanel').innerHTML;
  assert.ok(!html.includes('<img src=x'), 'το payload δεν πρέπει να υπάρχει ως markup');
  assert.ok(html.includes('&lt;img'), 'το payload πρέπει να είναι escaped');
  assert.equal(w.__pwned, undefined);
});
