/* Κοινός loader: μία wasm υλοποίηση για crypto/sync/updater, Node και browser. */
import init, * as api from '../vendor/intranet-core/intranet_core.js';
let ready = null;
export function core() {
  if (!ready) ready = (async () => {
    const url = new URL('../vendor/intranet-core/intranet_core_bg.wasm', import.meta.url);
    if (globalThis.process && globalThis.process.versions && globalThis.process.versions.node) {
      const { readFile } = await import('node:fs/promises');
      const { fileURLToPath } = await import('node:url');
      await init({ module_or_path: await readFile(fileURLToPath(url)) });
    } else await init({ module_or_path: url });
    return api;
  })();
  return ready;
}
