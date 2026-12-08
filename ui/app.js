import { Store } from './core/store.js';
import { memoryAdapter } from './core/memory-adapter.js';
import { idbAdapter } from './storage-idb.js';
import { sealBackup, openBackup } from './core/backup.js';
import { createCreator, createCategory, createItem } from './core/model.js';
import { findDuplicate, fmtSize, fmtDur } from './core/dedupe.js';

const app = document.getElementById('app');
const adapter = ('indexedDB' in globalThis) ? idbAdapter() : memoryAdapter();
const store = await new Store(adapter).load();

let drawerOpen = false, searchOpen = false, catPanel = false, viewer = null;
let query = '', currentId = null, catFilter = null, moveEnabled = true, busy = false;
let feedKind = 'video', undoSnap = null;
const openCab = { add: true, media: false, cats: false };
const cursors = new Map();
let bag = [];
let feedIO = null, pauseIO = null;

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const P = () => window.Capacitor?.Plugins;
const conv = p => window.Capacitor?.convertFileSrc ? window.Capacitor.convertFileSrc(p) : p;
const creator = id => store.data.creators.find(c => c.id === id) || null;
const catName = id => (store.data.categories.find(c => c.id === id) || {}).name || null;
const isMedia = i => i.kind === 'video' || i.kind === 'image';
const ICON_MENU = '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
const ICON_SEARCH = '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg>';
const ICON_FILM = '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14M17 5v14M3 10h4M3 14h4M17 10h4M17 14h4"/></svg>';
const ICON_IMG = '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4 18l5-5 3 3 4-4 4 4"/></svg>';

function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function matches(c) {
  if (catFilter && c.categoryId !== catFilter) return false;
  if (!query) return true;
  const q = query.toLowerCase();
  return (c.username + ' ' + (c.displayName || '')).toLowerCase().includes(q);
}
function feedCreators() {
  return currentId ? [creator(currentId)].filter(Boolean) : store.live('creators').filter(matches);
}
function itemsOf(c) { return store.live('items').filter(i => i.creatorId === c.id && i.kind === feedKind && i.filePath); }
/* Δίκαιη εναλλαγή: κάθε γύρος = ανακατεμένη σειρά δημιουργών· ένας ανά γύρο.
 * Μέσα στον δημιουργό: αυστηρά με τη σειρά· ο κύκλος του ξαναρχίζει μόνος του. */
function nextFeed() {
  const src = feedCreators().filter(c => itemsOf(c).length);
  if (!src.length) return null;
  bag = bag.filter(id => src.some(c => c.id === id));
  if (!bag.length) bag = shuffle(src.map(c => c.id));
  const id = bag.shift();
  const list = itemsOf(src.find(c => c.id === id));
  const key = id + ':' + feedKind;
  let cur = cursors.get(key) || 0;
  if (cur >= list.length) cur = 0;
  cursors.set(key, cur + 1);
  return list[cur];
}
function resetFeed() { bag = []; cursors.clear(); }

