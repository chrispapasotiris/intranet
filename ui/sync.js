/* LAN sync: PQ pairing → key-envelope transfer → newest-wins merge.
 * Ζει σε κουμπί topbar (κυκλικα βελακια) + δικό του panel, ΟΧΙ σε ντουλάπα.
 * Δίκτυο μόνο με ρητή συγκατάθεση· αυτόματο cut σε κάθε έξοδο. */
import { partyKeys, hello, senderKey, receiverKey, sealTransfer, openTransfer, mergeTransfer } from './core/sync.js';
const S = { open: false, role: null, keys: null, key: null, token: '', addr: '', addrIn: '', tokenIn: '', status: 'Ανενεργό.', counts: null };
let D = null;
export function initSync(deps) { D = deps; }
const U = () => (D && D.U) || window.Capacitor?.Plugins;
export function syncBadge() { return S.role === 'recv' ? '1' : ''; }
function badge() { const b = document.getElementById('sybadge'); if (b) b.textContent = syncBadge(); }
function panel() {
  if (typeof document === 'undefined') return;
  document.getElementById('sypanel')?.remove();
  document.getElementById('syscrim')?.remove();
  if (!S.open) { badge(); return; }
  const root = document.getElementById('overlayroot') || document.body;
  const scrim = document.createElement('div');
  scrim.className = 'upscrim'; scrim.id = 'syscrim';
  const p = document.createElement('div');
  p.className = 'uppanel'; p.id = 'sypanel';
  const body =
    '<div class="row"><button class="btn small" id="sy_recv">Λήπτης</button><button class="btn small" id="sy_send">Αποστολέας</button><button class="btn small warn" id="sy_stop">Στοπ</button></div>' +
    '<div class="row"><input type="text" id="sy_addr" placeholder="ip:port του λήπτη" value="' + (S.addrIn || '') + '"></div>' +
    '<div class="row"><input type="text" id="sy_token" placeholder="token λήπτη" value="' + (S.tokenIn || '') + '"></div>' +
    (S.role === 'recv' && S.addr ? '<div class="upnote">Δώσε στο άλλο μηχάνημα:<br><strong>' + S.addr + '</strong><br>token: <strong>' + S.token + '</strong></div>' : '') +
    '<p class="muted" id="sy_stat">' + S.status + '</p>';
  p.innerHTML = '<div class="uphead"><strong>Συγχρονισμός LAN</strong><button class="upx" id="sy_x" aria-label="Κλείσιμο">×</button></div><div class="upbody">' + body + '</div><div class="upfoot"><button class="btn small" id="sy_close">Κλείσιμο</button></div>';
  root.appendChild(scrim); root.appendChild(p);
  const on = (id, fn) => { const el = document.getElementById(id); if (el) fn(el); };
  on('sy_x', () => { S.open = false; panel(); });
  on('sy_close', () => { S.open = false; panel(); });
  on('sy_recv', startReceiver);
  on('sy_send', startSender);
  on('sy_stop', stop);
  const ai = document.getElementById('sy_addr'); if (ai) ai.oninput = e => { S.addrIn = e.target.value; };
  const ti = document.getElementById('sy_token'); if (ti) ti.oninput = e => { S.tokenIn = e.target.value; };
  badge();
}
const stat = t => { S.status = t; const el = typeof document !== 'undefined' && document.getElementById('sy_stat'); if (el) el.textContent = t; };
function randToken() { const a = new Uint8Array(16); crypto.getRandomValues(a); return Array.from(a, b => b.toString(16).padStart(2, '0')).join(''); }
async function cut() { const u = U(); if (!u) return; try { await u.SyncServer.stop(); } catch {} try { await u.IntranetUpdater.netClose(); } catch {} }
async function startReceiver() {
  const u = U(); if (!u) { stat('Μόνο σε συσκευή.'); panel(); return; }
  try {
    await u.IntranetUpdater.netOpen();
    S.keys = await partyKeys(); S.key = null; S.token = randToken(); S.role = 'recv';
    const r = await u.SyncServer.start({ token: S.token, port: 0 });
    S.addr = r.ip + ':' + r.port;
    stat('Αναμονή αποστολέα…');
    panel();
    u.SyncServer.addListener('request', e => { handleReq(e).catch(err => { stat('Σφάλμα: ' + err.message); panel(); }); });
  } catch (e) { await cut(); S.role = null; stat('Αποτυχία: ' + (e.message || e)); panel(); }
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
    S.role = null;
    panel();
    if (D.render) D.render();
    return;
  }
  return reply({ error: 'unknown' }, 404);
}
async function startSender() {
  const u = U(); if (!u) { stat('Μόνο σε συσκευή.'); panel(); return; }
  const addr = S.addrIn || S.addr, token = S.tokenIn || S.token;
  if (!addr || !token) { stat('Βάλε ip:port και token του λήπτη.'); panel(); return; }
  try {
    await u.IntranetUpdater.netOpen();
    S.role = 'send'; panel();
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
  finally { await cut(); S.role = null; panel(); }
}
async function stop() { await cut(); S.role = null; stat('Σταμάτησε. Η σύνδεση κόπηκε.'); panel(); }
export function wireSync() {
  const b = document.getElementById('sybtn');
  if (b) b.onclick = () => { S.open = true; panel(); };
  badge();
}
export function __testState() { return S; }
export async function __testReceiver() { await startReceiver(); }
export async function __testSender(addr, token) { S.addrIn = addr; S.tokenIn = token; await startSender(); }
