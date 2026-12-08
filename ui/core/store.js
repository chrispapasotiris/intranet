import { normalizeStamps, softDelete, restore, uid } from './model.js';

export const STORES = ['creators', 'categories', 'items', 'snapshots'];
const DATA_STORES = ['creators', 'categories', 'items'];
const MAX_RECORDS = 50000;
export const MAX_SNAPSHOTS = 10;

export function validateData(d) {
  if (!d || typeof d !== 'object') throw new Error('Μη έγκυρα δεδομένα.');
  for (const k of DATA_STORES)
    if (!Array.isArray(d[k])) throw new Error('Λείπει πίνακας: ' + k);
  const total = DATA_STORES.reduce((n, k) => n + d[k].length, 0);
  if (total > MAX_RECORDS) throw new Error('Πάρα πολλές εγγραφές.');
  const out = {};
  for (const k of DATA_STORES) out[k] = d[k].map(normalizeStamps);
  return out;
}

export class Store {
  constructor(adapter) {
    this.a = adapter;
    this.data = { creators: [], categories: [], items: [] };
    this.snapshots = [];
  }
  async load() {
    const [c, cat, it, sn] = await Promise.all(STORES.map(s => this.a.all(s)));
    this.data = {
      creators: c.map(normalizeStamps),
      categories: cat.map(normalizeStamps),
      items: it.map(normalizeStamps)
    };
    this.snapshots = sn || [];
    return this;
  }
  async upsert(kind, rec) {
    if (!DATA_STORES.includes(kind)) throw new Error('Άγνωστος πίνακας: ' + kind);
    const list = this.data[kind];
    const i = list.findIndex(r => r.id === rec.id);
    if (i >= 0) list[i] = rec; else list.push(rec);
    await this.a.batch([{ type: 'put', store: kind, value: rec }]);
    return rec;
  }
  async delete(kind, id) {
    const list = this.data[kind];
    const i = list.findIndex(r => r.id === id);
    if (i < 0) throw new Error('Δεν υπάρχει εγγραφή.');
    const tomb = softDelete(list[i]);
    list[i] = tomb;
    await this.a.batch([{ type: 'put', store: kind, value: tomb }]);
    return tomb;
  }
  async undoDelete(kind, id) {
    const list = this.data[kind];
    const i = list.findIndex(r => r.id === id);
    if (i < 0) throw new Error('Δεν υπάρχει εγγραφή.');
    const live = restore(list[i]);
    list[i] = live;
    await this.a.batch([{ type: 'put', store: kind, value: live }]);
    return live;
  }
  async snapshot(reason) {
    const snap = {
      id: uid(), at: new Date().toISOString(),
      reason: String(reason).slice(0, 40),
      data: JSON.parse(JSON.stringify(this.data))
    };
    await this.a.batch([{ type: 'put', store: 'snapshots', value: snap }]);
    this.snapshots.push(snap);
    const keep = this.snapshots.slice().sort((a, b) => b.at.localeCompare(a.at)).slice(0, MAX_SNAPSHOTS);
    const drop = this.snapshots.filter(s => !keep.includes(s));
    if (drop.length) {
      await this.a.batch(drop.map(s => ({ type: 'delete', store: 'snapshots', key: s.id })));
      this.snapshots = keep;
    }
    return snap;
  }
  async replaceAll(data, reason) {
    const clean = validateData(data);
    if (reason) await this.snapshot(reason);
    const ops = DATA_STORES.map(s => ({ type: 'clear', store: s }));
    for (const s of DATA_STORES)
      for (const r of clean[s]) ops.push({ type: 'put', store: s, value: r });
    await this.a.batch(ops);
    this.data = clean;
    return clean;
  }
  async restoreSnapshot(id) {
    const s = this.snapshots.find(x => x.id === id);
    if (!s) throw new Error('Δεν υπάρχει snapshot.');
    return this.replaceAll(s.data, null);
  }
  exportData() { return JSON.parse(JSON.stringify(this.data)); }
  live(kind) { return this.data[kind].filter(r => !r.deleted); }
}
