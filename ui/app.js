import { Store } from './core/store.js';
import { memoryAdapter } from './core/memory-adapter.js';
import { idbAdapter } from './storage-idb.js';
import { sealBackup, openBackup } from './core/backup.js';
import { createCreator, createCategory, createItem, createCollection } from './core/model.js';
import { findDuplicate, fmtSize, fmtDur } from './core/dedupe.js';
import { classify } from './core/classify.js';
import { canonicalize } from './core/urls.js';
import { loadPrefs, savePrefs } from './core/prefs.js';
import { itemMatches, parseTags } from './core/search.js';
import { extractUrl } from './core/share.js';
import { encryptBackup, decryptBackup } from './core/crypto.js';
import { makeQueue } from './core/queue.js';
import { CHANNELS, DEFAULT_CHANNELS, derive, randomChannels, hexRgb } from './core/theme.js';

const app = document.getElementById('app');
const adapter = ('indexedDB' in globalThis) ? idbAdapter() : memoryAdapter();
const store = await new Store(adapter).load();
let prefs = loadPrefs();
function themeMode() {
  return prefs.theme === 'auto'
    ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
    : (prefs.theme || 'dark');
}
function channelsFor(mode) {
  const stored = (prefs.channels || {})[mode] || {};
  return { ...DEFAULT_CHANNELS[mode], ...stored };
}
function applyTheme() {
  const mode = themeMode();
  const vars = derive(channelsFor(mode));
  const root = document.documentElement;
  root.dataset.theme = mode;
  root.style.colorScheme = mode;
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
}
applyTheme();

for (const i of store.data.items) {
  if (i.kind === 'link' || !i.filePath) continue;
  const k = classify(i.mime, i.title);
  if (k !== i.kind) { i.kind = k; i.updatedAt = new Date().toISOString(); await store.upsert('items', i); }
}
for (const i of store.data.items) {
  let ch = false;
  if (!Array.isArray(i.tags)) { i.tags = []; ch = true; }
  if (typeof i.notes !== 'string') { i.notes = ''; ch = true; }
  if (typeof i.positionMs !== 'number') { i.positionMs = 0; ch = true; }
  if (typeof i.watchLater !== 'boolean') { i.watchLater = false; ch = true; }
  if (typeof i.thumbPath !== 'string') { i.thumbPath = ''; ch = true; }
  if (typeof i.seenAt !== 'string') { i.seenAt = ''; ch = true; }
  if (!Array.isArray(i.collectionIds)) { i.collectionIds = []; ch = true; }
  if (typeof i.ocrText !== 'string') { i.ocrText = ''; ch = true; }
  if (ch) { i.updatedAt = new Date().toISOString(); await store.upsert('items', i); }
}
for (const c of store.data.creators) {
  if (c.username.includes('/')) {
    c.username = c.username.split('/').filter(Boolean).pop() || c.username;
    c.updatedAt = new Date().toISOString();
    await store.upsert('creators', c);
  }
}

let drawerOpen = false, searchOpen = false, catPanel = false, viewer = null;
let query = '', currentId = null, catFilter = null, moveEnabled = true, busy = false;
let feedKind = 'video', creatorTab = 'video', undoSnap = null, undoTimer = null;
let queue = [], queuePos = 0, hubOnlyUnseen = true, colId = null;
const openCab = { add: false, media: false, cats: false, prefs: true, repo: false, link: false, cols: false, later: false, colors: false, integ: false, hist: false };
const cursors = new Map();
let bag = [];
let feedIO = null, activeIO = null, mo = null, spaceIO = null;

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const P = () => window.Capacitor?.Plugins;
const conv = p => window.Capacitor?.convertFileSrc ? window.Capacitor.convertFileSrc(p) : p;
const creator = id => store.data.creators.find(c => c.id === id) || null;
const catName = id => (store.data.categories.find(c => c.id === id) || {}).name || null;
const colName = id => id === '__later' ? 'Θα το δω' : (store.live('collections').find(c => c.id === id) || {}).name || null;
const inCol = (i, id) => id === '__later' ? !!i.watchLater : (i.collectionIds || []).includes(id);
const isMedia = i => i.kind === 'video' || i.kind === 'image';
function cleanTitle(i) {
  let t = String(i.title || '');
  if (/^[0-9a-f]{64}\./i.test(t)) t = '';
  t = t.replace(/\.[a-z0-9]{2,4}$/i, '');
  return t || (i.kind === 'image' ? 'Εικόνα' : 'Βίντεο');
}
function shortUrl(u) {
  try { const x = new URL(u); return (x.hostname + x.pathname).replace(/\/$/, ''); }
  catch { return u; }
}
const ICON_MENU = '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
const ICON_SEARCH = '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg>';
const ICON_FILM = '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14M17 5v14M3 10h4M3 14h4M17 10h4M17 14h4"/></svg>';
const ICON_IMG = '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4 18l5-5 3 3 4-4 4 4"/></svg>';
const ICON_STAR = '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8-5.3-2.8-5.3 2.8 1-5.8-4.2-4.1 5.9-.9z"/></svg>';
const ICON_FS = '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
const ICON_SHARE = '<svg viewBox="0 0 24 24"><path d="M12 3v12M8 7l4-4 4 4M5 12v8h14v-8"/></svg>';
const ICON_PLUS = '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';
const ICON_BACK = '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>';
const ICON_SUN = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.5 4.5l2 2M17.5 17.5l2 2M19.5 4.5l-2 2M6.5 17.5l-2 2"/></svg>';
const ICON_MOON = '<svg viewBox="0 0 24 24"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>';
const ICON_BOOKMARK = '<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-6-4.5L6 21z"/></svg>';
const ICON_NOTE = '<svg viewBox="0 0 24 24"><path d="M5 4h14v12l-4 4H5z"/><path d="M15 20v-4h4"/></svg>';
const ICON_COL = '<svg viewBox="0 0 24 24"><path d="M4 7h16v13H4z"/><path d="M4 7l2-3h5l2 3"/><path d="M9 12h6"/></svg>';
const ICON_CLOCK = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/></svg>';

function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function matches(c) {
  if (catFilter && c.categoryId !== catFilter) return false;
  if (!query) return true;
  return c.username.toLowerCase().includes(query.trim().toLowerCase());
}
function feedCreators() {
  if (colId) return store.live('creators').filter(c => store.live('items').some(i => i.creatorId === c.id && inCol(i, colId)));
  return currentId ? [creator(currentId)].filter(Boolean) : store.live('creators').filter(matches);
}
function itemsOf(c) {
  return store.live('items').filter(i => i.creatorId === c.id && i.filePath &&
    (colId ? inCol(i, colId)
      : feedKind === 'fav' ? (i.starred && isMedia(i))
      : feedKind === 'later' ? (i.watchLater && isMedia(i))
      : i.kind === feedKind) &&
    (!(!currentId && !colId && hubOnlyUnseen) || !i.seenAt));
}
function nextFeed() {
  if (!currentId && !colId) return queuePos < queue.length ? queue[queuePos++] : null;
  const src = feedCreators().filter(c => itemsOf(c).length);
  if (!src.length) return null;
  const list = itemsOf(src[0]);
  const key = (currentId || colId) + ':' + feedKind;
  let cur = cursors.get(key) || 0;
  if (cur >= list.length) cur = 0;
  cursors.set(key, cur + 1);
  return list[cur];
}
function resetFeed() {
  bag = []; cursors.clear();
  queue = (currentId || colId) ? [] : makeQueue(feedCreators().map(c => itemsOf(c)), { limit: prefs.dailyLimit || 0 });
  queuePos = 0;
}
function favCount() { return store.live('items').filter(i => i.starred && isMedia(i)).length; }
function closeSearch() { if (searchOpen) { searchOpen = false; render(); } }
function goHub() { currentId = null; colId = null; searchOpen = false; query = ''; drawerOpen = false; resetFeed(); render(); }

