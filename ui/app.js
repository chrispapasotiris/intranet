import { Store } from './core/store.js';
import { memoryAdapter } from './core/memory-adapter.js';
import { idbAdapter } from './storage-idb.js';
import { sealBackup, openBackup } from './core/backup.js';
import { createCreator, createItem } from './core/model.js';
import { findDuplicate, fmtSize, fmtDur } from './core/dedupe.js';

const app = document.getElementById('app');
const adapter = ('indexedDB' in globalThis) ? idbAdapter() : memoryAdapter();
const store = await new Store(adapter).load();
let query = '';
let moveEnabled = true;
let busy = false;

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const P = () => window.Capacitor?.Plugins;
const conv = p => window.Capacitor?.convertFileSrc ? window.Capacitor.convertFileSrc(p) : p;
const creatorName = id => (store.data.creators.find(c => c.id === id) || {}).username || '—';
const isMedia = i => i.kind === 'video' || i.kind === 'image';

function render(msg) {
  const creators = store.live('creators');
  const items = store.live('items').filter(i =>
    !query || (i.title + ' ' + creatorName(i.creatorId)).toLowerCase().includes(query.toLowerCase()));
  app.innerHTML =
    '<div class="card"><h1>Intranet</h1>' +
    '<p class="muted">Δημιουργοί: ' + creators.length + ' · Αντικείμενα: ' + store.live('items').length + ' · Snapshots: ' + store.snapshots.length + '</p>' +
    '<input type="search" id="q" placeholder="Αναζήτηση τίτλου ή δημιουργού…" value="' + esc(query) + '">' +
    '<div class="row"><button id="exp" class="btn">Εξαγωγή</button><button id="imp" class="btn">Εισαγωγή αντιγράφου</button></div>' +
    '<p class="muted" id="msg">' + esc(msg || '') + '</p></div>' +

    '<div class="card"><h2>Δημιουργοί</h2>' +
    '<div class="row"><input type="text" id="newc" placeholder="username π.χ. remy.engineering"><button id="addc" class="btn">Προσθήκη</button></div>' +
    creators.map(c => '<div class="item"><div>' + esc(c.username) + ' <span class="muted">· ' + store.live('items').filter(i => i.creatorId === c.id).length + ' αρχεία</span></div></div>').join('') +
    '</div>' +

    '<div class="card"><h2>Εισαγωγή media</h2>' +
    '<div class="row"><button id="pickv" class="btn">Πολλαπλή επιλογή</button><button id="pickf" class="btn">Ολόκληρος φάκελος</button></div>' +
    '<div class="row"><label class="check"><input type="checkbox" id="move"' + (moveEnabled ? ' checked' : '') + '> Μεταφορά — διαγραφή από την πηγή μετά την επιτυχή εισαγωγή</label></div>' +
    '<p class="muted">Βίντεο και εικόνες. Ζουν στο Android/data/app.intranet.mobile/files/· η απεγκατάσταση τα σβήνει, η ενημέρωση από πάνω ΟΧΙ.</p>' +
    '<div class="bar" id="bar" hidden><span id="fill"></span></div>' +
    '<p class="muted" id="prog"></p>' +
    '<div id="review"></div></div>' +

    '<div class="card"><h2>Εξαγωγή media πίσω</h2>' +
    '<p class="muted">Αντίγραφο ή μεταφορά όλων σε φάκελο της επιλογής σου, με επαλήθευση SHA-256 πριν διαγραφεί οτιδήποτε από εδώ.</p>' +
    '<div class="row"><button id="copyout" class="btn">Αντιγραφή σε φάκελο</button><button id="moveout" class="btn warn">Μεταφορά πίσω σε φάκελο</button></div>' +
    '<div class="bar out" id="bar2" hidden><span id="fill2"></span></div>' +
    '<p class="muted" id="prog2"></p></div>' +

    '<div class="card"><h2>Βιβλιοθήκη (' + items.length + ')</h2>' +
    (items.length ? items.map(i =>
      '<div class="item">' +
      (i.kind === 'image' && i.filePath ? '<img class="thumb" loading="lazy" src="' + esc(conv(i.filePath)) + '" alt="">' : '') +
      '<div><strong>' + esc(i.title) + '</strong><br>' +
      '<span class="muted">' + esc(creatorName(i.creatorId)) + ' · ' + (i.kind === 'image' ? 'εικόνα' : i.kind === 'video' ? 'βίντεο' : 'link') + ' · ' + fmtSize(i.sizeBytes) + (i.durationMs ? ' · ' + fmtDur(i.durationMs) : '') + '</span></div></div>').join('')
      : '<p class="muted">Κενή. Η βιβλιοθήκη είναι ο νέος χώρος των αρχείων σου.</p>') +
    '</div>';
  document.getElementById('q').oninput = e => { query = e.target.value; render(); const q = document.getElementById('q'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); };
  document.getElementById('exp').onclick = exportBackup;
  document.getElementById('imp').onclick = importBackup;
  document.getElementById('addc').onclick = async () => {
    const v = document.getElementById('newc').value.trim();
    if (!v) return;
    try { await store.upsert('creators', createCreator({ username: v })); render('Προστέθηκε: ' + v); }
    catch (e) { say(e.message); }
  };
  document.getElementById('pickv').onclick = () => startImport(false);
  document.getElementById('pickf').onclick = () => startImport(true);
  document.getElementById('move').onchange = e => { moveEnabled = e.target.checked; };
  document.getElementById('copyout').onclick = () => exportMedia(false);
  document.getElementById('moveout').onclick = () => exportMedia(true);
}
function say(m) { const el = document.getElementById('msg'); if (el) el.textContent = m; }
function progress(percent, label) {
  const bar = document.getElementById('bar'), fill = document.getElementById('fill'), pr = document.getElementById('prog');
  if (bar) bar.hidden = false;
  if (fill) fill.style.width = Math.max(0, Math.min(100, percent)) + '%';
  if (pr) pr.textContent = label;
}
function progress2(percent, label) {
  const bar = document.getElementById('bar2'), fill = document.getElementById('fill2'), pr = document.getElementById('prog2');
  if (bar) bar.hidden = false;
  if (fill) fill.style.width = Math.max(0, Math.min(100, percent)) + '%';
  if (pr) pr.textContent = label;
}

