/* Ενημέρωση από topbar βελάκι. Ροή: συγκατάθεση δικτύου → ΕΛΕΓΧΟΣ (χωρίς μπάρα) →
 * αν δεν υπάρχει νεότερη: «Είσαι ενημερωμένος» και τέλος· αν υπάρχει: ΠΡΟΣΦΟΡΑ με
 * ρητή ερώτηση «Ενημέρωση τώρα;» → μόνο τότε λήψη με μπάρα → εγκατάσταση → αυτόματο cut. */
import init, { pq_dsa_verify } from './vendor/intranet-core/intranet_core.js';
import { releaseAssetDigest } from './core/updatedigest.js';
import { APP_VERSION } from './version.js';
import { esc } from './core/escape.js';
const REPO = 'chrispapasotiris/intranet';
const U = () => window.Capacitor?.Plugins?.IntranetUpdater;
const S = { open: false, stage: 'consent', msg: '', offer: null, received: 0, total: 0 };
let ready = null;
function core() {
  if (!ready) ready = (async () => {
    const url = new URL('./vendor/intranet-core/intranet_core_bg.wasm', import.meta.url);
    if (globalThis.process && globalThis.process.versions && globalThis.process.versions.node) {
      const { readFile } = await import('node:fs/promises');
      const { fileURLToPath } = await import('node:url');
      await init(await readFile(fileURLToPath(url)));
    } else await init(url);
    return { pq_dsa_verify };
  })();
  return ready;
}
export function cmpVer(a, b) {
  const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return d < 0 ? -1 : 1; }
  return 0;
}
export function updaterBadge() { return S.offer ? '1' : ''; }
function badge() { const b = document.getElementById('upbadge'); if (b) b.textContent = updaterBadge(); }
function paint() {
  const f = document.getElementById('upfill');
  if (f) f.style.width = (S.total > 0 ? Math.round(S.received * 100 / S.total) : 0) + '%';
  const mb = document.getElementById('upmb');
  if (mb) mb.textContent = (S.received / 1048576).toFixed(1) + ' / ' + (S.total > 0 ? (S.total / 1048576).toFixed(1) : '…') + ' MB';
  const m = document.getElementById('upmsg');
  if (m) m.textContent = S.msg;
}
function panel() {
  document.getElementById('uppanel')?.remove();
  document.getElementById('upscrim')?.remove();
  if (!S.open) return;
  const root = document.getElementById('overlayroot') || document.body;
  const scrim = document.createElement('div');
  scrim.className = 'upscrim'; scrim.id = 'upscrim';
  const p = document.createElement('div');
  p.className = 'uppanel'; p.id = 'uppanel';
  let body = '', foot = '';
  if (S.stage === 'consent') {
    body = 'Το Intranet είναι <strong>offline</strong>. Για να ελέγξει αν υπάρχει ενημέρωση χρειάζεται <strong>προσωρινή</strong> πρόσβαση στο διαδίκτυο. Μόλις ολοκληρωθεί ο έλεγχος ή η λήψη, η σύνδεση <strong>κόβεται αυτόματα</strong>.<div class="upnote">Έκδοση τώρα: ' + APP_VERSION + '</div>';
    foot = '<button class="btn small" id="upno">Όχι</button><button class="btn small" id="upyes">Ναι, έλεγχος τώρα</button>';
  } else if (S.stage === 'checking') {
    body = '<div class="uprow"><div class="upspin"></div><div id="upmsg">' + esc(S.msg) + '</div></div>';
    foot = '<button class="btn small warn" id="upcancel">Ακύρωση</button>';
  } else if (S.stage === 'offer') {
    const o = S.offer;
    body = '<div class="upoffer"><strong>Νέα έκδοση ' + esc(o.tag) + '</strong><span>τώρα ' + APP_VERSION + '</span></div>' +
      (o.notes ? '<p class="upnotes">' + esc(o.notes) + '</p>' : '') +
      '<div class="upnote">' + (o.size > 0 ? (o.size / 1048576).toFixed(1) + ' MB · ' : '') + 'υπογραφή ML-DSA OK · digest OK</div>' +
      '<div class="upask">Θες να κάνεις ενημέρωση τώρα;</div>';
    foot = '<button class="btn small" id="upno">Όχι τώρα</button><button class="btn small" id="upgo">Ενημέρωση τώρα</button>';
  } else if (S.stage === 'downloading') {
    body = '<div id="upmsg">' + S.msg + '</div><div class="upbar"><span id="upfill"></span></div><div class="upnote" id="upmb"></div>';
    foot = '<button class="btn small warn" id="upcancel">Ακύρωση</button>';
  } else if (S.stage === 'installing') {
    body = '<div class="uprow"><div class="upspin"></div><div id="upmsg">' + esc(S.msg) + '</div></div>';
    foot = '';
  } else {
    body = '<div id="upmsg">' + S.msg + '</div><div class="upnote">Η πρόσβαση στο διαδίκτυο είναι πλέον κλειστή.</div>';
    foot = '<button class="btn small" id="upclose">Κλείσιμο</button>';
  }
  p.innerHTML = '<div class="uphead"><strong>Ενημέρωση Intranet</strong><button class="upx" id="upx" aria-label="Κλείσιμο">×</button></div><div class="upbody">' + body + '</div><div class="upfoot">' + foot + '</div>';
  root.appendChild(scrim); root.appendChild(p);
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
  on('upx', () => { if (S.stage === 'downloading') cancel(); else close(); });
  on('upno', () => { if (S.stage === 'offer') decline(); else close(); });
  on('upclose', close);
  on('upyes', run);
  on('upgo', confirm);
  on('upcancel', cancel);
  paint();
}
function close() { S.open = false; panel(); }
async function cut() { const u = U(); if (u) await u.netClose().catch(() => {}); }
async function decline() { await cut(); close(); }
async function cancel() {
  const u = U();
  if (u) await u.cancel().catch(() => {});
  await cut();
  S.stage = 'result'; S.msg = 'Ακυρώθηκε από εσένα. Η σύνδεση κόπηκε.'; panel();
}
async function run() {
  const u = U();
  if (!u) { S.stage = 'result'; S.msg = 'Ο updater ζει μόνο στη συσκευή.'; panel(); return; }
  S.stage = 'checking'; S.msg = 'Άνοιγμα προσωρινής σύνδεσης…'; panel();
  try {
    await u.netOpen();
    S.msg = 'Έλεγχος στο GitHub…'; paint();
    const r = await u.fetchText({ url: 'https://api.github.com/repos/' + REPO + '/releases/latest' });
    if (!r.ok) throw new Error('GitHub HTTP ' + r.status);
    const rel = JSON.parse(r.text);
    const tag = String(rel.tag_name || '');
    if (cmpVer(tag.replace(/^v/, ''), APP_VERSION) <= 0) {
      S.offer = null; badge();
      S.stage = 'result'; S.msg = 'Είσαι ενημερωμένος (' + APP_VERSION + '). Δεν υπάρχει νεότερη έκδοση.'; panel();
      return;
    }
    const sha = releaseAssetDigest(rel, tag, 'app-release.apk');
    const base = 'https://github.com/' + REPO + '/releases/download/' + tag + '/';
    S.msg = 'Επαλήθευση υπογραφής ML-DSA…'; paint();
    const sums = await u.fetchText({ url: base + 'SHA256SUMS' });
    const sig = await u.fetchText({ url: base + 'SHA256SUMS.mldsa' });
    if (!sums.ok || !sig.ok) throw new Error('Λείπουν SHA256SUMS ή υπογραφή.');
    const vk = (await (await fetch('./release-vk.json')).json()).vk;
    const c = await core();
    if (!c.pq_dsa_verify(vk, new TextEncoder().encode(sums.text), sig.text.trim())) throw new Error('Η ML-DSA υπογραφή ΑΠΕΤΥΧΕ.');
    const line = sums.text.split(/\r?\n/).find(l => l.includes('app-release.apk'));
    if (!line || line.trim().split(/\s+/)[0].toLowerCase() !== sha) throw new Error('Ασυμφωνία digest/SHA256SUMS.');
    const asset = (rel.assets || []).find(a => a.name === 'app-release.apk');
    S.offer = { tag, sha, url: base + 'app-release.apk', size: asset && asset.size ? asset.size : 0, notes: String(rel.body || '').replace(/[#*`]/g, '').slice(0, 280) };
    S.stage = 'offer'; panel(); badge();
  } catch (e) {
    S.stage = 'result'; S.msg = (e && e.message ? e.message : String(e)); panel();
  } finally {
    await cut();
  }
}
async function confirm() {
  const u = U();
  if (!u || !S.offer) return;
  const o = S.offer;
  S.stage = 'downloading'; S.received = 0; S.total = o.size; S.msg = 'Λήψη ' + o.tag + '…'; panel();
  try {
    await u.netOpen();
    const can = await u.canInstall();
    if (!can.allowed) { await u.openInstallSettings(); throw new Error('Δώσε άδεια άγνωστων πηγών και ξαναπάτα «Ενημέρωση τώρα».'); }
    u.addListener('progress', e => { S.received = e.received; S.total = e.total || o.size; paint(); });
    const done = await u.download({ url: o.url, filename: 'intranet-' + o.tag + '.apk', sha256: o.sha });
    S.received = done.received; S.total = done.total || o.size;
    S.stage = 'installing'; S.msg = 'Ελήφθη + επαληθεύτηκε. Εγκατάσταση…'; panel();
    await cut();
    await u.install();
    S.offer = null; badge();
    S.stage = 'result'; S.msg = 'Η εγκατάσταση ξεκίνησε. Η σύνδεση κόπηκε.'; panel();
  } catch (e) {
    await cut();
    S.stage = 'result'; S.msg = (e && e.message ? e.message : String(e)) + ' Η σύνδεση κόπηκε.'; panel();
  } finally {
    await cut();
  }
}
export function wireUpdater() {
  const b = document.getElementById('upbtn');
  if (b) b.onclick = () => { S.open = true; S.stage = 'consent'; panel(); };
  badge();
}
export async function __testCheck() { await run(); }
export async function __testConfirm() { await confirm(); }
export async function __testDecline() { await decline(); }
export function __testState() { return S; }