function render() {
  [feedIO, activeIO, mo, spaceIO].forEach(o => o && o.disconnect());
  feedIO = activeIO = mo = spaceIO = null;
  const cur = creator(currentId);
  const cats = store.live('categories');
  const sugg = query.trim() ? store.live('creators').filter(matches).slice(0, 8) : [];
  const itemSugg = query.trim() ? store.live('items').filter(i => isMedia(i) && itemMatches(i, query)).slice(0, 6) : [];
  app.innerHTML =
    '<div class="head"><div class="topbar">' +
    ((cur || colId) ? '<button class="icon-btn" id="homebtn" aria-label="Κεντρική ροή">' + ICON_BACK + '</button>' : '') +
    '<button class="icon-btn" id="menu" aria-label="Μενού">' + ICON_MENU + '</button>' +
    (searchOpen
      ? '<div class="searchwrap"><input id="q" type="text" placeholder="Όνομα δημιουργού…" value="' + esc(query) + '" autocomplete="off">' +
        '<div class="suggest">' + (sugg.length
          ? sugg.map(c => '<button data-open="' + c.id + '">' + esc(c.username) + (catName(c.categoryId) ? ' <span class="muted">· ' + esc(catName(c.categoryId)) + '</span>' : '') + '</button>').join('')
          : '<div class="muted">' + (query.trim() ? 'Κανένας δημιουργός ταιριάζει.' : 'Πληκτρολόγησε για προτάσεις.') + '</div>') +
        (itemSugg.length ? '<div class="grp">Υλικό</div>' + itemSugg.map(i => '<button data-openitem="' + i.id + '">' + (i.kind === 'image' ? '▣ ' : '▶ ') + esc(cleanTitle(i)) + ' <span class="muted">· ' + esc((creator(i.creatorId) || {}).username || '—') + '</span></button>').join('') : '') +
        '</div></div>'
      : '<div class="brand" id="brand">Intranet</div>') +
    '<button class="icon-btn" id="searchbtn" aria-label="Αναζήτηση">' + ICON_SEARCH + '</button>' +
    '<button class="icon-btn' + (feedKind === 'video' ? ' on' : '') + '" id="modevideo" aria-label="Βίντεο">' + ICON_FILM + '</button>' +
    '<button class="icon-btn' + (feedKind === 'image' ? ' on' : '') + '" id="modeimage" aria-label="Εικόνες">' + ICON_IMG + '</button>' +
    '<button class="icon-btn fav' + (feedKind === 'fav' ? ' on' : '') + '" id="modefav" aria-label="Αγαπημένα">' + ICON_STAR + (favCount() ? '<span class="badge" id="favbadge">' + favCount() + '</span>' : '') + '</button>' +
    '<button class="icon-btn" id="themebtn" aria-label="Εναλλαγή θέματος">' + (prefs.theme === 'light' ? ICON_MOON : ICON_SUN) + '</button>' +
    '</div></div>' +
    '<div class="filterrow">' +
    '<button class="chip" id="catbtn">' + (catFilter ? esc(catName(catFilter) || 'Κατηγορία') : 'Κατηγορία') + '</button>' +
    ((!cur && !colId) ? '<button class="chip" id="seentgl">' + (hubOnlyUnseen ? 'Αθέατα' : 'Όλα') + '</button>' : '') +
    (cur && cur.categoryId ? '<button class="chip amber" id="uncat" title="Αφαίρεση από κατηγορία">× ' + esc(catName(cur.categoryId)) + '</button>' : '') +
    (cur ? '<span class="who">' + esc(cur.username) + '</span><span class="sp">' +
      '<button class="btn small" id="assigncat">' + (catName(cur.categoryId) ? esc(catName(cur.categoryId)) : '+ κατηγορία') + '</button>' +
      '<button class="btn small" id="movecreator">Μεταφορά</button>' +
      '<button class="btn small danger" id="delcreator">Διαγραφή</button>' +
      '<button class="btn small" id="allbtn">Όλοι</button></span>'
      : colId ? '<span class="who">' + esc(colName(colId) || 'Συλλογή') + '</span><span class="sp">' +
        (colId !== '__later' ? '<button class="btn small" id="colrename">Μετονομασία</button>' +
        '<button class="btn small danger" id="coldel">Διαγραφή</button>' : '') +
        '<button class="btn small" id="allbtn">Όλοι</button></span>'
      : '<span class="muted" style="margin-left:auto">Όλοι οι δημιουργοί</span>') +
    '</div>' +

    (cur ? creatorSpace(cur) : colId ? collectionView() : '<main><div class="hub" id="hub">' + hubView() + '</div></main>') +

    (drawerOpen ? '<div class="scrim" id="scrim"></div>' : '') +
    '<div class="drawer' + (drawerOpen ? ' open' : '') + '" id="drawer">' +
    cabinet('prefs', 'Ρυθμίσεις',
      '<label class="check"><input type="checkbox" id="autoplay"' + (prefs.autoplay ? ' checked' : '') + '> Αυτόματη αναπαραγωγή βίντεο</label>' +
      '<div class="row"><span class="muted">Ημερήσιο όριο προβολών (0 = χωρίς)</span><input type="number" id="dlim" min="0" value="' + (prefs.dailyLimit || 0) + '"></div>') +
    cabinet('add', 'Προσθήκη δημιουργού',
      '<input type="text" id="newc" placeholder="username">' +
      '<div class="row"><button class="btn" id="addc">Δημιουργία φακέλου</button></div>') +
    cabinet('media', 'Εισαγωγή / Εξαγωγή media',
      '<div class="row"><button class="btn" id="pickv">Πολλαπλή επιλογή</button><button class="btn" id="pickf">Ολόκληρος φάκελος</button></div>' +
      '<label class="check"><input type="checkbox" id="move"' + (moveEnabled ? ' checked' : '') + '> Μεταφορά — διαγραφή πηγής μετά την εισαγωγή</label>' +
      '<div class="bar" id="bar" hidden><span id="fill"></span></div><p class="muted" id="prog"></p>' +
      '<label class="check"><input type="checkbox" id="encchk"> Κρυπτογράφηση αντιγράφου</label>' +
      '<input type="text" id="encpass" placeholder="κωδικός (για κρυπτογράφηση)">' +
      '<div class="row"><button class="btn small" id="exp">Backup JSON</button><button class="btn small" id="imp">Εισαγωγή backup</button></div>') +
    cabinet('integ', 'Ακεραιότητα',
      '<div class="row"><button class="btn" id="intgo">Έλεγχος ακεραιότητας</button></div><div id="intout"></div>') +
    cabinet('hist', 'Ιστορικό',
      '<div class="catlist">' + store.snapshots.slice().sort((x, y) => y.at.localeCompare(x.at)).map(sn => '<button data-snaprestore="' + sn.id + '">' + esc(sn.reason) + ' · ' + esc(sn.at.slice(0, 16).replace('T', ' ')) + '<span class="muted">' + ((sn.data.items || []).filter(i => !i.deleted).length) + ' αντικ.</span></button>').join('') + '</div>') +
    cabinet('colors', 'Χρώματα',
      '<p class="muted">Τέσσερα κανάλια, όπως στο Warframe. Ό,τι αλλάζει εδώ βάφει όλη την εφαρμογή.</p>' +
      CHANNELS.map(k => '<div class="swatchrow"><span class="muted">' + ({ primary: 'Primary · πεδίο', secondary: 'Secondary · κείμενο', tertiary: 'Tertiary · τονισμός', emissive: 'Emissive · λάμψη' })[k] + '</span>' +
        '<input type="color" id="ch_' + k + '" value="' + channelsFor(themeMode())[k] + '">' +
        '<input type="text" id="hx_' + k + '" value="' + channelsFor(themeMode())[k] + '" maxlength="7" spellcheck="false"></div>').join('') +
      '<div class="row"><button class="btn small" id="chreset">Default</button><button class="btn small" id="chrand">Τυχαία</button><button class="btn small" id="chcopy">Αντιγραφή παλέτας</button></div>') +
    cabinet('later', 'Θα το δω',
      '<div class="catlist"><button data-colopen="__later">Άνοιγμα λίστας<span class="muted">' + store.live('items').filter(i => i.watchLater).length + '</span></button></div>') +
    cabinet('cols', 'Συλλογές',
      '<input type="text" id="newcolname" placeholder="όνομα συλλογής">' +
      '<div class="row"><button class="btn" id="addcol">Δημιουργία</button></div>' +
      '<div class="catlist">' + store.live('collections').map(c => '<button data-colopen="' + c.id + '">' + esc(c.name) + '<span class="muted">' + store.live('items').filter(i => inCol(i, c.id)).length + '</span></button>').join('') + '</div>') +
    cabinet('link', 'Καθαρισμός συνδέσμου',
      '<input type="text" id="linkin" placeholder="https://…">' +
      '<div class="row"><button class="btn" id="linkgo">Φιλτράρισμα</button></div>' +
      '<div id="linkout"></div>') +
    cabinet('repo', 'Αποθετήριο',
      '<div class="catlist">' + store.live('creators').map(c => '<button data-open="' + c.id + '">' + esc(c.username) + '<span class="muted">' + store.live('items').filter(i => i.creatorId === c.id).length + ' αρχεία</span></button>').join('') + '</div>') +
    cabinet('cats', 'Κατηγορίες',
      '<input type="text" id="newcat" placeholder="όνομα κατηγορίας">' +
      '<div class="row"><button class="btn" id="addcat">Δημιουργία</button></div>' +
      '<div class="catlist">' + cats.map(c => '<button data-cat="' + c.id + '" class="' + (catFilter === c.id ? 'on' : '') + '">' + esc(c.name) + '<span class="muted">' + store.live('creators').filter(x => x.categoryId === c.id).length + ' δημιουργοί</span></button>').join('') + '</div>') +
    '</div>' +

    (catPanel ? catPanelView() : '') +
    (viewer ? viewerView() : '') +
    (undoSnap ? '<div class="undoBar" id="undoBar"><span>Η ενέργεια καταγράφηκε.</span><button class="btn small warn" id="undo">Αναίρεση</button></div>' : '');
  wire();
  bindSlots();
  bindResume();
  if (viewer) bindGestures();
  if (currentId || colId) mountSpace(); else mountHub();
  const head = document.querySelector('.head');
  const fr = document.querySelector('.filterrow');
  if (head && fr) document.documentElement.style.setProperty('--chrome', (head.offsetHeight + fr.offsetHeight) + 'px');
  if (undoSnap) {
    clearTimeout(undoTimer);
    undoTimer = setTimeout(() => { undoSnap = null; const b = document.getElementById('undoBar'); if (b) b.remove(); }, 5000);
  }
}

