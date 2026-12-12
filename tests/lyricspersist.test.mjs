import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readLyricsAuto, saveLyricsUnified, parseLRC } from '../ui/lyrics.js';
import { toB64 } from '../ui/core/id3.js';
const files = new Map();
globalThis.window = { Capacitor: { Plugins: { Importer: {
  readBytes: async ({ path }) => { if (!files.has(path)) throw new Error('no file'); return { data: files.get(path) }; },
  writeBytes: async ({ path, data }) => { files.set(path, data); return { ok: true }; },
} } } };
const mp3 = new Uint8Array([0xFF, 0xFB, 0x90, 0x00, 9, 9]);
files.set('/music/a.mp3', toB64(mp3));
const item = { id: 'i1', kind: 'audio', filePath: '/music/a.mp3', lyrics: '' };
test('αποθήκευση mp3 → εγγραφή ΜΕΣΑ στο αρχείο, όχι μόνο στη βιβλιοθήκη', async () => {
  const r = await saveLyricsUnified(item, '[00:02.00]στίχος μέσα');
  assert.equal(r.mode, 'embedded');
  const again = await readLyricsAuto({ ...item, lyrics: '' });
  assert.equal(again.source, 'embedded');
  assert.equal(again.raw, '[00:02.00]στίχος μέσα');
});
test('μη-mp3 → συνοδευτικό .lrc που διαβάζεται αυτόματα', async () => {
  const vid = { id: 'i2', kind: 'audio', filePath: '/music/b.mp4', lyrics: '' };
  files.set('/music/b.mp4', toB64(new Uint8Array([0, 0, 0, 1])));
  const r = await saveLyricsUnified(vid, 'στίχος βίντεο');
  assert.equal(r.mode, 'sidecar');
  assert.ok(files.has('/music/b.lrc'));
  const again = await readLyricsAuto(vid);
  assert.equal(again.source, 'lrc');
  assert.equal(again.raw, 'στίχος βίντεο');
});
test('διαγραφή βιβλιοθήκης: οι στίχοι επιζούν στο αρχείο και ξαναδιαβάζονται', async () => {
  const fresh = { id: 'i1', kind: 'audio', filePath: '/music/a.mp3', lyrics: '' };
  const got = await readLyricsAuto(fresh);
  assert.ok(got && got.raw.includes('στίχος μέσα'));
  assert.deepEqual(parseLRC(got.raw)[0], { time: 2, text: 'στίχος μέσα' });
});
