import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const th = readFileSync('ui/core/theme.js', 'utf8');
const app = readFileSync('ui/app.js', 'utf8');
test('VISUAL: τέσσερις πηγές, χωρίς ανεξάρτητο highlight', () => {
  assert.ok(th.includes("VISUAL_CHANNELS = ['primary', 'secondary', 'tertiary', 'emissive']"));
  assert.ok(app.includes('VISUAL_CHANNELS'));
  assert.ok(app.includes("const keys = music ? CHANNELS : VISUAL_CHANNELS;"));
  assert.ok(app.includes('out.highlight = accentHi(out.tertiary, out.primary);'));
});
test('VISUAL: το highlight παράγεται όπως στο δημόσιο derive', () => {
  assert.ok(app.includes('function accentHi'));
  assert.ok(app.includes("lumLocal(primary) < 0.35 ? [255, 255, 255] : [0, 0, 0]"));
  assert.ok(app.includes('0.28'));
});
test('το συρτάρι δείχνει τις πηγές του ενεργού κόσμου', () => {
  assert.ok(app.includes('function chKeys()'));
  assert.ok(app.includes("chKeys().map(k => '<div class=\"swatchrow\">"));
  assert.equal(app.includes("CHANNELS.map(k => '<div class=\"swatchrow\">"), false);
});
test('MUSIC: πέντε πηγές, το highlight μένει ανεξάρτητο', () => {
  assert.ok(/CHANNELS = \[[^\]]*'highlight'/.test(th));
  assert.ok(app.includes("out.highlight = /^#[0-9a-fA-F]{6}$/.test(h) ? h.toLowerCase() : out.tertiary;"));
  assert.equal(app.includes("for (const bank of ['channels', 'musicChannels'])"), false);
});