function cabinet(key, title, body) {
  return '<div class="cabinet"><button data-cab="' + key + '">' + title + '<span>' + (openCab[key] ? '−' : '+') + '</span></button>' +
    '<div class="body"' + (openCab[key] ? '' : ' hidden') + '>' + body + '</div></div>';
}

function hubView() {
  const any = feedCreators().some(c => itemsOf(c).length);
  if (!any) return '<div class="empty"><p>' + (feedKind === 'fav'
    ? 'Κανένα αγαπημένο ακόμα. Πάτα το αστεράκι πάνω δεξιά σε ό,τι θεωρείς χρήσιμο.'
    : feedKind === 'later'
    ? 'Κενή λίστα «θα το δω». Σημείωσε υλικό με το ρολόι.'
    : 'Δεν υπάρχει περιεχόμενο για προβολή.<br>Πρόσθεσε δημιουργό και media από το μενού.') + '</p>' +
        '</div>';
  if (feedKind === 'image') return '<div class="hfeed" id="feed"></div>' +
    '<button class="hnav prev" id="hprev" aria-label="Προηγούμενη">‹</button>' +
    '<button class="hnav next" id="hnext" aria-label="Επόμενη">›</button>';
  return '<div class="feed" id="feed"></div>';
}

function linkBar(i) {
  if (i.url) return '<button class="linkbtn" data-share="' + i.id + '" title="' + esc(i.url) + '">' + ICON_SHARE + '<span class="lt">' + esc(shortUrl(i.url)) + '</span></button>';
  return '<button class="linkbtn add" data-addlink="' + i.id + '">' + ICON_PLUS + '<span class="lt">Σύνδεσμος</span></button>';
}

function slotHTML(i) {
  const c = creator(i.creatorId);
  const who = c ? c.username : '—';
  const star = '<button class="star' + (i.starred ? ' on' : '') + '" data-star="' + i.id + '" aria-label="Αγαπημένο">' + ICON_STAR + '</button>' +
    '<button class="tlater' + ((i.collectionIds || []).length ? ' on' : '') + '" data-save="' + i.id + '" aria-label="Αποθήκευση σε συλλογή">' + ICON_BOOKMARK + '</button>' +
    '<button class="tcol' + (i.watchLater ? ' on' : '') + '" data-later="' + i.id + '" aria-label="Θα το δω">' + ICON_CLOCK + '</button>';
  const meta = '<div class="meta"><span class="t"><strong>' + esc(who) + '</strong> · ' + esc(cleanTitle(i)) + '</span>' + linkBar(i) + '</div>';
  if (i.kind === 'image') {
    const cls = feedKind === 'image' ? 'hslot' : 'slot';
    return '<section class="' + cls + '"><div class="frame">' + star +
      '<img loading="lazy" src="' + esc(conv(i.filePath)) + '" alt="">' + meta + '</div></section>';
  }
  return '<section class="slot"><div class="frame">' + star +
    '<video controls playsinline preload="metadata" src="' + esc(conv(i.filePath)) + '"></video>' +
    '<button class="fs" data-fs="' + i.id + '" aria-label="Πλήρης οθόνη">' + ICON_FS + '</button>' + meta + '</div></section>';
}

function mountHub() {
  if (currentId || colId) return;
  const feed = document.getElementById('feed');
  if (!feed) return;
  feed.addEventListener('scroll', () => { if (searchOpen) closeSearch(); }, { passive: true });
  const batch = feedKind === 'image' ? 5 : 3;
  const endCard = () => '<section class="' + (feedKind === 'image' ? 'hslot' : 'slot') + ' endcard"><div><h2>Τέλος ουράς</h2>' +
    '<p class="muted">' + (prefs.dailyLimit ? 'Έφτασες το ημερήσιο όριο προβολών.' : 'Τα είδες όλα για αυτή την ουρά.') + ' Η ροή δεν είναι ατέρμονη.</p>' +
    '<div class="row"><button class="btn" id="qrestart">Νέα ουρά (αθέατα)</button><button class="btn" id="qall">Δείξε και τα προβεβλημένα</button></div></div></section>';
  const append = n => {
    let html = '';
    for (let k = 0; k < n; k++) { const i = nextFeed(); if (!i) break; html += slotHTML(i); }
    if (html) feed.insertAdjacentHTML('beforeend', html);
    bindSlots();
    if (!html || queuePos >= queue.length) {
      if (!currentId && !colId) { feed.insertAdjacentHTML('beforeend', endCard()); if (feedIO) { feedIO.disconnect(); feedIO = null; } }
    }
  };
  append(batch);
  const sent = document.createElement('div');
  sent.className = 'sentinel';
  feed.appendChild(sent);
  feedIO = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { append(batch); feed.appendChild(sent); } }, { root: feed, rootMargin: '700px' });
  feedIO.observe(sent);
  if (feedKind !== 'image') {
    activeIO = new IntersectionObserver(es => es.forEach(e => {
      const v = e.target.querySelector('video');
      if (!v) return;
      if (e.isIntersecting && e.intersectionRatio >= 0.6) { if (prefs.autoplay) v.play().catch(() => {}); }
      else v.pause();
    }), { root: feed, threshold: [0, 0.6] });
    mo = new MutationObserver(() => feed.querySelectorAll('.slot:not([data-io])').forEach(s => { s.dataset.io = '1'; activeIO.observe(s); }));
    mo.observe(feed, { childList: true });
    feed.querySelectorAll('.slot').forEach(s => { s.dataset.io = '1'; activeIO.observe(s); });
  }
  if (feedKind === 'image') {
    const seenIO = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting || e.intersectionRatio < 0.6) return;
      const b = e.target.querySelector('[data-star]');
      if (!b) return;
      const i = store.data.items.find(x => x.id === b.dataset.star);
      if (i && !i.seenAt) { i.seenAt = new Date().toISOString(); store.upsert('items', i); }
    }), { root: feed, threshold: [0.6] });
    feed.querySelectorAll('.hslot').forEach(sl => seenIO.observe(sl));
  }
  const prev = document.getElementById('hprev'), next = document.getElementById('hnext');
  if (prev) prev.onclick = () => feed.scrollBy({ left: -feed.clientWidth, behavior: 'smooth' });
  if (next) next.onclick = () => feed.scrollBy({ left: feed.clientWidth, behavior: 'smooth' });
}

