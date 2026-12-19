import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const app = readFileSync('ui/app.js', 'utf8');
const css = readFileSync('ui/styles.css', 'utf8');
const lz = readFileSync('ui/core/laser.js', 'utf8');
test('παλέτα: το key του πάνελ περιλαμβάνει υπογραφή χρωμάτων', () => {
  assert.ok(app.includes('function paletteSig'));
  assert.ok(app.includes("+ '|' + paletteSig()"));
});
test('παλέτα: η αλλαγή καναλιού ξαναβάφει τις επιφάνειες', () => {
  assert.ok(app.includes('function rethemeSurfaces'));
  assert.ok(app.includes('applyTheme();\n    rethemeSurfaces();'));
});
test('παλέτα: κανένα καρφωτό βυσσινί/μελάνι σε handle, hull, iris, covph, lyraff', () => {
  for (const bad of ['[122, 44, 190]', '[8, 3, 13], 0.82)'])
    assert.equal(app.includes(bad), false, bad);
  for (const bad of ['#8a2be2', '#5a2ea6', '#08030d', '#2a2130', 'rgba(25,29,33', '#101214'])
    assert.equal(css.includes(bad), false, bad);
  assert.equal(lz.includes("g.fillStyle = '#060309'"), false);
});
test('παλέτα: το handle δένεται στην παλέτα μέσω palHi', () => {
  assert.ok(app.includes('const gtc = palHi();'));
  assert.ok(app.includes("grip.style.border = '1px solid rgba(' + gtc.join(',') + ',0.55)'"));
});
