import { test } from 'node:test';
import assert from 'node:assert/strict';
import { itemMatches, parseTags } from '../ui/core/search.js';

const item = { title: 'Gearbox teardown', notes: ' planetary ratio 4:1', tags: ['mechanics', 'reels'], url: 'https://x.com/a/1' };

test('ταίριασμα σε τίτλο/σημείωση/tag/url, ανεξάρτητα πεζών-κεφαλαίων', () => {
  assert.equal(itemMatches(item, 'GEARBOX'), true);
  assert.equal(itemMatches(item, 'planetary'), true);
  assert.equal(itemMatches(item, 'MeChAnIcS'), true);
  assert.equal(itemMatches(item, 'x.com'), true);
  assert.equal(itemMatches(item, 'nothing'), false);
});
test('κενό query → κανένα ταίριασμα (όχι αυτόματες προτάσεις)', () => {
  assert.equal(itemMatches(item, ''), false);
  assert.equal(itemMatches(item, '   '), false);
});
test('parseTags: trim, lowercase, dedupe, όριο 12', () => {
  assert.deepEqual(parseTags(' A, a , B ,, c '), ['a', 'b', 'c']);
  assert.equal(parseTags(Array.from({ length: 20 }, (_, i) => 't' + i).join(',')).length, 12);
});

test('το OCR κείμενο μετράει στην αναζήτηση', () => {
  const i = { title: 'post', ocrText: 'GTIG AI Threat Tracker ollama 102k stars' };
  assert.equal(itemMatches(i, 'threat tracker'), true);
  assert.equal(itemMatches(i, 'ollama'), true);
});

test('το OCR κείμενο μετράει στην αναζήτηση', () => {
  const i = { title: 'post', ocrText: 'GTIG AI Threat Tracker ollama 102k stars' };
  assert.equal(itemMatches(i, 'threat tracker'), true);
  assert.equal(itemMatches(i, 'ollama'), true);
});