function bindSlots() {
  document.querySelectorAll('[data-star]:not([data-bound])').forEach(b => {
    b.dataset.bound = '1';
    b.onclick = async e => {
      e.stopPropagation();
      const i = store.data.items.find(x => x.id === b.dataset.star);
      if (!i) return;
      i.starred = !i.starred;
      i.updatedAt = new Date().toISOString();
      await store.upsert('items', i);
      b.classList.toggle('on', i.starred);
      const n = favCount();
      const badge = document.getElementById('favbadge');
      if (badge) badge.textContent = n;
      else if (n) { const mb = document.getElementById('modefav'); if (mb) mb.insertAdjacentHTML('beforeend', '<span class="badge" id="favbadge">' + n + '</span>'); }
      if (feedKind === 'fav' && !i.starred) { const sl = b.closest('.slot, .hslot'); if (sl) sl.remove(); }
    };
  });
  document.querySelectorAll('[data-colopen]').forEach(b => b.onclick = () => {
    colId = b.dataset.colopen; currentId = null; creatorTab = 'video';
    drawerOpen = false; searchOpen = false; query = ''; resetFeed(); render();
  });
  document.querySelectorAll('[data-save]:not([data-bound])').forEach(b => {
    b.dataset.bound = '1';
    b.onclick = async e => {
      e.stopPropagation();
      const i = store.data.items.find(x => x.id === b.dataset.save);
      if (!i) return;
      const r = await ask(saveSheetHTML(i));
      if (r.v !== 'ok') return;
      const picked = Object.keys(r.fields).filter(k => k.indexOf('col_') === 0 && r.fields[k]).map(k => k.slice(4));
      const nm = String(r.fields.newcol || '').trim();
      if (nm) {
        let c = store.live('collections').find(x => x.name.toLowerCase() === nm.toLowerCase());
        if (!c) c = await store.upsert('collections', createCollection({ name: nm }));
        picked.push(c.id);
      }
      i.collectionIds = [...new Set(picked)];
      i.updatedAt = new Date().toISOString();
      await store.upsert('items', i);
      b.classList.toggle('on', i.collectionIds.length > 0);
      if (colId && !inCol(i, colId)) { const sl = b.closest('.gcell'); if (sl) sl.remove(); }
    };
  });
  document.querySelectorAll('[data-later]:not([data-bound])').forEach(b => {
    b.dataset.bound = '1';
    b.onclick = async e => {
      e.stopPropagation();
      const i = store.data.items.find(x => x.id === b.dataset.later);
      if (!i) return;
      i.watchLater = !i.watchLater;
      i.updatedAt = new Date().toISOString();
      await store.upsert('items', i);
      b.classList.toggle('on', i.watchLater);
      if (feedKind === 'later' && !i.watchLater) { const sl = b.closest('.slot, .hslot'); if (sl) sl.remove(); }
    };
  });
  document.querySelectorAll('[data-editmeta]:not([data-bound])').forEach(b => {
    b.dataset.bound = '1';
    b.onclick = e => { e.stopPropagation(); const i = store.data.items.find(x => x.id === b.dataset.editmeta); if (i) openEditMeta(i); };
  });
  document.querySelectorAll('[data-fs]:not([data-bound])').forEach(b => {
    b.dataset.bound = '1';
    b.onclick = e => {
      e.stopPropagation();
      const v = b.closest('.frame').querySelector('video');
      if (v && v.requestFullscreen) v.requestFullscreen().catch(() => { viewer = b.dataset.fs; render(); });
      else { viewer = b.dataset.fs; render(); }
    };
  });
  document.querySelectorAll('[data-share]:not([data-bound])').forEach(b => {
    b.dataset.bound = '1';
    b.onclick = async e => {
      e.stopPropagation();
      const i = store.data.items.find(x => x.id === b.dataset.share);
      if (!i || !i.url) return;
      const pl = P();
      try {
        if (pl?.Share) await pl.Share.share({ title: cleanTitle(i), url: i.url, dialogTitle: 'Share συνδέσμου' });
        else if (navigator.share) await navigator.share({ title: cleanTitle(i), url: i.url });
        else { await navigator.clipboard.writeText(i.url); alert('Ο σύνδεσμος αντιγράφηκε.'); }
      } catch {}
    };
  });
  document.querySelectorAll('[data-addlink]:not([data-bound])').forEach(b => {
    b.dataset.bound = '1';
    b.onclick = async e => {
      e.stopPropagation();
      const i = store.data.items.find(x => x.id === b.dataset.addlink);
      if (!i) return;
      const r0 = await ask('<h2>Σύνδεσμος για «' + esc(cleanTitle(i)) + '»</h2>' +
        '<input type="text" id="lu" placeholder="https://…">' +
        '<div class="row"><button class="btn" data-v="ok">Αποθήκευση</button><button class="btn" data-v="">Άκυρο</button></div>');
      if (r0.v !== 'ok') return;
      const raw = String(r0.fields.lu || '').trim();
      if (!raw) return;
      try {
        const r = canonicalize(raw);
        await store.setLink(i.sha256, r.url, r.raw);
        i.url = r.url; i.rawUrl = r.raw; i.updatedAt = new Date().toISOString();
        await store.upsert('items', i);
        render();
      } catch (err) { alert(err.message); }
    };
  });
}

function tileHTML(i) {
  const media = i.kind === 'image'
    ? '<img class="th" data-src="' + esc(conv(i.filePath)) + '" alt="">'
    : (i.thumbPath
      ? '<img class="th" data-src="' + esc(conv(i.thumbPath)) + '" alt="">'
      : '<div class="th nothumb">▶</div>') +
      '<span class="dur">' + fmtDur(i.durationMs) + '</span>' +
      (i.positionMs > 1000 ? '<span class="resbadge">συνέχεια ' + fmtDur(i.positionMs) + '</span>' : '') +
      (i.seenAt ? '<span class="seenbadge">✓</span>' : '');
  return '<figure class="gcell">' +
    '<div class="gmedia" data-view="' + i.id + '" role="button" tabindex="0">' + media +
    '<button class="tstar' + (i.starred ? ' on' : '') + '" data-star="' + i.id + '" aria-label="Αγαπημένο">' + ICON_STAR + '</button>' +
    '<button class="tlater' + ((i.collectionIds || []).length ? ' on' : '') + '" data-save="' + i.id + '" aria-label="Αποθήκευση σε συλλογή">' + ICON_BOOKMARK + '</button>' +
    '<button class="tcol' + (i.watchLater ? ' on' : '') + '" data-later="' + i.id + '" aria-label="Θα το δω">' + ICON_CLOCK + '</button>' +
    '</div>' +
    '<figcaption class="gname">' + esc(cleanTitle(i)) + '</figcaption></figure>';
}

function creatorSpace(c) {
  const vids = store.live('items').filter(i => i.creatorId === c.id && i.kind === 'video');
  const imgs = store.live('items').filter(i => i.creatorId === c.id && i.kind === 'image');
  const list = creatorTab === 'video' ? vids : imgs;
  return '<main><div class="space" id="space">' +
    '<div class="spacetabs">' +
    '<button class="stab' + (creatorTab === 'video' ? ' on' : '') + '" data-ctab="video">Βίντεο <span>' + vids.length + '</span></button>' +
    '<button class="stab' + (creatorTab === 'image' ? ' on' : '') + '" data-ctab="image">Εικόνες <span>' + imgs.length + '</span></button>' +
    '</div>' +
    '<div class="row exporter"><button class="btn small" id="copyout">Αντιγραφή πίσω</button><button class="btn warn small" id="moveout">Μεταφορά πίσω</button></div>' +
    '<div class="bar out" id="bar2" hidden><span id="fill2"></span></div><p class="muted" id="prog2"></p>' +
    (list.length ? '<div class="grid2">' + list.map(tileHTML).join('') + '</div>'
                 : '<p class="muted empty2">Κενό εδώ.</p>') +
    '</div></main>';
}

function mountSpace() {
  const space = document.getElementById('space');
  if (!space) return;
  spaceIO = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const el = e.target;
    const src = el.dataset.src;
    if (src) { el.src = src; delete el.dataset.src; if (el.tagName === 'VIDEO') el.load(); }
    spaceIO.unobserve(el);
  }), { root: space, rootMargin: '300px' });
  space.querySelectorAll('[data-src]').forEach(el => {
    el.addEventListener('error', () => {
      el.classList.add('broken');
      const box = el.closest('.gmedia');
      if (box) box.classList.add('noimg');
    }, { once: true });
    spaceIO.observe(el);
  });
}

