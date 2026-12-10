/* Κρυπτογράφηση backup: ΜΙΑ υλοποίηση (Rust crate σε wasm).
 * v2 = Argon2id(64MiB,t3,p1) + AES-256-GCM· το v1 (PBKDF2-150k) ανοίγει ακόμα.
 * Σε Node (δοκιμές) το wasm φορτώνεται από bytes· στον browser από το ίδιο URL. */
import init, { seal, open } from '../vendor/intranet-core/intranet_core.js';
let ready = null;
function ensure() {
  if (!ready) {
    ready = (async () => {
      const url = new URL('../vendor/intranet-core/intranet_core_bg.wasm', import.meta.url);
      if (globalThis.process && globalThis.process.versions && globalThis.process.versions.node) {
        const { readFile } = await import('node:fs/promises');
        const { fileURLToPath } = await import('node:url');
        await init(await readFile(fileURLToPath(url)));
      } else {
        await init(url);
      }
      return { seal, open };
    })();
  }
  return ready;
}
export async function encryptBackup(json, pass) { const c = await ensure(); return c.seal(json, pass); }
export async function decryptBackup(text, pass) { const c = await ensure(); return c.open(text, pass); }