function render() {
  if (feedIO) { feedIO.disconnect(); feedIO = null; }
  if (pauseIO) { pauseIO.disconnect(); pauseIO = null; }
  const cur = creator(currentId);
  const cats = store.live('categories');
  const sugg = store.live('creators').filter(matches).slice(0, 8);
  app.innerHTML =
    '<div class="topbar">' +
    '<button class="icon-btn" id="menu" aria-label="Μενού">' + ICON_MENU + '</button>' +
    (searchOpen
      ? '<div class="searchwrap"><input id="q" type="text" placeholder="Όνομα δημιουργού…" value="' + esc(query) + '" autocomplete="off">' +
        '<div class="suggest">' + (sugg.length
          ? sugg.map(c => '<button data-open="' + c.id + '">' + esc(c.username) + (catName(c.categoryId) ? ' <span class="muted">· ' + esc(catName(c.categoryId)) + '</span>' : '') + '</button>').join('')
          : '<div class="muted">Κανένας δημιουργός ταιριάζει.</div>') + '</div></div>'
      : '<div class="brand">Intranet</div>') +
    '<button class="icon-btn" id="searchbtn" aria-label="Αναζήτηση">' + ICON_SEARCH + '</button>' +
    '<button class="icon-btn' + (feedKind === 'image' ? ' on' : '') + '" id="modebtn" aria-label="Εναλλαγή προβολής">' + (feedKind === 'video' ? ICON_FILM : ICON_IMG) + '</button>' +
    '<button class="chip right" id="catbtn">' + (catFilter ? esc(catName(catFilter) || 'Κατηγορία') : 'Κατηγορία: όλες') + '</button>' +
    '</div>' +

    (cur ? '<main>' + folderView(cur) + '</main>'
         : '<main class="hubmain"><div class="hub" id="hub">' + hubView() + '</div></main>') +

    (drawerOpen ? '<div class="scrim" id="scrim"></div>' : '') +
    '<div class="drawer' + (drawerOpen ? ' open' : '') + '" id="drawer">' +
    cabinet('add', 'Προσθήκη δημιουργού',
      '<input type="text" id="newc" placeholder="username">' +
      '<div class="row"><button class="btn" id="addc">Δημιουργία φακέλου</button></div>' +
      '<p class="muted">Φτιάχνεται ο φάκελός του· εκεί μεταφέρονται τα media του.</p>') +
    cabinet('media', 'Εισαγωγή / Εξαγωγή media',
      '<div class="row"><button class="btn" id="pickv">Πολλαπλή επιλογή</button><button class="btn" id="pickf">Ολόκληρος φάκελος</button></div>' +
      '<label class="check"><input type="checkbox" id="move"' + (moveEnabled ? ' checked' : '') + '> Μεταφορά — διαγραφή πηγής μετά την εισαγωγή</label>' +
      '<div class="bar" id="bar" hidden><span id="fill"></span></div><p class="muted" id="prog"></p>' +
      '<div class="row"><button class="btn" id="copyout">Αντιγραφή πίσω</button><button class="btn warn" id="moveout">Μεταφορά πίσω</button></div>' +
      '<div class="bar out" id="bar2" hidden><span id="fill2"></span></div><p class="muted" id="prog2"></p>' +
      '<div class="row"><button class="btn small" id="exp">Backup JSON</button><button class="btn small" id="imp">Εισαγωγή backup</button></div>') +
    cabinet('cats', 'Κατηγορίες',
      '<input type="text" id="newcat" placeholder="όνομα κατηγορίας">' +
      '<div class="row"><button class="btn" id="addcat">Δημιουργία</button></div>' +
      '<div class="catlist">' + cats.map(c => '<button data-cat="' + c.id + '" class="' + (catFilter === c.id ? 'on' : '') + '">' + esc(c.name) + '<span class="muted">' + store.live('creators').filter(x => x.categoryId === c.id).length + ' δημιουργοί</span></button>').join('') + '</div>' +
      '<p class="muted">Η κατηγορία συνδέεται με δημιουργό από τον φάκελό του· τα media του την κληρονομούν.</p>') +
    '</div>' +

    (catPanel ? catPanelView() : '') +
    (viewer ? viewerView() : '') +
    (undoSnap ? '<div class="undoBar"><span>Η ενέργεια καταγράφηκε.</span><button class="btn small warn" id="undo">Αναίρεση</button></div>' : '');
  wire();
  if (!cur) mountHub();
}

function cabinet(key, title, body) {
  return '<div class="cabinet"><button data-cab="' + key + '">' + title + '<span>' + (openCab[key] ? '−' : '+') + '</span></button>' +
    '<div class="body"' + (openCab[key] ? '' : ' hidden') + '>' + body + '</div></div>';
}

function hubView() {
  const any = feedCreators().some(c => itemsOf(c).length);
  if (!any) return '<div class="empty"><p>Δεν υπάρχει περιεχόμενο για προβολή.<br>Πρόσθεσε δημιουργό και media από το μενού.</p></div>';
  if (feedKind === 'video') return '<div class="feed" id="feed"></div>';
  return '<div class="hfeed" id="feed"></div>' +
    '<button class="hnav prev" id="hprev" aria-label="Προηγούμενη">‹</button>' +
    '<button class="hnav next" id="hnext" aria-label="Επόμενη">›</button>';
}