function collectionView() {
  const all = store.live('items').filter(i => inCol(i, colId) && i.filePath);
  const vids = all.filter(i => i.kind === 'video');
  const imgs = all.filter(i => i.kind === 'image');
  const list = creatorTab === 'video' ? vids : imgs;
  return '<main><div class="space" id="space">' +
    '<div class="spacetabs">' +
    '<button class="stab' + (creatorTab === 'video' ? ' on' : '') + '" data-ctab="video">Βίντεο <span>' + vids.length + '</span></button>' +
    '<button class="stab' + (creatorTab === 'image' ? ' on' : '') + '" data-ctab="image">Εικόνες <span>' + imgs.length + '</span></button>' +
    '</div>' +
    (list.length ? '<div class="grid2">' + list.map(tileHTML).join('') + '</div>'
                 : '<p class="muted empty2">' + (colId === '__later' ? 'Κενή λίστα «θα το δω». Σημείωσε υλικό με το ρολόι πάνω στο πλαίσιο.' : 'Κενή συλλογή. Πάτα save σε υλικό και διάλεξέ την.') + '</p>') +
    '</div></main>';
}

function saveSheetHTML(i) {
  const cols = store.live('collections');
  return '<h2>Αποθήκευση σε συλλογή</h2>' +
    '<p class="muted">' + esc(cleanTitle(i)) + '</p>' +
    (cols.length ? '<div class="catlist">' + cols.map(c =>
      '<label class="check"><input type="checkbox" id="col_' + c.id + '"' + (inCol(i, c.id) ? ' checked' : '') + '> ' + esc(c.name) + '</label>').join('') + '</div>' : '') +
    '<input type="text" id="newcol" placeholder="νέα συλλογή με όνομα…">' +
    '<div class="row"><button class="btn" data-v="ok">Αποθήκευση</button><button class="btn" data-v="">Άκυρο</button></div>';
}

function catPanelView() {
  const cur = creator(currentId);
  const cats = store.live('categories');
  return '<div class="modal" id="catmodal"><div class="card"><h2>Κατηγορία</h2>' +
    '<p class="muted">Φίλτρο προβολής' + (cur ? ' · σύνδεση με «' + esc(cur.username) + '»' : '') + '</p>' +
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
  const c = creator(i.creatorId);
  return '<div class="viewer" id="viewer"><button class="icon-btn x" id="vclose">✕</button>' +
    (i.kind === 'image'
      ? '<img src="' + esc(conv(i.filePath)) + '" alt="">'
      : '<div class="vwrap"><video controls autoplay playsinline' + (i.thumbPath ? ' poster="' + esc(conv(i.thumbPath)) + '"' : '') + ' data-resume="' + i.id + '" src="' + esc(conv(i.filePath)) + '"></video>' +
        '<div class="gest" id="gest"></div><div class="gtoast" id="gtoast"></div></div>') +
    '<div class="vbar"><span class="t"><strong>' + esc(c ? c.username : '—') + '</strong> · ' + esc(cleanTitle(i)) +
    ((i.tags || []).length ? '<span class="tagrow">' + i.tags.map(t => '<span class="tag">' + esc(t) + '</span>').join('') + '</span>' : '') + '</span>' +
    '<button class="icon-btn' + (i.watchLater ? ' on' : '') + '" data-later="' + i.id + '" aria-label="Θα το δω">' + ICON_CLOCK + '</button>' +
    '<button class="icon-btn" data-editmeta="' + i.id + '" aria-label="Σημείωση και tags">' + ICON_NOTE + '</button>' +
    '<button class="star vstar' + (i.starred ? ' on' : '') + '" data-star="' + i.id + '" aria-label="Αγαπημένο">' + ICON_STAR + '</button>' +
    '<button class="icon-btn' + ((i.collectionIds || []).length ? ' on' : '') + '" data-save="' + i.id + '" aria-label="Αποθήκευση σε συλλογή">' + ICON_BOOKMARK + '</button>' +
    linkBar(i) + '</div></div>';
}

function bindGestures() {
  const g = document.getElementById('gest');
  const v = document.querySelector('#viewer video');
  const t = document.getElementById('gtoast');
  if (!g || !v) return;
  let last = 0, lpTimer = null, lp = false, prevRate = 1;
  const show = m => { if (!t) return; t.textContent = m; t.classList.add('on'); clearTimeout(show._t); show._t = setTimeout(() => t.classList.remove('on'), 700); };
  g.addEventListener('pointerdown', () => {
    lp = false;
    lpTimer = setTimeout(() => { lp = true; prevRate = v.playbackRate; v.playbackRate = 2; show('2×'); }, 450);
  });
  const up = () => { clearTimeout(lpTimer); if (lp) { v.playbackRate = prevRate; lp = false; } };
  g.addEventListener('pointerup', up);
  g.addEventListener('pointercancel', up);
  g.addEventListener('pointerleave', up);
  g.addEventListener('click', e => {
    if (lp) { lp = false; return; }
    const now = Date.now();
    const r = g.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    if (now - last < 300) {
      last = 0;
      if (x < 0.33) { v.currentTime = Math.max(0, v.currentTime - 10); show('−10″'); }
      else if (x > 0.67) { v.currentTime = Math.min(v.duration || 1e9, v.currentTime + 10); show('+10″'); }
      else { if (v.paused) v.play().catch(() => {}); else v.pause(); show(v.paused ? '❚❚' : '▶'); }
    } else {
      last = now;
      setTimeout(() => { if (last === now) { if (v.paused) v.play().catch(() => {}); else v.pause(); } }, 300);
    }
  });
}

function bindResume() {
  document.querySelectorAll('video[data-resume]:not([data-rb])').forEach(v => {
    v.dataset.rb = '1';
    const id = v.dataset.resume;
    v.addEventListener('loadedmetadata', () => {
      const i = store.data.items.find(x => x.id === id);
      if (i && i.positionMs > 1000 && i.positionMs < v.duration * 1000 - 2000) v.currentTime = i.positionMs / 1000;
    });
    const save = () => {
      const i = store.data.items.find(x => x.id === id);
      if (!i) return;
      const ms = v.ended ? 0 : Math.round(v.currentTime * 1000);
      if ((v.ended || (v.duration && v.currentTime / v.duration >= 0.9)) && !i.seenAt) {
        i.seenAt = new Date().toISOString();
        store.upsert('items', i);
      }
      if (Math.abs(ms - (i.positionMs || 0)) > 800) {
        i.positionMs = ms; i.updatedAt = new Date().toISOString();
        store.upsert('items', i);
      }
    };
    v.addEventListener('pause', save);
    v.addEventListener('ended', save);
  });
}

