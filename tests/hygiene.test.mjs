import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
test('CSS: νεκρές οικογένειες έξω, ζωντανές μέσα', () => {
  const c = readFileSync('ui/styles.css', 'utf8');
  for (const d of ['.pj-svg', '.lyr-anim-radar', '.lyr-anim-center', '.lyr-bracket', '.lyrchip', '.lyr-min', '.lz-hl', '.lyr-corner'])
    assert.equal(c.includes(d), false, d);
  assert.ok(c.includes('.pj-canvas'));
  assert.ok(c.includes('.lyrhandle'));
  assert.ok(c.includes('.lyr-grip'));
  assert.ok(c.includes('.lyrics-panel'));
});
test('app: κανένα νεκρό branch', () => {
  const s = readFileSync('ui/app.js', 'utf8');
  assert.equal(s.includes("anim === 'radar'"), false);
  assert.equal(s.includes("anim === 'corners'"), false);
  assert.equal(s.includes('lyr-bracket'), false);
});
test('repo: rust target εκτός git, M93F στη scripts/', () => {
  assert.ok(readFileSync('.gitignore', 'utf8').includes('rust/intranet-core/target/'));
  assert.equal(existsSync('M93F.py'), false);
  assert.ok(existsSync('scripts/M93F.py'));
});
