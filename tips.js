// Empfohlene Runden: welcher Lift mit welchen Pisten passt heute am besten (Wetter, Sonne, Vorliebe, offen/zu)
import { meters } from './route.js';

const RANK = { blau: 1, rot: 2, schwarz: 3, route: 4 };
const DIR = ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'];
const SLOW = new Set(['drag_lift', 't-bar', 'j-bar', 'platter', 'rope_tow']);
const rad = x => x * Math.PI / 180;

// Hangrichtung = wohin die Piste bergab zeigt, gewichtet nach Länge
function aspect(N, nodes) {
  let x = 0, y = 0, len = 0;
  for (let i = 1; i < nodes.length; i++) {
    const a = N.n[nodes[i - 1]], b = N.n[nodes[i]], m = meters(a, b);
    x += (b[1] - a[1]) * Math.cos(rad(a[0])) * m; y += (b[0] - a[0]) * m; len += m;
  }
  const deg = (Math.atan2(x, y) * 180 / Math.PI + 360) % 360;
  return { deg, len };
}
// Sonne auf dem Hang: Osten am Vormittag, Süden mittags, Westen am Nachmittag (Nordhänge im Winter kaum)
const sunOn = (deg, half) => { const best = half === 'am' ? 125 : 235, d = Math.abs(((deg - best + 540) % 360) - 180); return Math.max(0, Math.cos(rad(d))) * (deg > 290 || deg < 70 ? .4 : 1); };

export function circuits(N, st = { closed: new Set(), known: new Set() }) {
  const sec = {}; for (const [, , t, k, f] of N.e) if (f != null && (k === 0 || k === 1)) sec[f] = Math.max(sec[f] || 0, t);
  return (N.b || []).map(([li, runs]) => {
    const L = N.f[li], bot = N.n[L[4][0]], top = N.n[L[4][1]];
    const open = runs.filter(j => !st.closed.has(j)), R = open.map(j => ({ j, f: N.f[j], a: aspect(N, N.f[j][4]) }));
    const len = R.reduce((s, r) => s + r.a.len, 0) || 1;
    let x = 0, y = 0; R.forEach(r => { x += Math.sin(rad(r.a.deg)) * r.a.len; y += Math.cos(rad(r.a.deg)) * r.a.len; });
    const deg = (Math.atan2(x, y) * 180 / Math.PI + 360) % 360, mix = Math.hypot(x, y) / len;
    const diffs = [...new Set(R.map(r => r.f[3]).filter(Boolean))].sort((a, b) => RANK[a] - RANK[b]);
    const seen = new Set(), names = [];  // je Piste einmal, am längsten Stück zuerst
    R.filter(r => (r.f[1] || r.f[2]) && !/aufstieg|skitour/i.test(r.f[1] || '')).sort((a, b) => b.a.len - a.a.len).forEach(r => { const k = r.f[1] || r.f[2]; if (seen.has(k)) return; seen.add(k); names.push(r.f[1] || `Nr. ${r.f[2]}`); });
    const runMin = R.length ? Math.max(...R.map(r => sec[r.j] || 0)) : 0;
    return { li, name: L[1] || 'Lift ohne Namen', type: L[3], top: top[2] || 0, bot: bot[2] || 0, vert: (top[2] || 0) - (bot[2] || 0),
      liftClosed: st.closed.has(li), liftKnown: st.known.has(li), runs: open, allRuns: runs, diffs, names, deg, mix, km: len / 1000,
      lap: Math.round(((sec[li] || 0) + 120 + runMin * .6) / 60), dir: DIR[Math.round(deg / 45) % 8] };
  });
}