function wire() {
  const on = (id, ev, fn) => { const el = document.getElementById(id); if (el) el[ev] = fn; };
  on('menu', 'onclick', () => { drawerOpen = !drawerOpen; render(); });
  on('scrim', 'onclick', () => { drawerOpen = false; render(); });
  on('searchbtn', 'onclick', () => { searchOpen = !searchOpen; render(); const q = document.getElementById('q'); if (q) q.focus(); });
  on('q', 'oninput', e => { query = e.target.value; render(); const q = document.getElementById('q'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } });
  on('modevideo', 'onclick', () => { feedKind = 'video'; resetFeed(); render(); });
  on('modeimage', 'onclick', () => { feedKind = 'image'; resetFeed(); render(); });
  on('modefav', 'onclick', () => { feedKind = 'fav'; resetFeed(); render(); });
  on('seentgl', 'onclick', () => { hubOnlyUnseen = !hubOnlyUnseen; resetFeed(); render(); });
  on('qrestart', 'onclick', () => { hubOnlyUnseen = true; resetFeed(); render(); });
  on('qall', 'onclick', () => { hubOnlyUnseen = false; resetFeed(); render(); });
  on('dlim', 'onchange', e => { prefs = savePrefs({ dailyLimit: Math.max(0, parseInt(e.target.value, 10) || 0) }); resetFeed(); render(); });
  on('intgo', 'onclick', runIntegrity);
  document.querySelectorAll('[data-snaprestore]').forEach(b => b.onclick = async () => {
    const sn = store.snapshots.find(x => x.id === b.dataset.snaprestore);
    if (!sn) return;
    const r = await ask('<h2>Επαναφορά snapshot</h2><p class="muted">' + esc(sn.reason) + ' · ' + esc(sn.at.slice(0, 16).replace('T', ' ')) + '. Η τρέχουσα κατάσταση αντικαθίσταται.</p><div class="row"><button class="btn warn" data-v="yes">Επαναφορά</button><button class="btn" data-v="">Άκυρο</button></div>');
    if (r.v !== 'yes') return;
    await store.restoreSnapshot(sn.id);
    resetFeed(); render();
  });
  on('catbtn', 'onclick', () => { catPanel = true; render(); });
  on('catclose', 'onclick', () => { catPanel = false; render(); });
  on('catmodal', 'onclick', e => { if (e.target.id === 'catmodal') { catPanel = false; render(); } });
  on('assigncat', 'onclick', () => { catPanel = true; render(); });
  on('uncat', 'onclick', async () => {
    const cur = creator(currentId);
    if (!cur) return;
    cur.categoryId = null; cur.updatedAt = new Date().toISOString();
    await store.upsert('creators', cur);
    resetFeed(); render();
  });
  on('allbtn', 'onclick', () => { currentId = null; searchOpen = false; query = ''; resetFeed(); render(); });
  const closeViewer = () => { const vv = document.querySelector('#viewer video'); if (vv) vv.pause(); viewer = null; render(); };
  on('vclose', 'onclick', closeViewer);
  on('viewer', 'onclick', e => { if (e.target.id === 'viewer') closeViewer(); });
  on('undo', 'onclick', async () => { clearTimeout(undoTimer); const id = undoSnap; undoSnap = null; await store.restoreSnapshot(id); resetFeed(); render(); });
  on('delcreator', 'onclick', deleteCreator);
  on('movecreator', 'onclick', moveCreator);
  on('autoplay', 'onchange', e => { prefs = savePrefs({ autoplay: e.target.checked }); });
  on('themebtn', 'onclick', () => { prefs = savePrefs({ theme: prefs.theme === 'light' ? 'dark' : 'light' }); applyTheme(); render(); });
  const setChannel = (k, val) => {
    if (!hexRgb(val)) return;
    const mode = themeMode();
    const ch = channelsFor(mode);
    ch[k] = val.toLowerCase();
    prefs = savePrefs({ channels: { ...(prefs.channels || {}), [mode]: ch } });
    applyTheme();
    const c = document.getElementById('ch_' + k), hx = document.getElementById('hx_' + k);
    if (c) c.value = ch[k];
    if (hx) hx.value = ch[k];
  };
  CHANNELS.forEach(k => {
    on('ch_' + k, 'oninput', e => setChannel(k, e.target.value));
    on('hx_' + k, 'onchange', e => setChannel(k, e.target.value.trim()));
  });
  on('chreset', 'onclick', () => {
    const mode = themeMode();
    prefs = savePrefs({ channels: { ...(prefs.channels || {}), [mode]: { ...DEFAULT_CHANNELS[mode] } } });
    applyTheme(); render();
  });
  on('chrand', 'onclick', () => {
    const mode = themeMode();
    prefs = savePrefs({ channels: { ...(prefs.channels || {}), [mode]: randomChannels(mode) } });
    applyTheme(); render();
  });
  on('chcopy', 'onclick', async () => {
    const json = JSON.stringify(channelsFor(themeMode()), null, 2);
    try { await navigator.clipboard.writeText(json); alert('Η παλέτα αντιγράφηκε.'); }
    catch { alert(json); }
  });
  on('homebtn', 'onclick', goHub);
  on('brand', 'onclick', goHub);
  document.querySelectorAll('[data-cab]').forEach(b => b.onclick = () => { openCab[b.dataset.cab] = !openCab[b.dataset.cab]; render(); });
  document.querySelectorAll('[data-ctab]').forEach(b => b.onclick = () => { creatorTab = b.dataset.ctab; render(); });
  document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { currentId = b.dataset.open; colId = null; creatorTab = 'video'; searchOpen = false; query = ''; drawerOpen = false; resetFeed(); render(); });
  document.querySelectorAll('[data-openitem]').forEach(b => b.onclick = () => { const it = store.data.items.find(x => x.id === b.dataset.openitem); if (it && it.kind === 'image' && !it.seenAt) { it.seenAt = new Date().toISOString(); store.upsert('items', it); } viewer = b.dataset.openitem; searchOpen = false; query = ''; render(); });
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
      drawerOpen = false; searchOpen = false; query = ''; resetFeed(); render();
    } catch (e) { alert(e.message); }
  });
  on('addcol', 'onclick', async () => {
    const v = document.getElementById('newcolname').value.trim();
    if (!v) return;
    try { await store.upsert('collections', createCollection({ name: v })); render(); }
    catch (e) { alert(e.message); }
  });
  on('colrename', 'onclick', async () => {
    const c = store.live('collections').find(x => x.id === colId);
    if (!c) return;
    const r = await ask('<h2>Μετονομασία συλλογής</h2><input type="text" id="cn" value="' + esc(c.name) + '"><div class="row"><button class="btn" data-v="ok">Αποθήκευση</button><button class="btn" data-v="">Άκυρο</button></div>');
    if (r.v !== 'ok') return;
    const nm = String(r.fields.cn || '').trim();
    if (!nm) return;
    c.name = nm; c.updatedAt = new Date().toISOString();
    await store.upsert('collections', c);
    render();
  });
  on('coldel', 'onclick', async () => {
    const c = store.live('collections').find(x => x.id === colId);
    if (!c) return;
    const n = store.live('items').filter(i => inCol(i, c.id)).length;
    const r = await ask('<h2>Διαγραφή «' + esc(c.name) + '»</h2><p class="muted">' + n + ' αντικείμενα χάνουν την ένταξή τους· τα αρχεία και τα αγαπημένα μένουν.</p><div class="row"><button class="btn danger" data-v="yes">Διαγραφή</button><button class="btn" data-v="">Άκυρο</button></div>');
    if (r.v !== 'yes') return;
    const snap = await store.snapshot('delete-collection');
    for (const i of store.live('items').filter(x => inCol(x, c.id))) {
      i.collectionIds = (i.collectionIds || []).filter(x => x !== c.id);
      i.updatedAt = new Date().toISOString();
      await store.upsert('items', i);
    }
    await store.delete('collections', c.id);
    undoSnap = snap.id; colId = null; resetFeed(); render();
  });
  on('addcat', 'onclick', async () => {
    const v = document.getElementById('newcat').value.trim();
    if (!v) return;
    try { await store.upsert('categories', createCategory({ name: v })); render(); }
    catch (e) { alert(e.message); }
  });
  on('linkgo', 'onclick', runLinkTool);
  on('linkin', 'onkeydown', e => { if (e.key === 'Enter') runLinkTool(); });
  on('pickv', 'onclick', () => startImport(false));
  on('pickf', 'onclick', () => startImport(true));
  on('move', 'onchange', e => { moveEnabled = e.target.checked; });
  on('copyout', 'onclick', () => exportMedia(false, currentId));
  on('moveout', 'onclick', () => exportMedia(true, currentId));
  on('exp', 'onclick', exportBackup);
  on('imp', 'onclick', importBackup);
}

document.addEventListener('click', e => {
  if (e.target.closest('button')) return;
  const t = e.target.closest('[data-view]');
  if (!t) return;
  const it = store.data.items.find(x => x.id === t.dataset.view);
  if (it && it.kind === 'image' && !it.seenAt) { it.seenAt = new Date().toISOString(); store.upsert('items', it); }
  viewer = t.dataset.view; render();
});
document.addEventListener('keydown', e => {
  const t = e.target.closest ? e.target.closest('[data-view]') : null;
  if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); viewer = t.dataset.view; render(); }
});
document.addEventListener('pointerdown', e => {
  if (searchOpen && !e.target.closest('.searchwrap') && !e.target.closest('#searchbtn')) closeSearch();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSearch(); });

