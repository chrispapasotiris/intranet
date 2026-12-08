import { STORES } from './store.js';

export function memoryAdapter() {
  let db = {};
  for (const s of STORES) db[s] = new Map();
  const clone = v => JSON.parse(JSON.stringify(v));
  return {
    async all(s) { return [...db[s].values()].map(clone); },
    async batch(ops) {
      const next = {};
      for (const s of STORES) next[s] = new Map(db[s]);
      for (const op of ops) {
        if (op.type === 'clear') next[op.store].clear();
        else if (op.type === 'put') next[op.store].set(op.value.id, clone(op.value));
        else if (op.type === 'delete') next[op.store].delete(op.key);
      }
      db = next;
    }
  };
}
