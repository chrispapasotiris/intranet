/* Πεπερασμένη, δίκαιη ουρά προβολής: κάθε αντικείμενο ΜΙΑ φορά ανά ουρά,
 * εναλλαγή δημιουργών με ανακατεμένους γύρους, προαιρετικό ημερήσιο όριο. */
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export function makeQueue(groups, opts = {}) {
  const lists = groups.map(g => g.slice()).filter(g => g.length);
  if (!lists.length) return [];
  const total = lists.reduce((n, g) => n + g.length, 0);
  const cap = opts.limit > 0 ? Math.min(opts.limit, total) : total;
  const cursors = lists.map(() => 0);
  const out = [];
  let bag = [];
  while (out.length < cap) {
    bag = bag.filter(i => cursors[i] < lists[i].length);
    if (!bag.length) bag = shuffle(lists.map((_, i) => i).filter(i => cursors[i] < lists[i].length));
    if (!bag.length) break;
    const gi = bag.shift();
    out.push(lists[gi][cursors[gi]++]);
  }
  return out;
}
