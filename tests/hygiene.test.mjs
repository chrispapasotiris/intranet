import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
test('CSS: καμία νεκρή οικογένεια προβολέα/radar/bracket/chip', () => {
  const c = readFileSync('ui/styles.css', 'utf8');
  for (const dead of ['.pj-svg', '.lyr-anim-radar', '.lyr-anim-center', '.lyr-bracket', '.lyrchip', '.lyr-min', '.lz-hl'])
    assert.equal(c.includes(dead), false, dead);
  assert.ok(c.includes('.pj-canvas'));
  assert.ok(c.includes('.lyrhandle'));
  assert.ok(c.includes('.lyr-grip'));
});
test('app: κανένα νεκρό branch radar/corners', () => {
  const s = readFileSync('ui/app.js', 'utf8');
  assert.equal(s.includes("anim === 'radar'"), false);
  assert.equal(s.includes("anim === 'corners'"), false);
  assert.equal(s.includes('lyr-bracket'), false);
});
test('repo: rust target εκτός git, M93F στη scripts/', () => {
  const g = readFileSync('.gitignore', 'utf8');
  assert.ok(g.includes('rust/intranet-core/target/'));
  assert.equal(existsSync('M93F.py'), false);
  assert.ok(existsSync('scripts/M93F.py'));
});