// d: Tageswetter, sight: 0–100, pref: piste|powder|park
export function recommend(N, d, sight, pref, st = { closed: new Set(), known: new Set() }) {
  const C = circuits(N, st).filter(c => !c.liftClosed && c.runs.length && c.vert >= 80 && c.km * 1000 >= c.vert * 1.8); // sonst fehlt die eigentliche Abfahrt in den Kartendaten
  if (!C.length) return null;
  const hi = Math.max(...C.map(c => c.top)), lo = Math.min(...C.map(c => c.bot)), span = Math.max(1, hi - lo);
  const parkAt = {}; for (const [name, kind, , , lifts] of N.pk || []) if (kind === 'park') for (const i of lifts) parkAt[i] ??= name;
  const fog = sight < 45, clear = sight >= 70, windy = d.gust >= 55, cold = d.temp <= -12, warm = d.temp >= 2 || d.warm48 >= 6, sunny = d.sun >= 2.5;
  const am = d.hours.filter(h => h[0] < 12).reduce((s, h) => s + h[3], 0), pm = d.hours.filter(h => h[0] >= 12).reduce((s, h) => s + h[3], 0);
  const score = (c, half) => {
    const why = [], alt = (c.top - lo) / span; let s = Math.min(c.vert, 900) / 900 * 30 + Math.min(c.km, 6) / 6 * 15;
    if (pref === 'powder') { const r = c.diffs.includes('route') ? 25 : c.diffs.includes('schwarz') ? 14 : 0; s += r + alt * 20; if (r) why.push(c.diffs.includes('route') ? 'Skirouten, dort bleibt Neuschnee liegen' : 'schwarze Pisten'); }
    else if (pref === 'park' && parkAt[c.li]) { s += 25; why.push(`${parkAt[c.li]} in der Runde`); }
    else { const easy = c.diffs.some(x => x === 'rot' || x === 'blau'); s += easy ? 12 : -10; if (SLOW.has(c.type)) s -= 12; }
    if (fog) { s += (1 - alt) * 35; if (c.top < 1900) why.push('bleibt eher unter den Wolken, Bäume geben Kontrast'); else if (alt < .45) why.push('liegt tiefer als der Rest, meist bessere Sicht'); }
    else if (clear) { s += alt * 15; if (alt > .6 && c.top > 1800) why.push('oben, mit Weitsicht'); }
    if (windy) { s += (1 - alt) * 20 - (c.type === 'chair_lift' && alt > .5 ? 10 : 0); if (alt < .5) why.push('windgeschützter weiter unten'); }
    if (sunny && c.mix > .35 && half) {
      const sun = sunOn(c.deg, half) * (half === 'am' ? am : pm) / 240; s += sun * (cold ? 30 : 18);
      if (sun > .35) why.push(`Hang zeigt nach ${c.dir}, ${half === 'am' ? 'vormittags' : 'nachmittags'} in der Sonne`);
    }
    if (warm && half === 'pm' && c.mix > .35 && c.deg > 120 && c.deg < 240 && alt < .5) { s -= 15; }
    if (warm && half === 'pm' && (c.deg > 300 || c.deg < 60) && c.mix > .35) { s += 8; why.push('Nordhang, der Schnee bleibt länger griffig'); }
    if (!why.length) why.push(`${c.vert.toLocaleString('de-DE')} Höhenmeter pro Runde`);
    if (c.liftKnown) why.push('laut Skigebiet offen');
    return { c, s, why, half };
  };
  const pick = (half, not = new Set()) => C.filter(c => !not.has(c.li)).map(c => score(c, half)).sort((a, b) => b.s - a.s)[0];
  const out = [], used = new Set();
  const split = sunny && !fog;
  for (const half of split ? ['am', 'pm', null] : [null, null, null]) {
    const p = pick(half, used); if (!p) break; used.add(p.c.li); out.push(p);
  }
  return { list: out, split, fog, any: st.known.size > 0 };
}

// Snowparks (park) und Funslopes (fun) aus OpenStreetMap, mit dem Lift, der hinführt. Bei schlechter Sicht zuerst die tiefen.
export function parkTips(N, sight, st = { closed: new Set(), known: new Set() }) {
  const P = (N.pk || []).map(([name, kind, v, z, lifts]) => {
    const L = lifts.map(i => ({ name: N.f[i][1] || 'Lift', closed: st.closed.has(i), known: st.known.has(i) }));
    const open = L.filter(l => !l.closed);
    return { name, kind, v, z, lifts: (open.length ? open : L).map(l => l.name), closed: L.length > 0 && !open.length, known: L.some(l => l.known) };
  });
  const top = Math.max(0, ...P.map(p => p.z)), low = Math.min(...P.map(p => p.z));
  const s = p => (p.kind === 'park' ? 30 : 0) - (p.closed ? 100 : 0) + (sight < 45 && top > low ? (top - p.z) / (top - low) * 25 : 0);
  return P.sort((a, b) => s(b) - s(a));
}