async function ocrItem(i) {
  const O = P()?.Ocr;
  if (!O || !i.filePath) return null;
  try { const r = await O.ocrFile({ path: i.filePath }); return String(r.text || ''); } catch { return null; }
}
async function attachOcrLink(i) {
  if (i.url || !i.sha256) return false;
  const u = extractUrl(i.ocrText || '');
  if (!u) return false;
  try {
    const c = canonicalize(u);
    await store.setLink(i.sha256, c.url, c.raw);
    i.url = c.url; i.rawUrl = c.raw;
    return true;
  } catch { return false; }
}
async function openEditMeta(i) {
  const r = await ask('<h2>Σημείωση & tags</h2>' +
    '<textarea id="nt" rows="4" placeholder="Τι κρατάς από αυτό…">' + esc(i.notes || '') + '</textarea>' +
    '<input type="text" id="tg" placeholder="tags, χωρισμένα με κόμμα" value="' + esc((i.tags || []).join(', ')) + '">' +
    '<label class="check"><input type="checkbox" id="unseen"' + (i.seenAt ? '' : ' checked') + '> Σημείωση ως αθέατο</label>' +
    (i.kind === 'image'
      ? (i.ocrText ? '<div class="linkres"><code style="white-space:pre-wrap">' + esc(i.ocrText.slice(0, 600)) + '</code></div>'
                   : '<p class="muted">Δεν έχει σαρωθεί κείμενο ακόμα.</p>') +
        '<div class="row"><button class="btn small" data-v="rescan">Επανασάρωση OCR</button></div>'
      : '') +
    '<div class="row"><button class="btn" data-v="ok">Αποθήκευση</button><button class="btn" data-v="">Άκυρο</button></div>');
  if (r.v === 'rescan') {
    const txt = await ocrItem(i);
    if (txt !== null) { i.ocrText = txt; await attachOcrLink(i); await store.upsert('items', i); }
    render();
    openEditMeta(i);
    return;
  }
  if (r.v !== 'ok') return;
  i.notes = String(r.fields.nt || '').slice(0, 2000);
  i.tags = parseTags(r.fields.tg);
  i.seenAt = r.fields.unseen ? '' : (i.seenAt || new Date().toISOString());
  i.updatedAt = new Date().toISOString();
  await store.upsert('items', i);
  render();
}

async function runIntegrity() {
  const Imp = P()?.Importer;
  const box = document.getElementById('intout');
  if (!Imp || !box) return;
  box.innerHTML = '<p class="muted">Ελέγχω…</p>';
  const disk = (await Imp.listFiles()).files || [];
  const refs = new Set();
  const problems = [];
  for (const i of store.live('items').filter(x => x.filePath)) {
    refs.add(i.filePath);
    if (i.thumbPath) refs.add(i.thumbPath);
    if (!i.sha256) continue;
    try {
      const r = await Imp.hashFile({ path: i.filePath });
      if (r.sha !== i.sha256) problems.push('ΑΛΛΟΙΩΜΕΝΟ: ' + cleanTitle(i));
    } catch { problems.push('ΛΕΙΠΕΙ: ' + cleanTitle(i)); }
  }
  const orphans = disk.filter(p => !refs.has(p) && !p.endsWith('.jpg') && p.indexOf('.part-') < 0);
  box.innerHTML = '<div class="linkres"><code>' +
    (problems.length ? problems.map(esc).join('<br>') : 'Όλα τα αρχεία ταιριάζουν με τα SHA-256 τους.') + '</code>' +
    '<p class="muted">Ορφανά στον δίσκο: ' + orphans.length + '</p>' +
    (orphans.length ? '<code>' + orphans.map(p => esc(p.split('/').pop())).join('<br>') + '</code>' : '') + '</div>';
}

function runLinkTool() {
  const inp = document.getElementById('linkin');
  const box = document.getElementById('linkout');
  if (!inp || !box) return;
  const raw = inp.value.trim();
  if (!raw) { box.innerHTML = '<p class="muted">Βάλε έναν σύνδεσμο.</p>'; return; }
  try {
    const r = canonicalize(raw);
    box.innerHTML = '<div class="linkres"><code>' + esc(r.url) + '</code>' +
      '<p class="muted">' + (r.shortener ? 'Shortener: κρατήθηκε ως έχει· η επίλυση θέλει δίκτυο.' : (r.changed ? 'Αφαιρέθηκαν tracking και περιττές παράμετροι.' : 'Ήδη καθαρός.')) + '</p>' +
      '<div class="row"><button class="btn small" data-copylink="' + esc(r.url) + '">Αντιγραφή</button>' +
      '<button class="btn small warn" data-sharelink="' + esc(r.url) + '">Share</button></div></div>';
  } catch (e) {
    box.innerHTML = '<p class="muted">' + esc(e.message) + '</p>';
  }
}

document.addEventListener('click', async e => {
  const c = e.target.closest('[data-copylink]');
  const sh = e.target.closest('[data-sharelink]');
  if (c) {
    try {
      await navigator.clipboard.writeText(c.dataset.copylink);
      c.textContent = 'Αντιγράφηκε';
      setTimeout(() => { c.textContent = 'Αντιγραφή'; }, 1500);
    } catch { alert(c.dataset.copylink); }
  } else if (sh) {
    const url = sh.dataset.sharelink;
    const pl = P();
    try {
      if (pl?.Share) await pl.Share.share({ url, dialogTitle: 'Share συνδέσμου' });
      else if (navigator.share) await navigator.share({ url });
      else { await navigator.clipboard.writeText(url); alert('Αντιγράφηκε.'); }
    } catch {}
  }
});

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
/* Διαβάζει τις τιμές των input ΠΡΙΝ κλείσει το modal — αλλιώς χάνονται. */
function ask(html) {
  return new Promise(resolve => {
    const d = document.createElement('div');
    d.className = 'modal';
    d.innerHTML = '<div class="card">' + html + '</div>';
    document.body.appendChild(d);
    d.querySelectorAll('button[data-v]').forEach(b => b.onclick = () => {
      const fields = {};
      d.querySelectorAll('input[id],textarea[id]').forEach(inp => { fields[inp.id] = inp.type === 'checkbox' ? inp.checked : inp.value; });
      const v = b.dataset.v;
      d.remove();
      resolve({ v, fields });
    });
  });
}

async function deleteCreator() {
  const c = creator(currentId);
  if (!c) return;
  const items = store.live('items').filter(i => i.creatorId === c.id);
  const r = await ask('<h2>Διαγραφή «' + esc(c.username) + '»</h2>' +
    '<p class="muted">Ο δημιουργός και τα ' + items.length + ' αρχεία του διαγράφονται. Οι σύνδεσμοι μένουν στο μητρώο ανά SHA-256. Αναίρεση εντός 5″.</p>' +
    '<div class="row"><button class="btn danger" data-v="yes">Διαγραφή</button><button class="btn" data-v="">Άκυρο</button></div>');
  if (r.v !== 'yes') return;
  const snap = await store.snapshot('delete-creator');
  const Imp = P()?.Importer;
  for (const i of items) {
    if (Imp && i.filePath) await Imp.deleteLibraryFile({ path: i.filePath }).catch(() => {});
    await store.delete('items', i.id);
  }
  await store.delete('creators', c.id);
  undoSnap = snap.id; currentId = null; searchOpen = false; query = ''; resetFeed(); render();
}

async function moveCreator() {
  const c = creator(currentId);
  if (!c) return;
  const others = store.live('creators').filter(x => x.id !== c.id);
  if (!others.length) { alert('Δεν υπάρχει άλλος δημιουργός.'); return; }
  const r = await ask('<h2>Μεταφορά περιεχομένου «' + esc(c.username) + '»</h2>' +
    '<p class="muted">Όλα τα αρχεία του πάνε στον φάκελο άλλου δημιουργού.</p>' +
    '<div class="catlist">' + others.map(o => '<button data-v="' + o.id + '">' + esc(o.username) + '</button>').join('') + '</div>' +
    '<div class="row"><button class="btn" data-v="">Άκυρο</button></div>');
  if (!r.v) return;
  const target = creator(r.v);
  const Imp = P()?.Importer;
  if (!Imp) { alert('Απαιτείται native build.'); return; }
  const snap = await store.snapshot('move-creator');
  await Imp.ensureCreatorDir({ username: target.username }).catch(() => {});
  for (const i of store.live('items').filter(x => x.creatorId === c.id)) {
    const placed = await Imp.placeForCreator({ path: i.filePath, username: target.username });
    i.creatorId = target.id; i.filePath = placed.path; i.updatedAt = new Date().toISOString();
    await store.upsert('items', i);
  }
  undoSnap = snap.id; currentId = null; resetFeed(); render();
}