function slotHTML(i) {
  const c = creator(i.creatorId);
  const who = c ? c.username : '—';
  if (feedKind === 'video')
    return '<section class="slot"><video controls playsinline preload="metadata" src="' + esc(conv(i.filePath)) + '"></video>' +
      '<div class="meta"><strong>' + esc(who) + '</strong><span>' + esc(i.title) + '</span></div></section>';
  return '<section class="hslot"><img loading="lazy" src="' + esc(conv(i.filePath)) + '" alt="">' +
    '<div class="meta"><strong>' + esc(who) + '</strong> · ' + esc(i.title) + '</div></section>';
}

function mountHub() {
  const feed = document.getElementById('feed');
  if (!feed) return;
  const append = n => {
    let html = '';
    for (let k = 0; k < n; k++) { const i = nextFeed(); if (!i) break; html += slotHTML(i); }
    feed.insertAdjacentHTML('beforeend', html);
  };
  append(feedKind === 'video' ? 3 : 5);
  const sent = document.createElement('div');
  sent.className = 'sentinel';
  feed.appendChild(sent);
  feedIO = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { append(feedKind === 'video' ? 3 : 5); feed.appendChild(sent); } }, { root: feed, rootMargin: '600px' });
  feedIO.observe(sent);
  if (feedKind === 'video') {
    pauseIO = new IntersectionObserver(es => es.forEach(e => {
      const v = e.target.querySelector('video');
      if (v && !e.isIntersecting) v.pause();
    }), { root: feed, threshold: 0.2 });
    feed.querySelectorAll('.slot').forEach(s => pauseIO.observe(s));
    const mo = new MutationObserver(() => feed.querySelectorAll('.slot:not([data-io])').forEach(s => { s.dataset.io = '1'; pauseIO.observe(s); }));
    mo.observe(feed, { childList: true });
  }
  const prev = document.getElementById('hprev'), next = document.getElementById('hnext');
  if (prev) prev.onclick = () => feed.scrollBy({ left: -feed.clientWidth, behavior: 'smooth' });
  if (next) next.onclick = () => feed.scrollBy({ left: feed.clientWidth, behavior: 'smooth' });
}

function folderView(c) {
  const items = store.live('items').filter(i => i.creatorId === c.id);
  return '<div class="folderhead"><h2>' + esc(c.username) + '</h2>' +
    '<button class="chip" id="assigncat">' + (catName(c.categoryId) ? esc(catName(c.categoryId)) : '+ κατηγορία') + '</button>' +
    '<button class="btn small" id="movecreator">Μεταφορά σε άλλον</button>' +
    '<button class="btn small danger" id="delcreator">Διαγραφή</button>' +
    '<span class="muted">' + items.length + ' αρχεία</span></div>' +
    (items.length ? '<div class="grid">' + items.map(i =>
      '<button class="tile" data-view="' + i.id + '">' +
      (i.kind === 'image' ? '<img loading="lazy" src="' + esc(conv(i.filePath)) + '" alt="">' : '<div class="vid">▶</div>') +
      '<div class="cap">' + esc(i.title) + '</div>' +
      '<div class="cap">' + fmtSize(i.sizeBytes) + (i.durationMs ? ' · ' + fmtDur(i.durationMs) : '') + '</div></button>').join('') + '</div>'
      : '<p class="muted">Ο φάκελος είναι άδειος. Εισαγωγή media από το μενού.</p>');
}

function catPanelView() {
  const cur = creator(currentId);
  const cats = store.live('categories');
  return '<div class="modal" id="catmodal"><div class="card"><h2>Κατηγορία</h2>' +
    '<p class="muted">Φίλτρο αναζήτησης' + (cur ? ' · σύνδεση με «' + esc(cur.username) + '»' : '') + '</p>' +
    '<div class="catlist">' +
    '<button data-filter="" class="' + (!catFilter ? 'on' : '') + '">Όλες</button>' +
    cats.map(c => '<button data-filter="' + c.id + '" class="' + (catFilter === c.id ? 'on' : '') + '">' + esc(c.name) +
      (cur ? '<span class="btn small" data-assign="' + c.id + '">' + (cur.categoryId === c.id ? 'συνδεδεμένη' : 'σύνδεση') + '</span>' : '') +
      '</button>').join('') +
    (cur && cur.categoryId ? '<button data-assign="">Καμία σύνδεση</button>' : '') +
    '</div><div class="row"><button class="btn" id="catclose">Κλείσιμο</button></div></div></div>';
}