function askInReview(html) {
  return new Promise(resolve => {
    const box = document.getElementById('review');
    box.innerHTML = '<div class="card">' + html + '</div>';
    box.querySelectorAll('button[data-v]').forEach(b => { b.onclick = () => { box.innerHTML = ''; resolve(b.dataset.v); }; });
  });
}

async function startImport(folder) {
  if (busy) return;
  const Imp = P()?.Importer;
  if (!Imp) { say('Η εισαγωγή απαιτεί το native build στο κινητό.'); return; }
  busy = true;
  try {
    let files, folderName = '';
    if (folder) {
      const t = await Imp.pickFolder();
      folderName = (t.name || '').split(':').pop();
      files = (await Imp.listFolder({ treeUri: t.treeUri })).files;
    } else {
      files = (await Imp.pickVideos()).files;
    }
    if (!files.length) { say('Κενή επιλογή.'); return; }
    const username = await askInReview(
      '<h2>Δημιουργός για τα ' + files.length + ' αρχεία</h2>' +
      '<input type="text" id="cu" value="' + esc(folderName) + '" placeholder="username">' +
      '<div class="row"><button class="btn" data-v="ok">Συνέχεια</button><button class="btn" data-v="">Άκυρο</button></div>');
    if (username === '') return;
    const cu = document.getElementById('cu');
    const name = (cu ? cu.value : username).trim() || folderName || 'unknown';
    let creator = store.live('creators').find(c => c.username === name);
    if (!creator) creator = await store.upsert('creators', createCreator({ username: name }));
    progress(0, 'Μεταφορά 0/' + files.length);
    const listen = await Imp.addListener('progress', ev => {
      progress(ev.percent, (ev.fileDone ? 'Ολοκληρώθηκε: ' : 'Μεταφορά: ') + ev.name + ' (' + (ev.index + 1) + '/' + ev.total + ') ' + ev.percent + '%');
    });
    let res;
    try { res = await Imp.importFiles({ files }); }
    finally { await listen.remove(); }
    let committed = 0, skipped = 0, replaced = 0;
    for (const s of res.files) {
      const dup = findDuplicate(store.data.items, s);
      let action = 'commit';
      if (dup.type === 'exact') {
        action = await askInReview(
          '<h2>Διπλότυπο: ' + esc(s.name) + '</h2>' +
          '<p class="muted">Ίδιο SHA-256 με το «' + esc(dup.match.title) + '» — ίδιο περιεχόμενο με βεβαιότητα.</p>' +
          '<div class="row"><button class="btn warn" data-v="replace">Αντικατάσταση παλιού</button>' +
          '<button class="btn" data-v="keep">Διατήρηση παλιού</button></div>');
      }
      if (action === 'replace') {
        await Imp.deleteLibraryFile({ path: dup.match.filePath });
        await store.delete('items', dup.match.id);
        replaced++;
      }
      if (action === 'keep') {
        await Imp.deleteLibraryFile({ path: s.path });
        skipped++;
      } else {
        await store.upsert('items', createItem({
          kind: (s.mime || '').startsWith('image') ? 'image' : 'video',
          title: s.name, filePath: s.path, mime: s.mime, sizeBytes: s.size,
          durationMs: s.duration, sha256: s.sha256, creatorId: creator.id, status: 'imported'
        }));
        committed++;
      }
      if (moveEnabled) await Imp.deleteSource({ uri: s.uri }).catch(() => {});
      render();
    }
    progress(100, 'Τέλος: ' + committed + ' νέα, ' + replaced + ' αντικαταστάσεις, ' + skipped + ' διατηρήθηκαν.');
    say('Η μεταφορά ολοκληρώθηκε' + (moveEnabled ? '· η πηγή άδειασε.' : '.'));
  } catch (e) {
    say('Σφάλμα εισαγωγής: ' + (e.message || e));
  } finally { busy = false; }
}

