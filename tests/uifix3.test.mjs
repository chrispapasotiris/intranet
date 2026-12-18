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