function viewerView() {
  const i = store.data.items.find(x => x.id === viewer);
  if (!i) return '';
  return '<div class="viewer" id="viewer"><button class="icon-btn x" id="vclose">✕</button>' +
    (i.kind === 'image' ? '<img src="' + esc(conv(i.filePath)) + '" alt="">' : '<video controls playsinline src="' + esc(conv(i.filePath)) + '"></video>') +
    '</div>';
}

function wire() {
  const on = (id, ev, fn) => { const el = document.getElementById(id); if (el) el[ev] = fn; };
  on('menu', 'onclick', () => { drawerOpen = !drawerOpen; render(); });
  on('scrim', 'onclick', () => { drawerOpen = false; render(); });
  on('searchbtn', 'onclick', () => { searchOpen = !searchOpen; render(); const q = document.getElementById('q'); if (q) q.focus(); });
  on('q', 'oninput', e => { query = e.target.value; render(); const q = document.getElementById('q'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } });
  on('modebtn', 'onclick', () => { feedKind = feedKind === 'video' ? 'image' : 'video'; resetFeed(); render(); });
  on('catbtn', 'onclick', () => { catPanel = true; render(); });
  on('catclose', 'onclick', () => { catPanel = false; render(); });
  on('catmodal', 'onclick', e => { if (e.target.id === 'catmodal') { catPanel = false; render(); } });
  on('assigncat', 'onclick', () => { catPanel = true; render(); });
  on('vclose', 'onclick', () => { viewer = null; render(); });
  on('viewer', 'onclick', e => { if (e.target.id === 'viewer') { viewer = null; render(); } });
  on('undo', 'onclick', async () => { const id = undoSnap; undoSnap = null; await store.restoreSnapshot(id); resetFeed(); render(); });
  on('delcreator', 'onclick', deleteCreator);
  on('movecreator', 'onclick', moveCreator);
  document.querySelectorAll('[data-cab]').forEach(b => b.onclick = () => { openCab[b.dataset.cab] = !openCab[b.dataset.cab]; render(); });
  document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { currentId = b.dataset.open; searchOpen = false; query = ''; drawerOpen = false; resetFeed(); render(); });
  document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { viewer = b.dataset.view; render(); });
  document.querySelectorAll('[data-filter]').forEach(b => b.onclick = e => {
    if (e.target.dataset.assign !== undefined) return;
    catFilter = b.dataset.filter || null; resetFeed(); render();
  });
  document.querySelectorAll('[data-assign]').forEach(b => b.onclick = e => {
    e.stopPropagation();
    const cur = creator(currentId);
    if (cur) { cur.categoryId = b.dataset.assign || null; cur.updatedAt = new Date().toISOString(); store.upsert('creators', cur).then(() => { resetFeed(); render(); }); }
  });
  on('addc', 'onclick', async () => {
    const v = document.getElementById('newc').value.trim();
    if (!v) return;
    try {
      const c = await store.upsert('creators', createCreator({ username: v }));
      const Imp = P()?.Importer;
      if (Imp) await Imp.ensureCreatorDir({ username: v }).catch(() => {});
      currentId = c.id; drawerOpen = false; resetFeed(); render();
    } catch (e) { alert(e.message); }
  });
  on('addcat', 'onclick', async () => {
    const v = document.getElementById('newcat').value.trim();
    if (!v) return;
    try { await store.upsert('categories', createCategory({ name: v })); render(); }
    catch (e) { alert(e.message); }
  });
  on('pickv', 'onclick', () => startImport(false));
  on('pickf', 'onclick', () => startImport(true));
  on('move', 'onchange', e => { moveEnabled = e.target.checked; });
  on('copyout', 'onclick', () => exportMedia(false));
  on('moveout', 'onclick', () => exportMedia(true));
  on('exp', 'onclick', exportBackup);
  on('imp', 'onclick', importBackup);
}

function say(m) { const el = document.getElementById('prog'); if (el) el.textContent = m; }
function progress(percent, label) {
  const bar = document.getElementById('bar'), fill = document.getElementById('fill');
  if (bar) bar.hidden = false;
  if (fill) fill.style.width = Math.max(0, Math.min(100, percent)) + '%';
  say(label);
}
function progress2(percent, label) {
  const bar = document.getElementById('bar2'), fill = document.getElementById('fill2'), pr = document.getElementById('prog2');
  if (bar) bar.hidden = false;
  if (fill) fill.style.width = Math.max(0, Math.min(100, percent)) + '%';
  if (pr) pr.textContent = label;
}
function ask(html) {
  return new Promise(resolve => {
    const d = document.createElement('div');
    d.className = 'modal';
    d.innerHTML = '<div class="card">' + html + '</div>';
    document.body.appendChild(d);
    d.querySelectorAll('button[data-v]').forEach(b => b.onclick = () => { const v = b.dataset.v; d.remove(); resolve(v); });
  });
}

