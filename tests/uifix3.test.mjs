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
test('οι καρτέλες Είδη και Γλώσσες επαναφέρονται μετά από reload', () => {
  assert.ok(app.includes("['artists', 'albums', 'playlists', 'genres', 'langs']"));
});

test('η καρτέλα Άλμπουμ εμφανίζεται μόνο όταν υπάρχουν πραγματικά album', () => {
  assert.ok(app.includes("const realAlbums = repo.albums.filter(a => a.name !== 'Χωρίς άλμπουμ');"));
  assert.ok(app.includes("if (mTab === 'albums' && realAlbums.length === 0) mTab = 'artists';"));
  assert.ok(app.includes("(realAlbums.length ? '<button class=\"stab'"));
});

test('η Σύνδεση σέβεται τον τύπο που φαίνεται στην οθόνη', () => {
  assert.ok(app.includes("const kindEl = document.getElementById('sel_kind');"));
  assert.ok(app.includes("? kindEl.value : sel.kind;"));
  assert.ok(app.includes("closest('#sel_kind')"));
  assert.equal(app.includes('  const kind = sel.kind;\n'), false);
});
test('το κενό λέει την αλήθεια ανά καρτέλα', () => {
  assert.ok(app.includes('Δεν υπάρχουν είδη.'));
  assert.ok(app.includes('Δεν υπάρχουν γλώσσες.'));
  assert.ok(app.includes("mTab === 'genres' ? 'Δεν υπάρχουν είδη."));
});