async function startImport(folder, prefiles) {
  if (busy) return;
  const Imp = P()?.Importer;
  if (!Imp) { alert('Η εισαγωγή απαιτεί το native build στο κινητό.'); return; }
  busy = true;
  try {
    let files, folderName = '';
    if (prefiles && prefiles.length) {
      files = prefiles;
    } else if (folder) {
      const t = await Imp.pickFolder();
      folderName = (t.name || '').split(':').pop().split('/').filter(Boolean).pop() || '';
      files = (await Imp.listFolder({ treeUri: t.treeUri })).files;
    } else files = (await Imp.pickVideos()).files;
    if (!files.length) { say('Κενή επιλογή.'); return; }
    const existing = store.live('creators').map(c => c.username);
    const a0 = await ask('<h2>Δημιουργός για ' + files.length + ' αρχεία</h2>' +
      '<input type="text" id="cu" value="' + esc(folderName) + '" placeholder="username" list="cl">' +
      '<datalist id="cl">' + existing.map(u => '<option value="' + esc(u) + '">').join('') + '</datalist>' +
      '<div class="row"><button class="btn" data-v="ok">Συνέχεια</button><button class="btn" data-v="">Άκυρο</button></div>');
    if (a0.v === '') return;
    const name = String(a0.fields.cu || '').trim() || folderName || 'unknown';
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
        const dr = await ask('<h2>Διπλότυπο: ' + esc(s.name) + '</h2><p class="muted">Ίδιο SHA-256 με «' + esc(cleanTitle(dup.match)) + '».</p>' +
          '<div class="row"><button class="btn warn" data-v="replace">Αντικατάσταση</button><button class="btn" data-v="keep">Διατήρηση παλιού</button></div>');
        action = dr.v;
      }
      if (action === 'replace') { await Imp.deleteLibraryFile({ path: dup.match.filePath }); await store.delete('items', dup.match.id); replaced++; }
      if (action === 'keep') { await Imp.deleteLibraryFile({ path: s.path }); skipped++; }
      else {
        const placed = await Imp.placeForCreator({ path: s.path, username: name });
        const thumb = placed.poster || s.poster || '';
        const reg = store.getLink(s.sha256) || store.data.items.find(x => x.sha256 === s.sha256 && x.url) || null;
        const rec = createItem({
          kind: classify(s.mime, s.name),
          title: s.name, filePath: placed.path, mime: s.mime, sizeBytes: s.size,
          durationMs: s.duration, sha256: s.sha256, creatorId: c.id, status: 'imported', thumbPath: thumb,
          url: reg ? reg.url : '', rawUrl: reg ? reg.rawUrl : ''
        });
        if (rec.kind === 'image') {
          const txt = await ocrItem(rec);
          if (txt !== null) { rec.ocrText = txt; await attachOcrLink(rec); }
        }
        await store.upsert('items', rec);
        committed++;
      }
      if (moveEnabled) await Imp.deleteSource({ uri: s.uri }).catch(() => {});
    }
    drawerOpen = false; searchOpen = false; query = ''; resetFeed();
    progress(100, 'Τέλος: ' + committed + ' νέα, ' + replaced + ' αντικαταστάσεις, ' + skipped + ' διατηρήθηκαν.');
    render();
  } catch (e) { alert('Σφάλμα εισαγωγής: ' + (e.message || e)); }
  finally { busy = false; }
}

async function exportMedia(move, cid) {
  if (busy) return;
  const E = P()?.Exporter, Imp = P()?.Importer;
  if (!E || !Imp) { alert('Η εξαγωγή απαιτεί το native build.'); return; }
  const media = store.live('items').filter(i => isMedia(i) && i.filePath && (!cid || i.creatorId === cid));
  if (!media.length) { say('Δεν υπάρχουν media εδώ.'); return; }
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
    if (move) {
      catFilter = null;
      const left = store.live('items').filter(i => isMedia(i) && i.filePath);
      if (!left.some(i => i.kind === feedKind) && left.length) feedKind = left[0].kind;
      goHub();
    } else render();
  } catch (e) { alert('Σφάλμα εξαγωγής: ' + (e.message || e)); }
  finally { busy = false; }
}

async function exportBackup() {
  try {
    let json = await sealBackup(store.exportData());
    const encOn = document.getElementById('encchk');
    if (encOn && encOn.checked) {
      const pass = (document.getElementById('encpass') || {}).value || '';
      if (!pass) { alert('Βάλε κωδικό για την κρυπτογράφηση.'); return; }
      json = await encryptBackup(json, pass);
    }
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
      let text = await f.text();
      let probe = null; try { probe = JSON.parse(text); } catch {}
      if (probe && probe.enc) {
        const r = await ask('<h2>Κρυπτογραφημένο αντίγραφο</h2><input type="text" id="bp" placeholder="κωδικός"><div class="row"><button class="btn" data-v="ok">Άνοιγμα</button><button class="btn" data-v="">Άκυρο</button></div>');
        if (r.v !== 'ok') return;
        text = await decryptBackup(text, String(r.fields.bp || ''));
      }
      const data = await openBackup(text);
      if (!Array.isArray(data.links) || !data.links.length) data.links = store.data.links;
      if (!Array.isArray(data.collections) || !data.collections.length) data.collections = store.data.collections;
      await store.replaceAll(data, 'import');
      resetFeed(); render();
    } catch (e) { alert('Απορρίφθηκε: ' + e.message); }
  };
  inp.click();
}

async function migratePosters() {
  const Imp = P()?.Importer;
  if (!Imp) return;
  const todo = store.live('items').filter(x => x.kind === 'video' && x.filePath && !x.thumbPath);
  for (let i = 0; i < todo.length; i += 4) {
    if (document.hidden) return;
    for (const it of todo.slice(i, i + 4)) {
      try {
        const r = await Imp.makePoster({ path: it.filePath });
        it.thumbPath = r.poster || '';
        it.updatedAt = new Date().toISOString();
        await store.upsert('items', it);
      } catch {}
    }
    if (currentId || colId) render();
    await new Promise(r => setTimeout(r, 250));
  }
}
setTimeout(migratePosters, 400);
async function migrateOcr() {
  const O = P()?.Ocr;
  if (!O) return;
  const todo = store.live('items').filter(x => x.kind === 'image' && x.filePath && !x.ocrText);
  for (let i = 0; i < todo.length; i += 3) {
    if (document.hidden) return;
    for (const it of todo.slice(i, i + 3)) {
      const txt = await ocrItem(it);
      if (txt === null) continue;
      it.ocrText = txt;
      await attachOcrLink(it);
      it.updatedAt = new Date().toISOString();
      await store.upsert('items', it);
    }
    await new Promise(r => setTimeout(r, 250));
  }
  render();
}
setTimeout(migrateOcr, 900);

async function consumeShare() {
  const S = P()?.ShareIn;
  if (!S) return;
  let r;
  try { r = await S.getShare(); } catch { return; }
  if (r.files && r.files.length) { startImport(false, r.files); return; }
  if (r.texts && r.texts.length) {
    const url = extractUrl(r.texts.join('\n'));
    if (!url) { alert('Το κοινόχρηστο κείμενο δεν περιέχει σύνδεσμο.'); return; }
    let clean;
    try { clean = canonicalize(url); } catch (e) { alert(e.message); return; }
    const existing = store.live('creators').map(c => c.username);
    const a = await ask('<h2>Κοινόχρηστος σύνδεσμος</h2>' +
      '<div class="linkres"><code>' + esc(clean.url) + '</code></div>' +
      '<input type="text" id="sc" placeholder="δημιουργός (προαιρετικά)" list="scl">' +
      '<datalist id="scl">' + existing.map(u => '<option value="' + esc(u) + '">').join('') + '</datalist>' +
      '<div class="row"><button class="btn" data-v="ok">Αποθήκευση</button><button class="btn" data-v="">Άκυρο</button></div>');
    if (a.v !== 'ok') return;
    const nm = String(a.fields.sc || '').trim();
    let c = nm ? store.live('creators').find(x => x.username === nm) : null;
    if (nm && !c) c = await store.upsert('creators', createCreator({ username: nm }));
    await store.upsert('items', createItem({
      kind: 'link', url: clean.url, rawUrl: clean.raw,
      title: clean.url.replace(/^https?:\/\//, '').slice(0, 120),
      creatorId: c ? c.id : null, status: 'linked'
    }));
    render();
  }
}
setTimeout(consumeShare, 600);
const AppP = P()?.App;
if (AppP && AppP.addListener) AppP.addListener('resume', () => consumeShare());
document.addEventListener('visibilitychange', () => { if (!document.hidden) consumeShare(); });


render();
