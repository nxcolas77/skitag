// Ordnet die Lift- und Pistennamen der Skigebiets-Websites (lifts.json: ll, rl) den Liften und Pisten der Karte (net) zu.
// Beispiel: "8-SB Steinplatte" -> "Steinplattenbahn", "A Stümpfling-4er-Sesselbahn" -> "Stümpflingbahn".
const STOP = new Set(['bahn', 'bahnen', 'lift', 'sesselbahn', 'sessellift', 'gondelbahn', 'gondel', 'kabinenbahn', 'schlepplift', 'pendelbahn', 'seilbahn',
  'kombibahn', 'standseilbahn', 'zahnradbahn', 'skilift', 'sl', 'sb', 'ksb', 'eub', 'gub', 'gb', 'kb', 'sel', 'der', 'die', 'das', 'im', 'am', 'an', 'zum', 'zur',
  'und', 'mit', 'talstation', 'sektion', 'abfahrt', 'piste', 'skiweg', 'skiroute', 'route', 'talabfahrt']);
const ROMAN = { i: '1', ii: '2', iii: '3', iv: '4', v: '5' };
const SUFFIX = /(sesselbahn|sessellift|gondelbahn|kabinenbahn|schlepplift|seilbahn|bahn|lift|abfahrt|piste)$/;

function core(name) {
  const t = (name || '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(/ß/g, 'ss').split(/[^a-zäöü0-9]+/).filter(Boolean);
  const words = [], nums = [];
  t.forEach((w, i) => {
    if (i === 0 && /^[a-z]\d?$/.test(w) && t.length > 1 && !ROMAN[w]) return;  // Kennbuchstaben wie "A", "L1"
    if (ROMAN[w] && i > 0) { nums.push(ROMAN[w]); return; }
    if (/^\d+$/.test(w)) { if (i > 0) nums.push(w); return; }
    if (/^\d+(er|sb|eub|ksb|sl|gb|kb)$/.test(w) || STOP.has(w)) return;
    const s = w.length > 6 ? w.replace(SUFFIX, '') : w;
    if (s.length > 1 && !STOP.has(s)) words.push(s);
  });
  return { words, nums };
}
// Art grob: g Gondel/Seilbahn, c Sessel, d Schlepper, aus Namen oder liftType
const kindOf = n => /eub|gondel|kabinen|pendel|seilbahn|zub|gub/i.test(n) ? 'g' : /\bsb\b|-sb\b|sessel|ksb/i.test(n) ? 'c' : /\bsl\b|schlepp|teller|bügel/i.test(n) ? 'd' : '';
const KIND = { gondola: 'g', cable_car: 'g', mixed_lift: 'g', chair_lift: 'c', drag_lift: 'd', 't-bar': 'd', 'j-bar': 'd', platter: 'd', rope_tow: 'd' };
// fast gleich: "steinplatten" ~ "steinplatte", aber nicht "kreuzeckzubringer" ~ "kreuzeck"
const near = (a, b) => a === b || (Math.min(a.length, b.length) >= 5 && Math.min(a.length, b.length) / Math.max(a.length, b.length) >= .65 && (a.startsWith(b) || b.startsWith(a)));
function same(a, b) {
  if (!a.words.length || !b.words.length) return 0;
  if (a.nums.length && b.nums.length && a.nums.join() !== b.nums.join()) return 0;
  const inB = a.words.every(w => b.words.some(x => near(w, x))), inA = b.words.every(w => a.words.some(x => near(w, x)));
  const exact = a.words.length === b.words.length && a.words.every(w => b.words.includes(w));
  const bonus = a.nums.length && a.nums.join() === b.nums.join() ? .5 : 0;  // gleiche Sektion (I, II)
  if (!inA && !inB) return 0;
  return (exact ? 3 : inA && inB ? 2 : 1) + bonus;
}

// Ergebnis: Set geschlossener Feature-Nummern und wie viele Lifte/Pisten der Karte zugeordnet werden konnten
export function closedFeatures(N, li) {
  const closed = new Set(), known = new Set();
  const lifts = N.f.map((f, i) => [f, i]).filter(([f]) => f[0] === 'l').map(([f, i]) => ({ i, c: core(f[1]), k: KIND[f[3]] || '' }));
  for (const [name, open] of li?.ll || []) {
    const c = core(name), k = kindOf(name);
    const hits = lifts.map(l => ({ ...l, s: same(c, l.c) })).filter(l => l.s && !(k && l.k && k !== l.k));
    const best = Math.max(0, ...hits.map(h => h.s)), top = hits.filter(h => h.s === best);
    if (best <= 1 && top.length > 1) continue;  // nur ungefähr und mehrdeutig: lieber nichts behaupten
    top.forEach(h => { known.add(h.i); if (!open) closed.add(h.i); });
  }
  // Pisten: zuerst über die Nummer, sonst über den Namen
  const runs = N.f.map((f, i) => [f, i]).filter(([f]) => f[0] === 'p');
  for (const [ref, name, open] of li?.rl || []) {
    let hits = ref ? runs.filter(([f]) => f[2] && String(f[2]).toLowerCase().split(/[;, ]+/).includes(ref.toLowerCase())) : [];
    if (!hits.length && name) { const c = core(name); hits = runs.filter(([f]) => same(c, core(f[1])) >= 2); }
    hits.forEach(([, i]) => { known.add(i); if (!open) closed.add(i); });
  }
  return { closed, known, lifts: (li?.ll || []).length, runs: (li?.rl || []).length };
}