async function deleteCreator() {
  const c = creator(currentId);
  if (!c) return;
  const items = store.live('items').filter(i => i.creatorId === c.id);
  const v = await ask('<h2>Διαγραφή «' + esc(c.username) + '»</h2>' +
    '<p class="muted">Ο δημιουργός και τα ' + items.length + ' αρχεία του διαγράφονται (tombstones + αρχεία από τον δίσκο). Η ενέργεια αναιρείται.</p>' +
    '<div class="row"><button class="btn danger" data-v="yes">Διαγραφή</button><button class="btn" data-v="">Άκυρο</button></div>');
  if (v !== 'yes') return;
  const snap = await store.snapshot('delete-creator');
  const Imp = P()?.Importer;
  for (const i of items) {
    if (Imp && i.filePath) await Imp.deleteLibraryFile({ path: i.filePath }).catch(() => {});
    await store.delete('items', i.id);
  }
  await store.delete('creators', c.id);
  undoSnap = snap.id; currentId = null; resetFeed(); render();
}

async function moveCreator() {
  const c = creator(currentId);
  if (!c) return;
  const others = store.live('creators').filter(x => x.id !== c.id);
  if (!others.length) { alert('Δεν υπάρχει άλλος δημιουργός.'); return; }
  const v = await ask('<h2>Μεταφορά περιεχομένου «' + esc(c.username) + '»</h2>' +
    '<p class="muted">Όλα τα αρχεία του πάνε στον φάκελο άλλου δημιουργού. Ο ίδιος μένει άδειος.</p>' +
    '<div class="catlist">' + others.map(o => '<button data-v="' + o.id + '">' + esc(o.username) + '</button>').join('') + '</div>' +
    '<div class="row"><button class="btn" data-v="">Άκυρο</button></div>');
  if (!v) return;
  const target = creator(v);
  const Imp = P()?.Importer;
  if (!Imp) { alert('Απαιτείται native build.'); return; }
  const snap = await store.snapshot('move-creator');
  await Imp.ensureCreatorDir({ username: target.username }).catch(() => {});
  for (const i of store.live('items').filter(x => x.creatorId === c.id)) {
    const placed = await Imp.placeForCreator({ path: i.filePath, username: target.username });
    i.creatorId = target.id; i.filePath = placed.path; i.updatedAt = new Date().toISOString();
    await store.upsert('items', i);
  }
  undoSnap = snap.id; currentId = target.id; resetFeed(); render();
}

