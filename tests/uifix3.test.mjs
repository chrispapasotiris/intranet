import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const app = readFileSync('ui/app.js','utf8');
const css = readFileSync('ui/styles.css','utf8');
test('τέλος ουράς: καμία γυμνή εισαγωγή κάρτας', () => {
  const bare = app.split("feed.insertAdjacentHTML('beforeend', endCard());").length - 1;
  const guarded = app.split("if (feed.querySelector('.endcard') === null) feed.insertAdjacentHTML('beforeend', endCard());").length - 1;
  assert.equal(bare - guarded, 0);
  assert.ok(guarded >= 1);
});
test('topbar: λευκά σχέδια, ο μοχλός ανέπαφος', () => {
  assert.ok(css.includes('.topbar .icon-btn svg{color:var(--text)}'));
  const b = css.slice(css.indexOf('/* topbar-white-glyphs */'));
  assert.equal(b.includes('.wseg'), false);
  assert.equal(b.includes('.stab'), false);
});
test('θέμα: τρεις επιλογές, ζωντανό σύστημα, καλείται πραγματικά', () => {
  assert.ok(app.includes('function mountThemeSeg'));
  assert.ok(app.includes("['light', 'dark', 'system'].map"));
  assert.ok(app.includes('role="radiogroup"'));
  assert.ok(app.includes("b.setAttribute('aria-checked'"));
  const r = app.slice(app.indexOf('function render()'));
  const body = r.slice(0, r.indexOf('\n}') + 2);
  assert.ok(body.includes('mountThemeSeg();'), 'δεν καλείται από τη render');
});
test('θέμα: καμία γυμνή κλήση matchMedia που ρίχνει το module', () => {
  assert.ok(app.includes('function prefersDark'));
  assert.ok(app.includes("typeof matchMedia !== 'function'"));
  assert.ok(app.includes('function watchSystemTheme'));
  assert.ok(app.includes('m.addListener'));
  assert.equal(/^matchMedia\(/m.test(app), false);
  assert.ok(app.includes("return prefersDark() ? 'dark' : 'light';"));
});

test('θέμα: σχέδιο διαύλου με εικονίδια και ετικέτες', () => {
  assert.ok(app.includes('class="dseg" id="themeSeg" role="radiogroup"'));
  assert.ok(app.includes('Φωτεινό') && app.includes('Σκοτεινό') && app.includes('Σύστημα'));
  assert.ok(app.includes('M20.2 14.6A8.6 8.6 0 0 1 9.4 3.8'));
  assert.ok(app.includes('<rect x="3" y="4.5" width="18" height="12.5" rx="2"/>'));
  assert.ok(css.includes('.dseg-btn[aria-checked="true"]{background:var(--hi);color:var(--seg-ink,#101418);font-weight:600}'));
  assert.ok(css.includes('.dseg{margin-inline:auto;width:100%;max-width:360px;display:flex;gap:6px;background:var(--bg)'));
  assert.ok(app.includes("seg.style.setProperty('--seg-ink'"));
});

test('θέμα: ανά κόσμο, default σύστημα, χωρίς κοινό σχόλιο', () => {
  assert.ok(app.includes('function themePref'));
  assert.ok(app.includes("const t = (prefs.themes || {})[world];"));
  assert.ok(app.includes("[world]: b.dataset.themeValue"));
  assert.equal(app.includes('στους δύο κόσμους'), false);
  assert.ok(css.includes('.dseg{margin-inline:auto;width:100%;max-width:360px;'));
});

test('το κουμπί θέματος έφυγε από το topbar μαζί με το wiring', () => {
  assert.equal(app.includes('id="themebtn"'), false);
  assert.equal(app.includes("on('themebtn'"), false);
  assert.equal(app.includes('savePrefs({ theme:'), false);
});
test('η Σύνδεση σέβεται τον τύπο που φαίνεται στην οθόνη', () => {
  assert.ok(app.includes("const kindEl = document.getElementById('sel_kind');"));
  assert.ok(app.includes("? kindEl.value : sel.kind;"));
  assert.ok(app.includes("closest('#sel_kind')"));
  assert.equal(app.includes('  const kind = sel.kind;\n'), false);
});

test('η palHi δεν καλεί τον εαυτό της και έχει πραγματικό fallback', () => {
  const i = app.indexOf('function palHi()');
  const body = app.slice(app.indexOf("\n", i), app.indexOf('\n}', i));
  assert.equal(body.includes('palHi()'), false);
  assert.ok(body.includes("getPropertyValue('--tertiary')"));
  assert.ok(body.includes("typeof getComputedStyle !== 'function'"));
});
test('το resetFeed αδειάζει το feedShown μία φορά', () => {
  assert.equal(app.includes('feedShown = []; feedShown = [];'), false);
});

test('ένα grip, στη γραμμή κεφαλίδας, ίδια γεωμετρία και εμφάνιση', () => {
  assert.ok(app.includes("headRow.insertBefore(gripEl, headRow.querySelector('select') || null);"));
  assert.equal(app.includes('topEl.insertBefore(gripEl, topEl.firstChild);'), false);
  assert.equal(app.includes('width:84px;height:16px;margin:4px auto 0'), false);
  assert.ok(app.includes('width:66px;height:22px;margin:0'));
  assert.equal(app.includes("grip.style.background = 'linear-gradient(100deg, '"), false);
  const i = app.indexOf('function mountLyricsPanel(');
  const body = app.slice(i, app.indexOf('\n}\n', i));
  assert.ok(body.includes('alignLyricsHead();'));
});
test('το πλαίσιο αποκαλύπτεται ακόμα κι αν το laser δεν ολοκληρώσει', () => {
  assert.ok(app.includes('const reveal = () =>'));
  assert.ok(app.includes("cv.clientWidth === 0 || cv.clientHeight === 0"));
  assert.ok(app.includes('}, 3200);'));
});

test('το chip έχει πάντα ορατή θέση και δεν αλλοιώνει την κατάσταση στίχων', () => {
  const i = app.indexOf('function mountLyricsChip(');
  const body = app.slice(i, app.indexOf('\n}', i));
  assert.ok(body.includes("b.style.position = 'fixed';"));
  assert.ok(body.includes('document.body.appendChild(b);'));
  assert.equal(body.includes('lyricsOn = false;'), false);
  assert.equal(body.includes('mountLyricsPanel();'), false);
});

test('οι στίχοι δεν ανάβουν μόνοι τους και κρατούν την πρόθεση του χρήστη', () => {
  assert.ok(app.includes('const lyrWasOn = lyricsOn;'));
  assert.ok(app.includes("lyricsOn = lyrWasOn && raw !== '';"));
  assert.equal(app.includes("lyricsOn = raw !== '';"), false);
});
test('η αποθηκευμένη επιλογή μουσικής επικυρώνεται', () => {
  assert.ok(app.includes("['now', 'favorites', 'all'].includes(u.mSel)"));
  assert.equal(app.includes('if (u.mSel) mSel = u.mSel;'), false);
});
test('παλέτα: palInk φυλαγμένη και το chip έχει πραγματικό δεύτερο stop', () => {
  const i = app.indexOf('function palInk()');
  assert.ok(app.slice(i, app.indexOf('\n}', i)).includes("typeof getComputedStyle !== 'function'"));
  assert.equal(app.includes('mixRgb(tcH, palHi(), 0.5)'), false);
  assert.ok(app.includes('const vio = mixRgb(tcH, emRgb, 0.5);'));
});
test('το Αποθετήριο δεν εμφανίζεται στις ρυθμίσεις της μουσικής', () => {
  assert.ok(app.includes("(world === 'music' ? '' : cabinet('repo', 'Αποθετήριο',"));
});

test('η επαναφορά ουράς οπλίζει το audio και δεν ψεύδεται για την κατάσταση', () => {
  const i = app.indexOf('function restoreQueue()');
  const body = app.slice(i, app.indexOf('\n}', i));
  assert.ok(body.includes('MUS_EL.src = mediaSrc(Q[PS.index]);'));
  assert.ok(body.includes('MUS_EL.load();'));
  assert.ok(body.indexOf('MUS_EL.load();') < body.indexOf('PS.loaded = true;'));
});
test('οι αυτόματοι στίχοι δεν γράφονται μόνιμα χωρίς επικύρωση', () => {
  assert.equal(app.includes("lyrics: raw, lyricsAt:"), false);
  assert.ok(app.includes("if (got && got.raw) raw = String(got.raw);"));
});
test('νεκρός κώδικας και τίτλοι αφαιρεθέντων έχουν φύγει', () => {
  assert.equal(app.includes('function alignHighlight'), false);
  assert.equal(app.includes('alignHighlight();'), false);
  assert.equal(app.includes("mSel.startsWith('genre:')"), false);
  assert.equal(app.includes("mSel.startsWith('lang:')"), false);
});

test('οι χειρονομίες του πλαισίου δεν καταπίνουν την επιλογή κίνησης', () => {
  assert.ok(app.includes("const interactive = t => !!(t && t.closest && t.closest('select, option, input, textarea, button, a, label'));"));
  assert.ok(app.includes("if (interactive(e.target) && !(e.target.closest && e.target.closest('.lyr-grip'))) { dy0 = null; downGrip = false; return; }"));
  assert.ok(app.includes('if (downGrip && dy0 !== null'));
  assert.ok(app.includes("e.target.closest('.lyr-grip') || e.target.closest('select, option, input, textarea, button, a, label')"));
  assert.ok(app.includes("row.style.gap = '14px';"));
});
test("το handle LYRICS: floating μόνο εκτός του Τώρα παίζει", () => {
  const Q = String.fromCharCode(39);
  const g = app.indexOf("if (world === " + Q + "music" + Q + " && mSel === " + Q + "now" + Q + ") return;");
  const f = app.lastIndexOf("b.style.position = " + Q + "fixed" + Q + ";");
  const host = app.indexOf("findMiniBar()");
  assert.ok(g > 0);
  assert.ok(f > 0);
  assert.ok(host > 0 && g > host);
  assert.ok(g < f);
  assert.ok(app.includes("selHost.appendChild(b);"));
});
test("CSS: grip χωρίς οριζόντια επικάλυψη και μπάρα κύλισης χωρίς μαύρο περίγραμμα", () => {
  assert.ok(css.includes(".lyr-grip::before{inset:-8px 0}"));
  assert.ok(css.includes("#lyr_anim{position:relative;z-index:3}"));
  assert.ok(css.includes("border:0;border-radius:999px;box-shadow:none}"));
});

test('κεφαλίδα στίχων: διακόπτης τόνου και μολύβι κολλητά στην επιλογή κίνησης', () => {
  assert.ok(app.includes("tone.id = 'lyr_tone';"));
  assert.ok(app.includes('class="lyr-dot-calm"') && app.includes('class="lyr-dot-vivid"'));
  assert.ok(app.includes("pen.id = 'lyr_edit';"));
  assert.ok(app.includes('pen.innerHTML = ICON_PENCIL;'));
  assert.ok(app.includes("tools.className = 'lyr-tools';"));
  assert.ok(app.includes('if (pen.parentElement !== tools) tools.appendChild(pen);'));
  assert.ok(app.includes('if (sel !== null && sel.parentElement !== tools) tools.appendChild(sel);'));
  assert.ok(app.includes("row.style.display = 'flex';"));
  assert.ok(css.includes('.lyr-tools{display:flex;align-items:center;gap:0;flex:none}'));
  assert.ok(css.includes('#lyr_anim{margin-left:0;border-radius:0 6px 6px 0}'));
});
test('ήπιος τόνος: χωρίς λάμψη και με χρώμα κειμένου για διάβασμα', () => {
  assert.ok(app.includes("const calm = prefs.lyricsTone === 'calm';"));
  assert.ok(app.includes("box.dataset.tone = calm ? 'calm' : 'vivid';"));
  assert.ok(app.includes("panel.style.filter = 'none';"));
  assert.ok(css.includes('#lyrics_panel_container[data-tone="calm"] .lyrics-title{color:var(--text);text-shadow:none}'));
});
test("η διαγραφή στίχων καθαρίζει βιβλιοθήκη, κρυφή μνήμη και κατάσταση", () => {
 assert.ok(app.includes("await removeLyrics(it);"));
 assert.ok(app.includes("lyrCache.delete(it.id);"));
 assert.ok(app.includes("mountLyricsAffordance();"));
 assert.equal(app.includes("lyr_del"), false);
});
test("το λέιζερ ακολουθεί την παλέτα και δέχεται hex ώστε να μη γυρίζει η καρφωμένη φούξια", () => {
 assert.ok(app.includes("function palBeam()"));
 const i = app.indexOf("function palBeam()");
 const body = app.slice(i, app.indexOf(String.fromCharCode(10) + "}", i));
 assert.ok(body.indexOf("--tertiary") < body.indexOf("--highlight"));
 assert.ok(app.includes("const col = " + String.fromCharCode(39) + "#" + String.fromCharCode(39) + " + palBeam().map("));
 assert.equal(app.includes("const col = rgbStr(palBeam());"), false);
 assert.equal(app.includes("const col = rgbStr(palHi());"), false);
});
test('τα εφέ στίχων δέχονται hex, ώστε το hexRgb να μη γυρίζει την καρφωμένη φούξια', () => {
  assert.ok(app.includes('function rgbHex(c)'));
  assert.equal(app.includes('const col = rgbStr(palBeam());'), false);
  assert.ok(app.includes("const col = '#' + palBeam().map("));
  const i = app.indexOf('function palBeam()');
  const body = app.slice(i, app.indexOf('\n}', i));
  assert.ok(body.indexOf('--tertiary') < body.indexOf('--highlight'));
});
test('καμία καρφωμένη φούξια στο CSS των στίχων', () => {
  assert.equal(css.includes('rgba(180,80,180'), false);
});

test("ο επεξεργαστής στίχων είναι πάνω από το πλαίσιο, με ένα κουμπί αφαίρεσης και ίσα μεγέθη", () => {
  const Q = String.fromCharCode(39);
  assert.ok(css.includes("#lyredit{z-index:200}"));
  assert.equal(app.includes("lyr_del"), false);
  assert.ok(app.includes("b.textContent = " + Q + "Αφαίρεση στίχων" + Q + ";"));
  assert.ok(app.includes("b.className = " + Q + "btn small warn" + Q + ";"));
  assert.ok(app.includes("b.classList.add(" + Q + "btn" + Q + ", " + Q + "small" + Q + ");"));
  assert.ok(css.includes("#lyredit .upfoot .btn{flex:1 1 0;min-width:0;padding:9px 12px;font-size:.85rem;line-height:1.2}"));
});
test('η ετικέτα αποθήκευσης ξεχωρίζει πρώτη εισαγωγή από αλλαγή', () => {
  assert.ok(app.includes("const seed = lyrCache.get(it.id) || it.lyrics || '';"));
  assert.ok(app.includes('const hasLyrics = !!seed.trim();'));
  assert.ok(app.includes("(hasLyrics ? 'Αποθήκευση αλλαγών' : 'Αποθήκευση')"));
  assert.equal(app.includes("const hasLyrics = !!(it.lyrics || '').trim();"), false);
});
test('η επικόλληση στίχων καθαρίζει αόρατους χαρακτήρες επιτόπου', () => {
  assert.ok(app.includes("import { stripInvisible } from './core/textclean.js';"));
  assert.ok(app.includes("ta.addEventListener('paste', ev => {"));
  assert.ok(app.includes('const clean = stripInvisible(txt);'));
  assert.ok(app.includes("ta.setRangeText(clean, ta.selectionStart, ta.selectionEnd, 'end');"));
});
test('αφαίρεση αδειάζει το πεδίο, και το κενό στην αποθήκευση σβήνει τους στίχους', () => {
  assert.ok(app.includes("b.textContent = 'Αφαίρεση στίχων';"));
  assert.ok(app.includes("ta.value = '';"));
  assert.ok(app.includes("if (clean.trim() === '') {"));
  assert.ok(app.includes('await removeLyrics(it);'));
  assert.ok(app.includes('lyrCache.delete(it.id);'));
  assert.ok(app.includes('await saveLyricsUnified(it, clean);'));
});

test("ο επεξεργαστής ανοίγει με τους πραγματικούς στίχους, και από την κρυφή μνήμη", () => {
  const Q = String.fromCharCode(39);
  assert.ok(app.includes("const seed = lyrCache.get(it.id) || it.lyrics || " + Q + Q + ";"));
  assert.ok(app.includes("const hasLyrics = !!seed.trim();"));
  assert.ok(app.includes("esc(seed)"));
});
