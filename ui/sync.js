/* LAN sync UI/ροές: PQ pairing → key-envelope transfer → newest-wins merge.
 * Δίκτυο μόνο με ρητή συγκατάθεση· αυτόματο cut σε κάθε έξοδο. */
import { partyKeys, hello, senderKey, receiverKey, sealTransfer, openTransfer, mergeTransfer } from './core/sync.js';
const S = { role: null, keys: null, key: null, token: '', addr: '', status: 'Ανενεργό.', counts: null };
let D = null;
export function initSync(deps) { D = deps; }
const U = () => (D && D.U) || window.Capacitor?.Plugins;
const set = (id, fn) => { if (typeof document === 'undefined') return; const el = document.getElementById(id); if (el) fn(el); };
const stat = t => { S.status = t; set('sy_stat', el => { el.textContent = t; }); };
function randToken() { const a = new Uint8Array(16); crypto.getRandomValues(a); return Array.from(a, b => b.toString(16).padStart(2, '0')).join(''); }
export function syncCabinet() {
  return '<div class="row"><button class="btn small" id="sy_recv">Λήπτης</button><button class="btn small" id="sy_send">Αποστολέας</button><button class="btn small warn" id="sy_stop">Στοπ</button></div>' +
    '<div class="row"><input type="text" id="sy_addr" placeholder="ip:port του λήπτη"></div>' +
    '<div class="row"><input type="text" id="sy_token" placeholder="token λήπτη"></div>' +
    '<p class="muted" id="sy_stat">' + S.status + '</p>';
}
async function cut() { const u = U(); if (!u) return; try { await u.SyncServer.stop(); } catch {} try { await u.IntranetUpdater.netClose(); } catch {} }
async function startReceiver() {
  const u = U(); if (!u) { stat('Μόνο σε συσκευή.'); return; }
  try {
    await u.IntranetUpdater.netOpen();
    S.keys = await partyKeys(); S.key = null; S.token = randToken(); S.role = 'recv';
    const r = await u.SyncServer.start({ token: S.token, port: 0 });
    S.addr = r.ip + ':' + r.port;
    stat('Αναμονή: ' + S.addr + ' · token ' + S.token);
    u.SyncServer.addListener('request', e => { handleReq(e).catch(err => stat('Σφάλμα: ' + err.message)); });
  } catch (e) { await cut(); stat('Αποτυχία: ' + (e.message || e)); }
}
export async function handleReq(e) {
  const u = U();
  const reply = (body, status) => u.SyncServer.respond({ id: e.id, status: status || 200, body: typeof body === 'string' ? body : JSON.stringify(body) });
  if (e.path === 'hello') return reply(hello(S.keys));
  if (e.path === 'key') {
    const b = JSON.parse(e.body);
    S.key = await receiverKey(S.keys, b.ct, b.xpk);
    return reply({ ok: true });
  }
  if (e.path === 'data') {
    if (!S.key) return reply({ error: 'no key' }, 409);
    const remote = await openTransfer(e.body, S.key);
    const merged = await mergeTransfer(D.store.exportData(), remote);
    await D.store.replaceAll(merged, 'sync');
    S.counts = { items: (merged.items || []).filter(i => !i.deleted).length };
    stat('Ελήφθησαν + συγχωνεύτηκαν: ' + S.counts.items + ' αντικείμενα. Η σύνδεση κόπηκε.');
    await reply({ ok: true, counts: S.counts });
    await cut();
    if (D.render) D.render();
    return;
  }
  return reply({ error: 'unknown' }, 404);
}
async function startSender() {
  const u = U(); if (!u) { stat('Μόνο σε συσκευή.'); return; }
  const addr = (document.getElementById('sy_addr') || {}).value || S.addr;
  const token = (document.getElementById('sy_token') || {}).value || S.token;
  if (!addr || !token) { stat('Βάλε ip:port και token του λήπτη.'); return; }
  try {
    await u.IntranetUpdater.netOpen();
    S.role = 'send';
    const base = 'http://' + addr + '/intranet-sync/' + token + '/';
    stat('Pairing…');
    const h = await u.IntranetUpdater.syncPost({ url: base + 'hello', body: '' });
    if (h.status !== 200) throw new Error('hello HTTP ' + h.status);
    const s = await senderKey(h.text);
    const k = await u.IntranetUpdater.syncPost({ url: base + 'key', body: JSON.stringify({ ct: s.ct, xpk: s.xpk }) });
    if (k.status !== 200) throw new Error('key HTTP ' + k.status);
    stat('Αποστολή…');
    const enc = await sealTransfer(D.store.exportData(), s.key);
    const d = await u.IntranetUpdater.syncPost({ url: base + 'data', body: enc });
    if (d.status !== 200) throw new Error('data HTTP ' + d.status);
    S.counts = JSON.parse(d.text).counts;
    stat('Εστάλησαν: ' + (S.counts ? S.counts.items : '?') + ' αντικείμενα. Η σύνδεση κόπηκε.');
  } catch (e) { stat('Αποτυχία: ' + (e.message || e)); }
  finally { await cut(); }
}
async function stop() { await cut(); S.role = null; stat('Σταμάτησε. Η σύνδεση κόπηκε.'); }
export function wireSync() {
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
  on('sy_recv', startReceiver);
  on('sy_send', startSender);
  on('sy_stop', stop);
}
export function __testState() { return S; }
export async function __testReceiver() { await startReceiver(); }
export async function __testSender(addr, token) { S.addr = addr; S.token = token; await startSender(); }