async function exportMedia(move) {
  if (busy) return;
  const E = P()?.Exporter, Imp = P()?.Importer;
  if (!E || !Imp) { say('Η εξαγωγή απαιτεί το native build στο κινητό.'); return; }
  const media = store.live('items').filter(i => isMedia(i) && i.filePath);
  if (!media.length) { say('Δεν υπάρχουν media στη βιβλιοθήκη.'); return; }
  busy = true;
  try {
    const t = await E.pickDest();
    progress2(0, 'Εξαγωγή 0/' + media.length);
    const listen = await E.addListener('progress', ev => {
      progress2(ev.percent, 'Εξαγωγή: ' + ev.name + ' (' + (ev.index + 1) + '/' + ev.total + ') ' + ev.percent + '%');
    });
    let res;
    try {
      res = await E.exportFiles({
        treeUri: t.treeUri,
        files: media.map(v => ({ path: v.filePath, name: v.title, sha256: v.sha256, mime: v.mime }))
      });
    } finally { await listen.remove(); }
    if (move) {
      for (const v of media) {
        await Imp.deleteLibraryFile({ path: v.filePath });
        await store.delete('items', v.id);
      }
    }
    progress2(100, 'Τέλος: ' + res.files.length + ' αρχεία ' + (move ? 'μεταφέρθηκαν πίσω.' : 'αντιγράφηκαν.'));
    render(move ? 'Η βιβλιοθήκη άδειασε· τα αρχεία ζουν στον φάκελο προορισμού.' : 'Τα αντίγραφα είναι στον φάκελο προορισμού· τα πρωτότυπα μένουν εδώ.');
  } catch (e) {
    say('Σφάλμα εξαγωγής: ' + (e.message || e));
  } finally { busy = false; }
}

async function exportBackup() {
  try {
    const json = await sealBackup(store.exportData());
    const name = 'intranet-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    const pl = P();
    if (window.Capacitor?.isNativePlatform?.() && pl?.Filesystem && pl?.Share) {
      const w = await pl.Filesystem.writeFile({ path: name, data: json, directory: 'CACHE', encoding: 'utf8' });
      await pl.Share.share({ title: 'Αντίγραφο Intranet', url: w.uri, dialogTitle: 'Αποθήκευση αντιγράφου' });
      say('Το αντίγραφο γράφτηκε και διαμοιράστηκε.');
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      say('Το αντίγραφο κατέβηκε.');
    }
  } catch (e) { say('Αποτυχία εξαγωγής: ' + e.message); }
}

function importBackup() {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = async () => {
    const f = inp.files && inp.files[0];
    if (!f) return;
    try {
      const data = await openBackup(await f.text());
      await store.replaceAll(data, 'import');
      render('Εισαγωγή ολοκληρώθηκε· το προηγούμενο state σώθηκε σε snapshot.');
    } catch (e) { say('Απορρίφθηκε: ' + e.message); }
  };
  inp.click();
}

render();
