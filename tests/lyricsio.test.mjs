import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const calls = [];
const b64 = s => Buffer.from(s, 'utf8').toString('base64');
globalThis.window = { Capacitor: { Plugins: { Importer: {
  readBytes: async ({ path }) => { calls.push(['read', path]); if (path.endsWith('.lrc')) return { data: b64('[00:01.00]x') }; throw new Error('missing'); },
  writeBytes: async ({ path }) => { calls.push(['write', path]); },
  deleteFile: async ({ path }) => { calls.push(['del', path]); }
} } } };
const { saveLyricsUnified, removeLyrics, readLyricsAuto } = await import('../ui/lyrics.js');
const item = { id: 'a1', filePath: '/m/song.mp3', sizeBytes: 5000000 };
test('αποθήκευση: sidecar, ποτέ rewrite του mp3', async () => {
  calls.length = 0;
  const r = await saveLyricsUnified(item, '[00:01.00]x');
  assert.equal(r.mode, 'sidecar');
  assert.equal(r.audioChanged, false);
  assert.equal(calls.some(c => c[0] === 'write' && c[1].endsWith('.mp3')), false);
  assert.ok(calls.some(c => c[0] === 'write' && c[1] === '/m/song.lrc'));
});
test('ανάγνωση: store πρώτα, μετά sidecar, χωρίς διάβασμα ολόκληρου mp3', async () => {
  calls.length = 0;
  const a = await readLyricsAuto({ ...item, lyrics: '[00:02.00]y' });
  assert.equal(a.source, 'store');
  assert.equal(calls.length, 0);
  const b = await readLyricsAuto(item);
  assert.equal(b.source, 'lrc');
  assert.equal(calls.some(c => c[1] === '/m/song.mp3'), false);
});
test('αφαίρεση: σβήνει sidecars και το tombstone μπλοκάρει την επαναφόρτωση', async () => {
  calls.length = 0;
  const r = await removeLyrics(item);
  assert.equal(r.sidecar, true);
  assert.ok(calls.some(c => c[0] === 'del' && c[1] === '/m/song.lrc'));
  assert.equal(await readLyricsAuto({ ...item, lyrics: '', lyricsRemoved: true }), null);
});
test('όριο: μεγάλο mp3 δεν διαβάζεται για embedded στίχους', async () => {
  calls.length = 0;
  await readLyricsAuto({ ...item, sizeBytes: 40000000 });
  assert.equal(calls.some(c => c[1] === '/m/song.mp3'), false);
});
test('app: cache-bust πηγής ήχου, 5ο κανάλι, καθαρή αναζήτηση, χωρίς ξένες εφαρμογές', () => {
  const s = readFileSync('ui/app.js', 'utf8');
  assert.ok(s.includes('function mediaSrc'));
  assert.ok(/mediaSrc\(\w+\)/.test(s));
  const th = readFileSync('ui/core/theme.js', 'utf8');
  assert.ok(/CHANNELS\s*=\s*\[[^\]]*'highlight'/.test(th), 'CHANNELS με highlight στο core/theme.js');
  assert.ok(s.includes('--highlight'));
  assert.ok(s.includes('audioCreators.has(c.id)'));
  for (const n of ['Warframe','Spotify','YouTube']) assert.equal(s.includes(n), false, n);
  assert.ok(s.includes('lyr_remove'));
});
