import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeQueue } from '../ui/core/queue.js';

const g = (n, p) => Array.from({ length: n }, (_, i) => ({ id: p + i }));

test('πεπερασμένη: κάθε αντικείμενο ακριβώς μία φορά', () => {
  const q = makeQueue([g(3, 'a'), g(2, 'b')]);
  assert.equal(q.length, 5);
  assert.equal(new Set(q.map(x => x.id)).size, 5);
});
test('δίκαιη εναλλαγή: όχι τρία συνεχόμενα από τον ίδιο δημιουργό', () => {
  for (let k = 0; k < 20; k++) {
    const q = makeQueue([g(4, 'a'), g(4, 'b')]);
    for (let i = 2; i < q.length; i++)
      assert.ok(!(q[i].id[0] === q[i - 1].id[0] && q[i].id[0] === q[i - 2].id[0]));
  }
});
test('ημερήσιο όριο κόβει την ουρά', () => {
  assert.equal(makeQueue([g(9, 'a')], { limit: 5 }).length, 5);
  assert.equal(makeQueue([g(2, 'a')], { limit: 5 }).length, 2);
});
test('άδειες ομάδες → κενή ουρά (τέρμα, όχι ατέρμον βρόχος)', () => {
  assert.deepEqual(makeQueue([]), []);
  assert.deepEqual(makeQueue([[], []]), []);
});
