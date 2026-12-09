import { normalizeStamps, softDelete, restore, uid } from './model.js';

export const STORES = ['creators', 'categories', 'items', 'snapshots', 'links', 'collections'];
const DATA_STORES = ['creators', 'categories', 'items', 'links', 'collections'];
const MAX_RECORDS = 50000;
export const MAX_SNAPSHOTS = 10;

export function validateData(d) {
  if (!d || typeof d !== 'object') throw new Error('Μη έγκυρα δεδομένα.');
  for (const k of ['creators', 'categories', 'items'])
    if (!Array.isArray(d[k])) throw new Error('Λείπει πίνακας: ' + k);
  const total = ['creators', 'categories', 'items'].reduce((n, k) => n + d[k].length, 0);
  if (total > MAX_RECORDS) throw new Error('Πάρα πολλές εγγραφές.');
  const out = {};
  for (const k of ['creators', 'categories', 'items']) out[k] = d[k].map(normalizeStamps);
  out.links = Array.isArray(d.links) ? d.links.filter(l => l && typeof l.sha256 === 'string') : [];
  out.collections = Array.isArray(d.collections) ? d.collections.map(normalizeStamps) : [];
  return out;
}

export class Store {
  constructor(adapter) {
    this.a = adapter;
    this.data = { creators: [], categories: [], items: [], links: [], collections: [] };
    this.snapshots = [];
  }
  async load() {
    const [c, cat, it, sn, lk, co] = await Promise.all(STORES.map(s => this.a.all(s)));
    this.data = {
      creators: c.map(normalizeStamps),
      categories: cat.map(normalizeStamps),
      items: it.map(normalizeStamps),
      links: lk || [],
      collections: (co || []).map(normalizeStamps)
    };
    this.snapshots = sn || [];
    return this;
  }
  /* Κάθε μετάλλαξη: αντίγραφο ασφαλείας της μνήμης ΠΡΙΝ, rollback αν το batch πέσει. */
  async _mutate(kind, fn, ops) {
    const before = this.data[kind].slice();
    fn();
    try { await this.a.batch(ops); }
    catch (e) { this.data[kind] = before; throw e; }
  }
  async upsert(kind, rec) {
    if (!DATA_STORES.includes(kind)) throw new Error('Άγνωστος πίνακας: ' + kind);
    const list = this.data[kind];
    await this._mutate(kind, () => {
      const i = list.findIndex(r => r.id === rec.id);
      if (i >= 0) list[i] = rec; else list.push(rec);
    }, [{ type: 'put', store: kind, value: rec }]);
    return rec;
  }
  /* Μαζική εγγραφή: ΕΝΑ batch αντί για N transactions (boot migrations). */
  async bulkUpsert(kind, recs) {
    if (!DATA_STORES.includes(kind)) throw new Error('Άγνωστος πίνακας: ' + kind);
    if (!recs.length) return recs;
    const list = this.data[kind];
    await this._mutate(kind, () => {
      for (const rec of recs) {
        const i = list.findIndex(r => r.id === rec.id);
        if (i >= 0) list[i] = rec; else list.push(rec);
      }
    }, recs.map(r => ({ type: 'put', store: kind, value: r })));
    return recs;
  }
  async setLink(sha, url, rawUrl) {
    if (!sha) throw new Error('Λείπει sha256.');
    const now = new Date().toISOString();
    const existing = this.data.links.find(l => l.sha256 === sha);
    const rec = existing
      ? { ...existing, url, rawUrl: rawUrl || url, updatedAt: now }
      : { id: uid(), sha256: sha, url, rawUrl: rawUrl || url, createdAt: now, updatedAt: now };
    await this._mutate('links', () => {
      const i = this.data.links.findIndex(l => l.sha256 === sha);
      if (i >= 0) this.data.links[i] = rec; else this.data.links.push(rec);
    }, [{ type: 'put', store: 'links', value: rec }]);
    return rec;
  }
  getLink(sha) { return this.data.links.find(l => l.sha256 === sha) || null; }
  async delete(kind, id) {
    const list = this.data[kind];
    const i = list.findIndex(r => r.id === id);
    if (i < 0) throw new Error('Δεν υπάρχει εγγραφή.');
    const tomb = softDelete(list[i]);
    await this._mutate(kind, () => { list[i] = tomb; }, [{ type: 'put', store: kind, value: tomb }]);
    return tomb;
  }
  async undoDelete(kind, id) {
    const list = this.data[kind];
    const i = list.findIndex(r => r.id === id);
    if (i < 0) throw new Error('Δεν υπάρχει εγγραφή.');
    const live = restore(list[i]);
    await this._mutate(kind, () => { list[i] = live; }, [{ type: 'put', store: kind, value: live }]);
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
  /* Η επαναφορά αφήνει ΠΡΩτα δικό της snapshot — αλλιώς μια λάθος επαναφορά δεν αναιρείται. */
  async restoreSnapshot(id) {
    const s = this.snapshots.find(x => x.id === id);
    if (!s) throw new Error('Δεν υπάρχει snapshot.');
    return this.replaceAll(s.data, 'Πριν την επαναφορά: ' + s.reason);
  }
  exportData() { return JSON.parse(JSON.stringify(this.data)); }
  live(kind) { return this.data[kind].filter(r => !r.deleted); }
}
