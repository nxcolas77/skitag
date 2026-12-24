// Wege im Skigebiet: Pisten bergab, Lifte bergauf, Gondeln auch ins Tal. Netz aus net/<id>.json (tools/build_net.py).
const cache = {};
export function loadNet(id) {
  return cache[id] ??= fetch(`net/${id}.json`).then(r => { if (!r.ok) throw new Error('Netz fehlt'); return r.json(); }).then(N => {
    N.adj = N.n.map(() => []);
    N.e.forEach((e, i) => N.adj[e[0]].push(i));
    return N;
  }).catch(e => { delete cache[id]; throw e; });
}

const rad = x => x * Math.PI / 180;
export const meters = (a, b) => 6371000 * Math.hypot(rad(b[1] - a[1]) * Math.cos(rad(a[0])), rad(b[0] - a[0]));

// Nächster Netzknoten zu einer Position [lat, lon]
export function nearest(N, p) {
  let best = -1, d = Infinity;
  N.n.forEach((q, i) => { const x = meters(p, q); if (x < d && N.adj[i].length) { d = x; best = i; } });
  return { v: best, d };
}

// Wählbare Startpunkte: Hütten und Bergstationen
export function places(N) {
  const out = N.h.map(([name, v]) => ({ name, v, kind: 'Hütte' }));
  const seen = new Set();
  const ok = new Set(N.lt || N.f.map((f, i) => i));  // nur Bergstationen, von denen ein Weg zum Auto führt
  N.f.forEach((f, i) => { if (f[0] === 'l' && f[1] && ok.has(i) && !seen.has(f[1])) { seen.add(f[1]); out.push({ name: f[1], v: f[4][1], kind: 'Bergstation' }); } });
  return out.sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

// Manche Parks sind im Pistennetz nicht angebunden. Dann zählt der nächste Punkt (höchstens 500 m), den man vom Auto aus erreicht und von dem man zurückkommt
function parkSpot(N, pv) {
  if (!N.reach) {
    const rev = N.n.map(() => []); N.e.forEach(e => rev[e[1]].push(e[0]));
    const walk = next => { const seen = new Set(N.car), st = [...N.car]; while (st.length) for (const w of next(st.pop())) if (!seen.has(w)) { seen.add(w); st.push(w); } return seen; };
    const to = walk(v => N.adj[v].map(i => N.e[i][1])), back = walk(v => rev[v]); N.reach = [...to].filter(v => back.has(v));
  }
  let v = null, off = 500; for (const x of N.reach) { const d = meters(N.n[pv], N.n[x]); if (d < off) { off = d; v = x; } }
  // Eigener Bereich ohne Verbindung zum Auto (z. B. nur per Skibus): Der Park bleibt wählbar, wenn ihn im Netz irgendetwas erreicht
  if (v == null) return N.e.some(e => e[1] === pv) ? { v: pv, targets: [pv], off: 0 } : {};
  return { v, targets: [v], off: Math.round(off) };
}
// Alle Orte fürs Navi: Hütten, Berg- und Talstationen, Pisten. targets: Knoten, an denen man angekommen ist; v: Startknoten
export function allPlaces(N) {
  const hut = N.h.map(([name, v]) => ({ name, v, targets: [v], kind: 'Hütten' }));
  const top = [], bot = [], seen = new Set();
  N.f.forEach(f => { if (f[0] !== 'l' || !f[1] || seen.has(f[1])) return; seen.add(f[1]);
    top.push({ name: `${f[1]}, Bergstation`, v: f[4][1], targets: [f[4][1]], kind: 'Bergstationen' });
    bot.push({ name: `${f[1]}, Talstation`, v: f[4][0], targets: [f[4][0]], kind: 'Talstationen' }); });
  // Pisten: alle Stücke mit gleicher Nummer oder gleichem Namen zusammen; Start am höchsten Punkt, Ziel ist jeder Punkt der Piste
  const runs = new Map();
  N.f.forEach(f => { if (f[0] !== 'p' || !(f[1] || f[2])) return; const no = runNo(f[2]), key = no ? `Nr. ${no}${f[1] ? ' „' + f[1] + '“' : ''}` : `„${f[1] || f[2]}“`;
    const r = runs.get(key) || { name: key, nodes: [], diff: f[3] }; r.nodes.push(...f[4]); runs.set(key, r); });
  const run = [...runs.values()].filter(r => r.nodes.length > 2).map(r => ({ name: r.name, v: r.nodes.reduce((a, b) => (N.n[b][2] || 0) > (N.n[a][2] || 0) ? b : a), targets: [...new Set(r.nodes)], kind: 'Pisten', diff: r.diff }));
  // Snowparks und Funslopes aus der Pistenkarte. Allgemeine Namen bekommen die Höhe dazu, damit man sie unterscheiden kann
  const park = (N.pk || []).map(([name, kind, pv, z, , rough]) => ({ pv, rough: !!rough, ...parkSpot(N, pv), name: /^(fun-?park|snowpark|funslope|family ?park)$/i.test(name) && z ? `${name} auf ${z.toLocaleString('de-DE')} m` : name, park: name, kind: kind === 'park' ? 'Snowparks' : 'Funslopes und Spaßpisten' })).filter(p => p.v != null).sort((a, b) => b.kind.localeCompare(a.kind) || a.name.localeCompare(b.name, 'de'));
  const by = (a, b) => a.name.localeCompare(b.name, 'de', { numeric: true });
  return [...park, ...hut.sort(by), ...top.sort(by), ...bot.sort(by), ...run.sort(by)];
}

// Talstationen mit dem Auto: Name -> Knoten
export const carNodes = N => N.car.map(v => ({ v, name: N.f.find(f => f[0] === 'l' && f[4][0] === v)?.[1] || 'Talstation' }));

// Kürzester Weg (Dijkstra). closed: Set von Feature-Nummern, die zu sind. Skirouten und Fußwege zählen etwas schwerer.
export function route(N, from, targets, closed = new Set()) {
  const goal = new Set(targets), dist = new Float64Array(N.n.length).fill(Infinity), prev = new Int32Array(N.n.length).fill(-1);
  const heap = [[0, from]]; dist[from] = 0;
  const push = x => { heap.push(x); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  let end = -1;
  while (heap.length) {
    const [d, v] = pop(); if (d > dist[v]) continue;
    if (goal.has(v)) { end = v; break; }
    for (const ei of N.adj[v]) {
      const [, w, t, k, f] = N.e[ei]; if (f >= 0 && closed.has(f)) continue;
      const cost = t * (k === 2 ? 1.6 : k === 0 && N.f[f][3] === 'route' ? 2.5 : 1);
      if (d + cost < dist[w]) { dist[w] = d + cost; prev[w] = ei; push([d + cost, w]); }
    }
  }
  if (end < 0) return null;
  const path = []; for (let v = end; v !== from; v = N.e[prev[v]][0]) path.push(prev[v]);
  path.reverse();
  // Schritte: aufeinanderfolgende Kanten derselben Piste bzw. desselben Lifts zusammenfassen
  const steps = [];
  for (const ei of path) {
    const [a, b, t, k, f] = N.e[ei], last = steps.at(-1);
    if (last && last.k === k && last.f === f) { last.t += t; last.nodes.push(b); continue; }
    steps.push({ k, f, t, nodes: [a, b] });
  }
  const clean = steps.filter(s => !(s.k === 2 && s.t < 40));  // kurze Übergänge nicht erwähnen
  // Eine Abfahrt besteht in der Karte oft aus mehreren Stücken: gleicher Name oder gleiche Nummer = ein Schritt,
  // namenlose Stücke gehören zur Nachbarpiste. Angezeigt wird die schwierigste Farbe.
  const merged = [];
  for (const s of clean) {
    const last = merged.at(-1), fb = s.k === 0 ? N.f[s.f] : null;
    if (last && last.k === 0 && fb) {
      const fa = N.f[last.f], same = (fa[1] && fa[1] === fb[1]) || (fa[2] && fa[2] === fb[2]) || !(fa[1] || fa[2]) || !(fb[1] || fb[2]);
      if (same) { last.t += s.t; if (!(fa[1] || fa[2])) last.f = s.f; last.d = Math.max(last.d, RANK[fb[3]] || 0); continue; }
    }
    merged.push({ ...s, d: fb ? RANK[fb[3]] || 0 : 0 });
  }
  return { end, sec: path.reduce((s, ei) => s + N.e[ei][2], 0), steps: merged, all: steps };
}

// Pistennummer aus dem Kartenfeld: dort stehen oft auch Rundennamen ("The Challenge, 153a")
export const runNo = ref => (ref || '').split(/[,;]/).map(x => x.trim()).find(x => x.length <= 4 && /\d/.test(x)) || '';
const RANK = { blau: 1, rot: 2, schwarz: 3, route: 4 }, BYRANK = ['', 'blau', 'rot', 'schwarz', 'route'];
const LIFT = { gondola: 'Gondel', cable_car: 'Seilbahn', chair_lift: 'Sessellift', drag_lift: 'Schlepplift', 't-bar': 'Schlepplift', 'j-bar': 'Schlepplift', platter: 'Tellerlift', rope_tow: 'Seillift', magic_carpet: 'Förderband', mixed_lift: 'Kombibahn', funicular: 'Standseilbahn', railway: 'Bahn' };
const COL = { blau: 'blau', rot: 'rot', schwarz: 'schwarz', route: 'Skiroute' };
// Ein Schritt als Satz
export function stepText(N, s) {
  const f = s.f >= 0 ? N.f[s.f] : null, min = Math.max(1, Math.round(s.t / 60)), q = x => x ? `„${x}“` : '';
  if (s.k === 2) return { icon: '🚶', text: 'Kurz zu Fuß oder schieben', min };
  if (s.k === 3) return { icon: '🚡', text: `Mit ${f[1] ? q(f[1]) : 'der Bahn'} ins Tal fahren`, min };
  if (s.k === 1) return { icon: '🚠', text: `${LIFT[f[3]] || 'Lift'} ${q(f[1])} hoch`.replace(/ $/, ''), min, lift: f[1] };
  const no = runNo(f[2]), name = [no ? `Nr. ${no}` : '', q(f[1] || (no ? '' : f[2]))].filter(Boolean).join(' '), c = BYRANK[s.d] || f[3];
  return { icon: '⛷', text: `${c === 'route' ? 'Skiroute' : 'Piste'} ${name || ''} runter`.replace(/  +/g, ' '), min, diff: COL[c] || '' };
}

// Skizze: alle Pisten dünn, Route dick. Gibt SVG-Text zurück.
export function sketch(N, r, from) {
  const used = new Set(r.all.flatMap(s => s.nodes)); const pts = [...used].map(v => N.n[v]);
  // Ausschnitt: Route plus Rand, damit die Umgebung erkennbar ist
  let [a, b, c, d] = [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))];
  const pad = Math.max(c - a, (d - b) * .67) * .15 + .002; a -= pad; c += pad; b -= pad * 1.5; d += pad * 1.5;
  const k = Math.cos(rad((a + c) / 2)), W = 340, H = Math.min(420, Math.max(200, W * (c - a) / ((d - b) * k)));
  const x = p => ((p[1] - b) / (d - b) * W).toFixed(1), y = p => ((c - p[0]) / (c - a) * H).toFixed(1);
  const inside = p => p[0] >= a && p[0] <= c && p[1] >= b && p[1] <= d;
  const C = { blau: '#3b82f6', rot: '#ef4444', schwarz: '#111', route: '#f59e0b', '': '#888' };
  const line = (ids, style) => `<polyline points="${ids.map(v => x(N.n[v]) + ',' + y(N.n[v])).join(' ')}" ${style}/>`;
  const base = N.f.filter(f => f[4].some(v => inside(N.n[v]))).map(f => f[0] === 'l'
    ? line(f[4], 'stroke="#555" stroke-width="1.2" stroke-dasharray="4 3" fill="none"')
    : line(f[4], `stroke="${C[f[3]] || '#888'}" stroke-width="1.5" opacity=".45" fill="none"`)).join('');
  const path = r.all.map(s => line(s.nodes, `stroke="${s.k === 0 ? C[N.f[s.f][3]] || '#888' : s.k === 2 ? '#666' : '#111'}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"${s.k === 1 || s.k === 3 ? ' stroke-dasharray="7 5"' : ''}`)).join('');
  const dot = (v, col) => `<circle cx="${x(N.n[v])}" cy="${y(N.n[v])}" r="7" fill="${col}" stroke="#fff" stroke-width="2.5"/>`;
  return `<svg viewBox="0 0 ${W} ${H.toFixed(0)}" class="sketch" role="img" aria-label="Skizze der Route">${base}${path}${dot(from, '#22c55e')}${dot(r.end, '#ff3838')}</svg>`;
}
