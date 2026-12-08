import { STORES } from './core/store.js';
const DB = 'intranet', VER = 1;

export function idbAdapter() {
  let dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const req = indexedDB.open(DB, VER);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const s of STORES)
          if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
      };
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
    return dbp;
  }
  return {
    async all(s) {
      const db = await open();
      return new Promise((res, rej) => {
        const rq = db.transaction(s, 'readonly').objectStore(s).getAll();
        rq.onsuccess = () => res(rq.result);
        rq.onerror = () => rej(rq.error);
      });
    },
    async batch(ops) {
      const db = await open();
      return new Promise((res, rej) => {
        const tx = db.transaction(STORES, 'readwrite');
        tx.oncomplete = () => res();
        tx.onerror = () => rej(tx.error);
        tx.onabort = () => rej(tx.error || new Error('aborted'));
        for (const op of ops) {
          const st = tx.objectStore(op.store);
          if (op.type === 'clear') st.clear();
          else if (op.type === 'put') st.put(op.value);
          else st.delete(op.key);
        }
      });
    }
  };
}
