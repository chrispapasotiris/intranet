import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { parseLRC, lyricsViewHTML, syncLyricsTo, lyricLineState } from '../ui/lyrics.js';
const build = () => {
  const dom = new JSDOM('<div id="c"></div>');
  const doc = dom.window.document;
  doc.getElementById('c').innerHTML = lyricsViewHTML({ source: 'manual', lyrics: parseLRC('[00:01.00]alpha\n[00:03.00]beta\n[00:06.00]gamma'), raw: '' });
  return { doc, panel: doc.querySelector('.lyrics-panel') };
};
test('karaoke: η ενεργή γραμμή γεμίζει αναλογικά με τον χρόνο μέχρι την επόμενη', () => {
  const { panel } = build();
  const lines = panel.querySelectorAll('.lyrics-line');
  assert.equal(lines.length, 3);
  assert.ok(lines[0].querySelector('.lyr-txt'));
  assert.equal(syncLyricsTo(panel, 0.4), -1);
  assert.equal(panel.querySelectorAll('.lyrics-line.active').length, 0);
  assert.equal(syncLyricsTo(panel, 3.5), 1);
  assert.ok(lines[1].classList.contains('active'));
  const p = parseFloat(lines[1].style.getPropertyValue('--p'));
  assert.ok(p > 10 && p < 30);
  assert.equal(syncLyricsTo(panel, 6.2), 2);
  assert.ok(lines[2].classList.contains('active'));
  assert.ok(!lines[1].classList.contains('active'));
  assert.equal(lines[1].style.getPropertyValue('--p'), '');
});
test('συγχρονισμός: αυτόματο κεντράρισμα μόνο όταν αλλάζει γραμμή και όχι κατά το manual scroll', () => {
  const { panel } = build();
  const content = panel.querySelector('.lyrics-content');
  content.scrollTop = 120;
  syncLyricsTo(panel, 3.5, { lastIdx: 1, scroll: false });
  assert.equal(content.scrollTop, 120);
  syncLyricsTo(panel, 6.1, { lastIdx: 1, scroll: true, smooth: false });
  assert.equal(typeof content.scrollTop, 'number');
});
test('χωρίς timed στίχους: καμία ενεργή γραμμή, καμία crash', () => {
  const dom = new JSDOM('<div id="c"></div>');
  const doc = dom.window.document;
  doc.getElementById('c').innerHTML = lyricsViewHTML({ source: 'manual', lyrics: parseLRC('plain one\nplain two'), raw: '' });
  const panel = doc.querySelector('.lyrics-panel');
  assert.equal(syncLyricsTo(panel, 5), -1);
  assert.equal(lyricLineState([], 5), -1);
});