async function startImport(folder) {
  if (busy) return;
  const Imp = P()?.Importer;
  if (!Imp) { alert('Η εισαγωγή απαιτεί το native build στο κινητό.'); return; }
  busy = true;
  try {
    let files, folderName = '';
    if (folder) {
      const t = await Imp.pickFolder();
      folderName = (t.name || '').split(':').pop();
      files = (await Imp.listFolder({ treeUri: t.treeUri })).files;
    } else files = (await Imp.pickVideos()).files;
    if (!files.length) { say('Κενή επιλογή.'); return; }
    const existing = store.live('creators').map(c => c.username);
    const v = await ask('<h2>Δημιουργός για ' + files.length + ' αρχεία</h2>' +
      '<input type="text" id="cu" value="' + esc(folderName) + '" placeholder="username" list="cl">' +
      '<datalist id="cl">' + existing.map(u => '<option value="' + esc(u) + '">').join('') + '</datalist>' +
      '<div class="row"><button class="btn" data-v="ok">Συνέχεια</button><button class="btn" data-v="">Άκυρο</button></div>');
    if (v === '') return;
    const cu = document.getElementById('cu');
    const name = (cu ? cu.value : '').trim() || folderName || 'unknown';
    let c = store.live('creators').find(x => x.username === name);
    if (!c) c = await store.upsert('creators', createCreator({ username: name }));
    await Imp.ensureCreatorDir({ username: name }).catch(() => {});
    progress(0, 'Μεταφορά 0/' + files.length);
    const listen = await Imp.addListener('progress', ev => progress(ev.percent, ev.name + ' (' + (ev.index + 1) + '/' + ev.total + ') ' + ev.percent + '%'));
    let res;
    try { res = await Imp.importFiles({ files }); } finally { await listen.remove(); }
    let committed = 0, skipped = 0, replaced = 0;
    for (const s of res.files) {
      const dup = findDuplicate(store.data.items, s);
      let action = 'commit';
      if (dup.type === 'exact') {
        action = await ask('<h2>Διπλότυπο: ' + esc(s.name) + '</h2><p class="muted">Ίδιο SHA-256 με «' + esc(dup.match.title) + '».</p>' +
          '<div class="row"><button class="btn warn" data-v="replace">Αντικατάσταση</button><button class="btn" data-v="keep">Διατήρηση παλιού</button></div>');
      }
      if (action === 'replace') { await Imp.deleteLibraryFile({ path: dup.match.filePath }); await store.delete('items', dup.match.id); replaced++; }
      if (action === 'keep') { await Imp.deleteLibraryFile({ path: s.path }); skipped++; }
      else {
        const placed = await Imp.placeForCreator({ path: s.path, username: name });
        await store.upsert('items', createItem({
          kind: (s.mime || '').startsWith('image') ? 'image' : 'video',
          title: s.name, filePath: placed.path, mime: s.mime, sizeBytes: s.size,
          durationMs: s.duration, sha256: s.sha256, creatorId: c.id, status: 'imported'
        }));
        committed++;
      }
      if (moveEnabled) await Imp.deleteSource({ uri: s.uri }).catch(() => {});
    }
    currentId = c.id; drawerOpen = false; resetFeed();
    progress(100, 'Τέλος: ' + committed + ' νέα, ' + replaced + ' αντικαταστάσεις, ' + skipped + ' διατηρήθηκαν.');
    render();
  } catch (e) { alert('Σφάλμα εισαγωγής: ' + (e.message || e)); }
  finally { busy = false; }
}

async function exportMedia(move) {
  if (busy) return;
  const E = P()?.Exporter, Imp = P()?.Importer;
  if (!E || !Imp) { alert('Η εξαγωγή απαιτεί το native build.'); return; }
  const media = store.live('items').filter(i => isMedia(i) && i.filePath);
  if (!media.length) { say('Δεν υπάρχουν media.'); return; }
  busy = true;
  try {
    const t = await E.pickDest();
    progress2(0, 'Εξαγωγή 0/' + media.length);
    const listen = await E.addListener('progress', ev => progress2(ev.percent, ev.name + ' (' + (ev.index + 1) + '/' + ev.total + ') ' + ev.percent + '%'));
    let res;
    try { res = await E.exportFiles({ treeUri: t.treeUri, files: media.map(v => ({ path: v.filePath, name: v.title, sha256: v.sha256, mime: v.mime })) }); }
    finally { await listen.remove(); }
    if (move) for (const v of media) { await Imp.deleteLibraryFile({ path: v.filePath }); await store.delete('items', v.id); }
    progress2(100, 'Τέλος: ' + res.files.length + ' αρχεία ' + (move ? 'μεταφέρθηκαν.' : 'αντιγράφηκαν.'));
    resetFeed(); render();
  } catch (e) { alert('Σφάλμα εξαγωγής: ' + (e.message || e)); }
  finally { busy = false; }
}

async function exportBackup() {
  try {
    const json = await sealBackup(store.exportData());
    const name = 'intranet-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    const pl = P();
    if (window.Capacitor?.isNativePlatform?.() && pl?.Filesystem && pl?.Share) {
      const w = await pl.Filesystem.writeFile({ path: name, data: json, directory: 'CACHE', encoding: 'utf8' });
      await pl.Share.share({ title: 'Αντίγραφο Intranet', url: w.uri, dialogTitle: 'Αποθήκευση αντιγράφου' });
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    }
  } catch (e) { alert('Αποτυχία εξαγωγής: ' + e.message); }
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
      resetFeed(); render();
    } catch (e) { alert('Απορρίφθηκε: ' + e.message); }
  };
  inp.click();
}

render();
