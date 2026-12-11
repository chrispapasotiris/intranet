import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTaxon, assignTaxon, tracksForTaxon, taxonCounts, removeTaxon } from '../ui/core/taxonomy.js';
const NOW = '2026-01-01T00:00:00Z';
const data = {
  creators: [{ id: 'c1', username: 'A', deleted: false }, { id: 'c2', username: 'B', deleted: false }],
  categories: [],
  items: [
    { id: 'i1', kind: 'audio', creatorId: 'c1', filePath: '/a.mp3', deleted: false },
    { id: 'i2', kind: 'audio', creatorId: 'c1', filePath: '/b.mp3', deleted: false },
    { id: 'i3', kind: 'audio', creatorId: 'c2', filePath: '/c.mp3', deleted: false },
  ],
  links: [], collections: [],
};
test('είδος σε καλλιτέχνη → κληρονομείται σε όλα του τα τραγούδια', () => {
  const g = createTaxon('Rock', 'genre', NOW);
  const d = { ...data, categories: [g] };
  const r = assignTaxon(d, 'genre', g.id, { creatorIds: ['c1'] });
  const merged = { ...d, creators: r.creators, items: r.items };
  assert.deepEqual(tracksForTaxon(merged, 'genre', g.id).map(i => i.id), ['i1', 'i2']);
  assert.equal(taxonCounts(merged, 'genre')[g.id], 2);
});
test('είδος σε συγκεκριμένα τραγούδια μόνο → δεν πιάνει τα υπόλοιπα', () => {
  const g = createTaxon('Pop', 'genre', NOW);
  const d = { ...data, categories: [g] };
  const r = assignTaxon(d, 'genre', g.id, { itemIds: ['i3'] });
  const merged = { ...d, creators: r.creators, items: r.items };
  assert.deepEqual(tracksForTaxon(merged, 'genre', g.id).map(i => i.id), ['i3']);
});
test('γλώσσες ανεξάρτητες από είδη· διαγραφή ταξινομίας καθαρίζει παντού', () => {
  const g = createTaxon('Rock', 'genre', NOW);
  const l = createTaxon('Ελληνικά', 'lang', NOW);
  let d = { ...data, categories: [g, l] };
  let r = assignTaxon(d, 'genre', g.id, { creatorIds: ['c1'] });
  d = { ...d, creators: r.creators, items: r.items };
  r = assignTaxon(d, 'lang', l.id, { itemIds: ['i1'] });
  d = { ...d, creators: r.creators, items: r.items };
  assert.deepEqual(tracksForTaxon(d, 'lang', l.id).map(i => i.id), ['i1']);
  assert.deepEqual(tracksForTaxon(d, 'genre', g.id).map(i => i.id), ['i1', 'i2']);
  const rm = removeTaxon(d, g.id);
  d = { ...d, ...rm };
  assert.equal(tracksForTaxon(d, 'genre', g.id).length, 0);
  assert.equal(tracksForTaxon(d, 'lang', l.id).length, 1);
});
