import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTaxon, assignTaxon, convertTaxon, taxonomies, tracksForTaxon, taxonCounts } from '../ui/core/taxonomy.js';

const base = () => {
  const t = createTaxon('german', 'lang');
  const d = { categories: [t], creators: [{ id: 'c1', username: 'A' }], items: [
    { id: 'i1', kind: 'audio', creatorId: 'c1', filePath: '/a.mp3' },
    { id: 'i2', kind: 'audio', creatorId: 'c1', filePath: '/b.mp3' }
  ] };
  const r = assignTaxon(d, 'lang', t.id, { itemIds: ['i1', 'i2'] });
  return { t, data: { ...d, creators: r.creators, items: r.items } };
};

test('η μετατροπή αλλάζει τύπο και κρατά τις συνδέσεις', () => {
  const { t, data } = base();
  assert.equal(taxonomies(data, 'genre').length, 0);
  assert.equal(tracksForTaxon(data, 'lang', t.id).length, 2);
  const r = convertTaxon(data, t.id, 'genre');
  const next = { ...data, ...r };
  assert.equal(taxonomies(next, 'genre').length, 1);
  assert.equal(taxonomies(next, 'lang').length, 0);
  assert.equal(tracksForTaxon(next, 'genre', t.id).length, 2);
  assert.equal(taxonCounts(next, 'genre')[t.id], 2);
});

test('η μετατροπή αδειάζει το παλιό πεδίο και δεν διπλογράφει', () => {
  const { t, data } = base();
  const r = convertTaxon(data, t.id, 'genre');
  for (const i of r.items) {
    assert.equal((i.langIds || []).includes(t.id), false);
    assert.equal(i.genreIds.filter(x => x === t.id).length, 1);
  }
  const again = convertTaxon({ ...data, ...r }, t.id, 'genre');
  assert.equal(again.items[0].genreIds.filter(x => x === t.id).length, 1);
});

test('άγνωστος τύπος και άγνωστη καταχώρηση απορρίπτονται', () => {
  const { t, data } = base();
  assert.throws(() => convertTaxon(data, t.id, 'nope'));
  assert.throws(() => convertTaxon(data, 'missing', 'genre'));
});
